import {titanProjectileDirection} from '../../../shared/titan-projectiles.mjs';
import type {AuthoredAnimation} from '../../../shared/titan-animation.mjs';
import { projectileImpactFraction } from '../../../shared/projectile-collision.mjs';
import type { TitanPresentation } from '../../../shared/titan-pose.mjs';
import { titanAnchor, titanTimeline, titanAttackPose, titanAimedJoint } from '../../../shared/titan-pose.mjs';
import { difficulties, type Ability, type Species, type Vec } from './definitions.js';
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const move = (a: number, b: number, step: number) => a + clamp(b - a, -step, step);
const unit = (a: Vec, b: Vec): Vec => { const d = distance(a, b); return d < 1e-8 ? { x: 0, y: 0, z: 1 } : { x: (b.x - a.x) / d, y: (b.y - a.y) / d, z: (b.z - a.z) / d }; };
export type Target = {
    id: string;
    encounterId: string;
    authorized: boolean;
    alive: boolean;
    position: Vec;
    velocity: Vec;
    radius: number;
    scenery?: true;
};
export type Threat = {
    id: string;
    encounterId: string;
    position: Vec;
    velocity: Vec;
    radius: number;
};
export type AuthoredPoseContext={running?:boolean;anchoredMotion?:{kind:"jump"|"roar";elapsed:number};roarElapsed?:number;stationaryPunchElapsed?:number;resting?:boolean;time:number;health:number;headYaw?:number;headPitch?:number;gait:number;velocity:Vec;yawVelocity:number;airborne:boolean;ability:null|{id:string;stage:string;progress:number;elapsed:number;active:number;warning:number;windup:number;recovery:number}};
export type Environment = {
    authoredPose?:boolean;
    /** Trusted host policy: scenery cannot confine city-roaming encounters. Combat occlusion remains separate. */
    navigation?: 'city-bounds';
    /** Optional encounter-owned circular movement area; never sent to the renderer. */
    roamBoundary?:{x:number;z:number;radius:number};
    bounds: {
        minX: number;
        maxX: number;
        minZ: number;
        maxZ: number;
    };
    ground(x: number, z: number): number;
    /** Host uses its local spatial index; false includes buildings, steep terrain and obstacles. */
    traversable(from: Vec, to: Vec, radius: number, height: number): boolean;
    lineOfSight(from: Vec, to: Vec): boolean;
    /** Fraction of an obstructed projectile/beam segment, or null. Never return a client claim. */
    obstruction(from: Vec, to: Vec, radius: number): number | null;
    /** Encounter-owned approved object; host atomically reserves it. */
    takeDebris?(encounterId: string, origin: Vec): {
        id: string;
        position: Vec;
        radius: number;
    } | null;
    reset?(encounterId: string): void;
    articulate?(limbs: Record<string, Vec>, feet: Record<string, Vec>, root: Vec, yaw: number, axes: Record<string, {
        x: Vec;
        y: Vec;
        z: Vec;
    }>,context:AuthoredPoseContext): AuthoredAnimation|void;
    navigationProbe?: number;
    poseClear?(from: Vec, to: Vec, yaw: number, lift: number): boolean;
};
export type Tactic = 'hunt' | 'intercept' | 'control-space' | 'reposition' | 'defend' | 'recover' | 'attack' | 'retreat' | 'reengage' | 'observe';
export type Event = {
    id: string;
    encounterId: string;
    kind: 'animation' | 'damage' | 'environment';
    type: string;
    position: Vec;
    ability?: string;
    targetId?: string;
    amount?: number;
    stage?: string;
    progress?: number;
    attackId?: string;
};
type Active = {
    definition: Ability;
    start: number;
    serial: number;
    targetId: string;
    scenery?: true;
    aim: Vec;
    direction: Vec;
    released: number;
    lastReleaseAt?: number;
    hit: Set<string>;
    lastStage: string;
    combo: number;
    previousLimbs: Map<string, Vec>;
    landed: boolean;
    landedAt?:number;
    debris?: {
        id: string;
        position: Vec;
        radius: number;
    };
};
type Shot = {
    id: string;
    position: Vec;
    velocity: Vec;
    radius: number;
    damage: number;
    life: number;
    ability: string;
    attack: number;
    scenery?: true;
    live: boolean;
};
type Observation = {
    at: number;
    position: Vec;
    velocity: Vec;
    turn: number;
    rear: boolean;
};
export type Snapshot = TitanPresentation & {
    tactic: Tactic;
    events: readonly Event[];
};
/** Positive ballistic root for a fixed-speed, non-homing projectile. */
export function intercept(origin: Vec, target: Vec, velocity: Vec, speed: number, maxTime: number): Vec | null {
    const r = { x: target.x - origin.x, y: target.y - origin.y, z: target.z - origin.z };
    const a = velocity.x ** 2 + velocity.y ** 2 + velocity.z ** 2 - speed ** 2, b = 2 * (r.x * velocity.x + r.y * velocity.y + r.z * velocity.z), c = r.x ** 2 + r.y ** 2 + r.z ** 2;
    let t: number;
    if (Math.abs(a) < 1e-8)
        t = Math.abs(b) > 1e-8 ? -c / b : NaN;
    else {
        const d = b * b - 4 * a * c;
        if (d < 0)
            return null;
        const roots = [(-b - Math.sqrt(d)) / (2 * a), (-b + Math.sqrt(d)) / (2 * a)].filter(v => v >= 0);
        t = Math.min(...roots);
    }
    if (!Number.isFinite(t) || t < 0 || t > maxTime)
        return null;
    return { x: target.x + velocity.x * t, y: target.y + velocity.y * t, z: target.z + velocity.z * t };
}
/** No live game import: host supplies only validated encounter observations and indexed environment queries. */
export class TitanEncounter {
    readonly species: Readonly<Species>;
    readonly id: string;
    #env: Environment;
    #initial: Vec;
    #position: Vec;
    #velocity: Vec = { x: 0, y: 0, z: 0 };
    #yaw = 0;
    #yawVelocity = 0;
    #speed = 0;
    #runApproachUntil=0;
    #pursuitRunUntil=0;
    #pursuitRunAt=2;
    #huntRestUntil=1;
    #huntRepositionUntil=0;
    #huntRepositionGoal?:Vec;
    #huntLastVelocity?:Vec;
    #huntRepositionAt=0;
    #huntFocus?:Vec;
    #anchorJumpAt=18;
    #anchorJumpStarted=-Infinity;
    #anchorRestUntil=1;
    #anchorTarget?:Target;
    #roarAt=20;
    #roarStarted=-Infinity;
    #stationaryPunchStarted=-Infinity;
    #stationaryRestUntil=0;
    #time = 0;
    #health: number;
    #damageImpact: Vec | null = null;
    get damageImpact(): Readonly<Vec> | null { return this.#damageImpact; }
    #gait = 0;
    #gaitRate = 0;
    #headYaw = 0;
    #headPitch = 0;
    #nextDecision = 0;
    #commitUntil = 0;
    #tactic: Tactic = 'hunt';
    #goal: Vec;
    #memory: Observation[] = [];
    #observedId = '';
    #visibleSince = 0;
    #lastSeen = 0;
    #previousTargetVelocity: Vec = { x: 0, y: 0, z: 0 };
    #active: Active | null = null;
    #stopForAction = false;
    #idleUntil = 0;
    #idleCompleted = false;
    #lastTravelAt = -Infinity;
    #pressure = 0;
    #pressureAt = 0;
    #lastStaggerAt=-10;
    #directorUntil = 0;
    #threatSince=-1;
    #directorAttackAt = 0;
    #directorRetreatAt = -30;
    #directorReentry = false;
    #directorRoute:Vec[]=[];
    #cooldowns = new Map<string, number>();
    #shots: Shot[] = [];
    #events: Event[] = [];
    #pendingEvents: Event[] = [];
    #stepping = false;
    #serial = 0;
    #eventSerial = 0;
    #damageReceipts = new Map<string, number>();
    #feet: Record<string, Vec> = {};
    #footSwings = new Map<string, {
        from: Vec;
        to: Vec;
    }>();
    #limbs: Record<string, Vec> = {};
    #authoredAnimation?:AuthoredAnimation;
    #updatingPose=false;
    #volumeAxes: Record<string, {
        x: Vec;
        y: Vec;
        z: Vec;
    }> = {};
    #previousPose: Record<string, Vec> = {};
    #lastContacts = new Map<string, number>();
    #limbVelocities: Record<string, Vec> = {};
    #blocked = 0;
    #stalled = 0;
    #escapeUntil = 0;
    #escapeDirection: Vec = { x: 0, y: 0, z: 0 };
    #avoidSign = 1;
    #vertical = 0;
    #airborne = false;
    #stagger = 0;
    #recoverUntil = 0;
    #jumpVelocity: Vec = { x: 0, y: 0, z: 0 };
    #navYaw = 0;
    #nextNavigation = 0;
    #lateralSpeed = 0;
    #misses = 0;
    #directorShots=new Map<number,boolean>();
    #lastAbility = '';
    #nextTraversal = 0;
    #leapGoal: Vec | null = null;
    #leapPrepareUntil = 0;
    #comboUntil = 0;
    #comboDepth = 0;
    #disposed = false;
    hasLiveAttack(serial: number): boolean {
        return this.#active?.serial === serial || this.#shots.some(shot => shot.live && shot.attack === serial);
    }
    /** Compact trusted recovery state; geometry, environment and projectiles are reconstructed. */
    checkpoint() {
        return { position: { ...this.#position }, yaw: this.#yaw, health: this.#health, time: this.#time,
            cooldowns: [...this.#cooldowns], roarAt: this.#roarAt, anchorJumpAt: this.#anchorJumpAt,
            pursuitRunAt: this.#pursuitRunAt, serial: this.#serial, eventSerial: this.#eventSerial,
            velocity:{...this.#velocity}, yawVelocity:this.#yawVelocity, speed:this.#speed, gait:this.#gait,
            vertical:this.#vertical, airborne:this.#airborne, jumpVelocity:{...this.#jumpVelocity},
            runApproachUntil:this.#runApproachUntil, pursuitRunUntil:this.#pursuitRunUntil,
            huntRestUntil:this.#huntRestUntil, anchorRestUntil:this.#anchorRestUntil };
    }
    restoreCheckpoint(state: ReturnType<TitanEncounter['checkpoint']>): void {
        if (!Object.values(state.position).every(Number.isFinite) || !Number.isFinite(state.yaw) ||
            !(state.health > 0 && state.health <= this.species.health) || !(state.time >= 0)) throw Error('Invalid monster checkpoint');
        this.#position = { ...state.position };
        const area = this.#env.roamBoundary;
        if (area && Math.hypot(state.position.x - area.x, state.position.z - area.z) > area.radius - this.species.radius) {
            this.#position = this.#boundedGoal(state.position);
            this.#position.y = this.#env.ground(this.#position.x, this.#position.z);
        }
        this.#goal = { ...this.#position };
        this.#yaw = state.yaw; this.#health = state.health; this.#time = state.time;
        this.#cooldowns = new Map(state.cooldowns); this.#roarAt = state.roarAt; this.#anchorJumpAt = state.anchorJumpAt;
        this.#pursuitRunAt = state.pursuitRunAt; this.#serial = state.serial; this.#eventSerial = state.eventSerial;
        this.#velocity={...state.velocity}; this.#yawVelocity=state.yawVelocity; this.#speed=state.speed; this.#gait=state.gait;
        this.#vertical=state.vertical; this.#airborne=state.airborne; this.#jumpVelocity={...state.jumpVelocity};
        this.#runApproachUntil=state.runApproachUntil; this.#pursuitRunUntil=state.pursuitRunUntil;
        this.#huntRestUntil=state.huntRestUntil; this.#anchorRestUntil=state.anchorRestUntil;
        this.#shots = []; this.#events = []; this.#pendingEvents = []; this.#active = null;
        this.#nextDecision = this.#time; this.#updatePose(0);
    }
    constructor(id: string, species: Readonly<Species>, position: Vec, environment: Environment, initial: {
        health?: number;
        yaw?: number;
    } = {}) {
        if (!id || !Object.isFrozen(species) || Object.values(position).some(v => !Number.isFinite(v)))
            throw Error('Trusted registered species and valid encounter required');
        if (environment.bounds.maxX - environment.bounds.minX < species.arena.minWidth || environment.bounds.maxZ - environment.bounds.minZ < species.arena.minWidth)
            throw Error('Arena too small');
        this.id = id;
        this.species = species;
        this.#env = environment;
        if(species.director?.roarInterval)this.#roarAt=species.director.roarInterval;
        if(species.stationary)this.#roarAt=species.stationary.firstRoarAfter??20;
        if(species.hunting){this.#roarAt=species.hunting.roarInterval;this.#huntRestUntil=species.hunting.restSeconds??1;}
        if(species.anchored){this.#anchorJumpAt=species.anchored.jumpInterval;this.#roarAt=species.anchored.roarInterval;}
        this.#initial = { ...position };
        this.#position = { ...position };
        this.#goal = { ...position };
        this.#health = initial.health ?? species.health;
        this.#yaw = initial.yaw ?? 0;
        if (!Number.isFinite(this.#health) || this.#health <= 0 || this.#health > species.health || !Number.isFinite(this.#yaw))
            throw Error("Invalid initial state");
        if (!this.#valid(position, position))
            throw Error('Unsafe initial pose');
        this.#position.y = environment.ground(position.x, position.z);
        this.#updatePose();
    }
    #emit(kind: Event['kind'], type: string, position: Vec, extra: Partial<Event> = {}) {
        if (this.#events.length + this.#pendingEvents.length >= 128)
            return;
        const queue = this.#stepping ? this.#events : this.#pendingEvents;
        queue.push({ id: `${this.id}:event:${++this.#eventSerial}`, encounterId: this.id, kind, type, position: { ...position }, ...(this.#active ? { attackId: `${this.id}:attack:${this.#active.serial}` } : {}), ...extra });
    }
    #crouch() {
        const a = this.#active;
        if (!a)
            return 0;
        const t = titanTimeline(a.definition, this.#time - a.start), p = t.progress;
        const eased = p * p * (3 - 2 * p);
        return (a.definition.crouch ?? 0) * (t.stage === 'WARNING' ? eased : t.stage === 'RECOVERY' ? 1 - eased : t.stage === 'COOLDOWN' ? 0 : 1);
    }
    #anchor(joint: string) {
        if(this.#env.authoredPose&&!this.#updatingPose&&this.#limbs[joint])return this.#limbs[joint];
        const j = this.species.joints[joint], local = j.position, root = { ...this.#position, y: this.#position.y - (j.foot ? 0 : this.#crouch()) }, head = this.species.joints.head?.position, neck = this.species.joints.neck;
        if (!head || !this.species.movement.independentAim)
            return titanAnchor(root, this.#yaw, local);
        const weight = neck?.aimWeight ?? 0;
        if (j.bone === 'Neck')
            return titanAimedJoint(root, this.#yaw, local, neck?.position ?? head, this.#headYaw * weight, this.#headPitch * weight);
        if (joint === 'head' || joint === 'mouth' || ['Head', 'Jaw'].includes(j.bone)) {
            const moved = neck ? titanAimedJoint({ x: 0, y: 0, z: 0 }, 0, head, neck.position, this.#headYaw * weight, this.#headPitch * weight) : head;
            const aimed = titanAimedJoint({ x: 0, y: 0, z: 0 }, 0, local, head, this.#headYaw, this.#headPitch);
            return titanAnchor(root, this.#yaw, { x: aimed.x + moved.x - head.x, y: aimed.y + moved.y - head.y, z: aimed.z + moved.z - head.z });
        }
        return titanAnchor(root, this.#yaw, local);
    }
    #valid(from: Vec, to: Vec, flightLift?: number) {
        const b=this.#env.bounds,r=this.species.radius,g=this.#env.ground(to.x,to.z);
        if(!Number.isFinite(g)||!Number.isFinite(to.x)||!Number.isFinite(to.z)||to.x<b.minX+r||to.x>b.maxX-r||to.z<b.minZ+r||to.z>b.maxZ-r)return false;
        const area=this.#env.roamBoundary;
        if(area&&Math.hypot(to.x-area.x,to.z-area.z)>area.radius-r)return false;
        if(this.#env.navigation==='city-bounds')return true;
        if((flightLift===undefined&&Math.abs(g-this.#env.ground(from.x,from.z))>this.species.movement.stepHeight+Math.hypot(to.x-from.x,to.z-from.z)*this.species.arena.maxSlope)||
            !this.#env.traversable(from,to,r,this.species.height))return false;
        if(!this.#env.poseClear)return true;
        if(this.species.director&&flightLift!==undefined){
            // Each point of a ballistic sweep has its own terrain-relative lift.
            // Reusing the destination lift at the start can falsely block a landing.
            for(let i=0;i<=2;i++){
                const t=i/2,p={x:from.x+(to.x-from.x)*t,y:from.y,z:from.z+(to.z-from.z)*t};
                const height=this.#position.y+(g+flightLift-this.#position.y)*t;
                if(!this.#env.poseClear(p,p,this.#yaw,Math.max(0,height-this.#env.ground(p.x,p.z))))return false;
            }
            return true;
        }
        return this.#env.poseClear(from,to,this.#yaw,flightLift??Math.max(0,this.#position.y-this.#env.ground(from.x,from.z)));
    }
    #target(targets: readonly Target[]): Target | undefined {
        const s = this.species;
        let chosen: Target | undefined, best = Infinity;
        const eye = s.joints.head ? this.#anchor('head') : { ...this.#position, y: this.#position.y + s.height * .8 };
        for (const t of targets.slice(0, 16)) {
            if (!t.authorized || !t.alive || t.encounterId !== this.id || t.radius <= 0 || Object.values(t.position).some(v => !Number.isFinite(v)) || Object.values(t.velocity).some(v => !Number.isFinite(v)))
                continue;
            const d = distance(eye, t.position), angle = Math.abs(wrap(Math.atan2(t.position.x - eye.x, t.position.z - eye.z) - this.#yaw));
            if (d <= s.senses.range && angle <= s.senses.fov / 2 && d < best && (s.senses.pursueOccluded || this.#env.lineOfSight(eye, t.position))) {
                chosen = t;
                best = d;
            }
        }
        return chosen;
    }
    #withinCone(origin: Vec, target: Vec, cone: number) { const d = unit(origin, target); return d.x * Math.sin(this.#yaw) + d.z * Math.cos(this.#yaw) >= Math.cos(cone); }
    #withinProjectileFireRange(target: Target) {
        const range = this.species.director?.projectileFireRange;
        return range === undefined || Math.hypot(target.position.x - this.#position.x, target.position.z - this.#position.z) <= range;
    }
    #eligible(a: Ability, t: Target,ignoreCooldown=false,ignoreFacing=false) {
        if (a.mechanism === 'projectile' && !t.scenery && !this.#withinProjectileFireRange(t)) return false;
        if((this.species.director||this.species.stationary)&&a.mechanism==='sweep'){const lead=Math.min(1.5,a.warning+a.windup+a.active*.5);t={...t,position:{x:t.position.x+t.velocity.x*lead,y:t.position.y+t.velocity.y*lead,z:t.position.z+t.velocity.z*lead}};}
        const origin = this.#anchor(a.requires[0]), d = distance(origin, t.position), alt = t.position.y - this.#env.ground(t.position.x, t.position.z);
        if(a.mechanism==='sweep'&&a.contactBounds){const dx=t.position.x-this.#position.x,dz=t.position.z-this.#position.z,c=Math.cos(this.#yaw),s=Math.sin(this.#yaw),p={x:c*dx-s*dz,y:t.position.y-this.#position.y,z:s*dx+c*dz},bounds=a.contactBounds;if((['x','y','z']as const).some(k=>p[k]<bounds.min[k]-t.radius||p[k]>bounds.max[k]+t.radius))return false;}
        if (a.mechanism === 'sweep' && !a.contactBounds && !a.requires.some(name => {
            const j = this.species.joints[name], pivot = a.pivot ? { ...a.pivot, x: name === 'hand-right' ? -a.pivot.x : a.pivot.x } : j.position, p = titanAnchor(this.#position, this.#yaw, pivot), radius = a.radius + t.radius;
            return distance(p, t.position) <= Math.min(j.reach ?? Infinity, Math.hypot(a.reach ?? 0, a.lift ?? 0)) + radius && t.position.y >= p.y - radius && t.position.y <= p.y + (a.lift ?? 0) + radius;
        }))
            return false;
        return (a.unlockBelow === undefined || this.#health / this.species.health <= a.unlockBelow) && (ignoreCooldown||this.#time >= (this.#cooldowns.get(a.id) ?? 0)) && d >= a.minRange && d <= a.maxRange && alt <= a.maxAltitude && (ignoreFacing||((a.contactBounds||a.horizontalCone)?Math.abs(wrap(Math.atan2(t.position.x-this.#position.x,t.position.z-this.#position.z)-this.#yaw))<=a.cone:this.#withinCone(origin,t.position,a.cone))) && (t.scenery || this.#env.lineOfSight(origin, t.position));
    }
    #leapDestination(goal: Vec, a: Ability): Vec | null {
        const m = this.species.movement, nominalFlight = 2 * m.jumpSpeed / m.gravity, d = Math.hypot(goal.x - this.#position.x, goal.z - this.#position.z), travel = Math.min(a.maxRange, m.run * nominalFlight, d);
        if (travel < Math.max(.001, a.minRange))
            return null;
        const end = { x: this.#position.x + (goal.x - this.#position.x) / d * travel, y: this.#position.y, z: this.#position.z + (goal.z - this.#position.z) / d * travel }, b = this.#env.bounds, r = this.species.radius, landing = this.#env.ground(end.x, end.z);
        if (end.x < b.minX + r || end.x > b.maxX - r || end.z < b.minZ + r || end.z > b.maxZ - r || m.jumpSpeed ** 2 - 2 * m.gravity * (landing - this.#position.y) < 0)
            return null;
        const flight = (m.jumpSpeed + Math.sqrt(m.jumpSpeed ** 2 - 2 * m.gravity * (landing - this.#position.y))) / m.gravity;
        if (flight > a.active || travel > m.run * flight) return null;
        const heading=Math.atan2(end.x-this.#position.x,end.z-this.#position.z);
        // Forecast the same acceleration-limited body turn used during flight.
        const turns=[this.#yaw],turnSteps=Math.ceil(flight/.05),turnDt=flight/turnSteps;
        let yaw=this.#yaw,yawVelocity=this.#yawVelocity;
        if(this.species.director)for(let i=0;i<turnSteps;i++){
            const error=wrap(heading-yaw),rate=Math.sign(error)*Math.min(m.turnRate,Math.sqrt(2*m.turnAcceleration*Math.abs(error)));
            yawVelocity=move(yawVelocity,rate,m.turnAcceleration*turnDt);
            const step=yawVelocity*turnDt;
            yaw=wrap(yaw+(Math.sign(step)===Math.sign(error)&&Math.abs(step)>Math.abs(error)?error:step));turns.push(yaw);
        }
        const flightYaw=(time:number)=>this.species.director?turns[Math.min(turnSteps,Math.round(time/turnDt))]:this.#yaw;
        for (const [dx, dz] of [[0, 0], [18, 0], [-18, 0], [0, 18], [0, -18]]) {
            const p = { ...end, x: end.x + dx, z: end.z + dz };
            if (!(this.#env.poseClear?.(p, p, flightYaw(flight), 0) ?? this.#env.traversable(p, p, r, this.species.height)))
                return null;
        }
        const samples=this.species.director?Math.max(24,Math.ceil(travel/50)):24;
        for (let i = 0; i <= samples; i++) {
            const t = i / samples, p = { x: this.#position.x + (end.x - this.#position.x) * t, y: this.#position.y, z: this.#position.z + (end.z - this.#position.z) * t }, height=this.#position.y + m.jumpSpeed * (t * flight) - m.gravity * (t * flight) ** 2 / 2, terrain=this.#env.ground(p.x,p.z), lift = Math.max(0,height-terrain);
            if(this.species.director&&i>0&&i<samples&&height<=terrain)return null;
            if (!(this.#env.poseClear?.(p, p, flightYaw(t*flight), lift) ?? this.#env.traversable(p, p, r, this.species.height)))
                return null;
        }
        return end;
    }
    #traversalDestination(goal: Vec, a: Ability): Vec | null {
        const direct = this.#leapDestination(goal, a);
        if (direct)
            return direct;
        const heading = Math.atan2(goal.x - this.#position.x, goal.z - this.#position.z);
        let best:Vec|null=null,remaining=Math.hypot(goal.x-this.#position.x,goal.z-this.#position.z);
        for (const offset of this.species.director?[0,.3,-.3,.6,-.6,1,-1,1.5,-1.5]:[.6,-.6,1.1,-1.1])
            for (const span of this.species.director?[a.maxRange,a.maxRange*.8,a.maxRange*.6,a.maxRange*.4]:[a.maxRange,a.maxRange*.65]) {
                const angle = heading + offset;
                if (!this.species.director && Math.abs(wrap(angle - this.#yaw)) > Math.PI / 2)
                    continue;
                const point = { x: this.#position.x + Math.sin(angle) * span, y: this.#position.y, z: this.#position.z + Math.cos(angle) * span }, landing = this.#leapDestination(point, a);
                if (landing){const d=Math.hypot(goal.x-landing.x,goal.z-landing.z);if(d<remaining){if(!this.species.director)return landing;best=landing;remaining=d;}}
            }
        return best;
    }
    #plan(t: Target | undefined, threats: readonly Threat[]) {
        const profile = difficulties[this.species.level];
        this.#nextDecision = this.#time + (this.species.hunting?.decisionInterval??.2);
        const roar=this.species.director;
        if(roar?.roarDuration){
            if(!this.#active&&(this.#time<this.#roarStarted+roar.roarDuration||this.#time>=this.#roarAt)){
                this.#goal={...this.#position};this.#stopForAction=true;
                if(this.#time>=this.#roarAt&&(roar.roarBrakeScale||Math.hypot(this.#velocity.x,this.#velocity.z)<.5&&Math.abs(this.#yawVelocity)<.015)){
                    this.#roarStarted=this.#time;this.#roarAt=this.#time+roar.roarInterval!;
                    this.#emit('animation','roar',this.#position,{ability:'visual-roar'});
                }
                return;
            }
            if(this.#roarStarted!==-Infinity&&this.#time>=this.#roarStarted+roar.roarDuration){this.#stopForAction=false;this.#idleCompleted=false;}
        }
        if(this.species.hunting){
            const p=this.species.hunting;
            if(this.#active)return;
            if(this.#time<this.#huntRestUntil||this.#time<this.#roarStarted+p.roarSeconds){this.#goal={...this.#position};this.#stopForAction=true;return;}
            if(this.#time>=this.#roarAt){
                this.#goal={...this.#position};this.#stopForAction=true;
                if(Math.hypot(this.#velocity.x,this.#velocity.z)<.5&&Math.abs(this.#yawVelocity)<.015){
                    this.#roarStarted=this.#time;this.#roarAt=this.#time+p.roarInterval;
                    this.#huntRestUntil=this.#time+p.roarSeconds+1;
                    this.#emit('animation','roar',this.#position,{ability:'visual-roar'});
                }return;
            }
            if(!t){this.#goal={...this.#position};this.#stopForAction=true;return;}
            this.#huntFocus=t.position;
            const previous=this.#huntLastVelocity,speed=Math.hypot(t.velocity.x,t.velocity.z),oldSpeed=previous?Math.hypot(previous.x,previous.z):0;
            const changed=previous&&speed>30&&oldSpeed>30&&(previous.x*t.velocity.x+previous.z*t.velocity.z)/(speed*oldSpeed)<.8;
            if(p.flankDistance){
                this.#huntLastVelocity??={x:0,y:0,z:0};
                this.#huntLastVelocity.x=t.velocity.x;this.#huntLastVelocity.y=t.velocity.y;this.#huntLastVelocity.z=t.velocity.z;
            }
            const facing=Math.abs(wrap(Math.atan2(t.position.x-this.#position.x,t.position.z-this.#position.z)-this.#yaw));
            let approaching=false;
            if(p.approachBeforeShot&&p.runDistance&&Math.hypot(t.position.x-this.#position.x,t.position.z-this.#position.z)>p.combatDistance+this.species.radius){
                approaching=this.#time<this.#pursuitRunUntil;
                if(!approaching&&this.#time>=this.#pursuitRunAt&&distance(this.#position,t.position)>=p.runDistance){
                    if(!this.#runApproachUntil)this.#runApproachUntil=this.#time+2.5;
                    if(this.#time<this.#runApproachUntil)approaching=true;
                    else{this.#runApproachUntil=0;this.#pursuitRunAt=this.#time+(p.runCooldown??8);}
                }
            }
            const ability=this.species.abilities.find(a=>this.#eligible(a,t)&&(a.mechanism==='sweep'||!approaching&&facing<.15));
            if(ability&&this.#time>=difficulties[this.species.level].reaction){
                if(this.#start(ability,t)||this.#stopForAction)return;
            }
            this.#stopForAction=false;this.#idleCompleted=false;this.#tactic='hunt';
            // Keep a firing lane rather than pursue a faster airplane across the city.
            const dx=t.position.x-this.#position.x,dz=t.position.z-this.#position.z,d=Math.hypot(dx,dz)||1;
            const range=Math.min(Math.max(0,d-p.combatDistance),p.roamRadius);
            let x=this.#position.x+dx/d*range,z=this.#position.z+dz/d*range;
            if(p.flankDistance&&p.repositionSeconds){
                if((changed||this.#misses>0)&&this.#time>=this.#huntRepositionAt){
                    const side=this.#serial%2===0?1:-1;
                    this.#huntRepositionGoal={x:x-dz/d*p.flankDistance*side,y:this.#position.y,z:z+dx/d*p.flankDistance*side};
                    this.#huntRepositionUntil=this.#time+p.repositionSeconds;
                    this.#huntRepositionAt=this.#time+p.repositionSeconds+2;
                }
                if(this.#huntRepositionGoal&&this.#time<this.#huntRepositionUntil){x=this.#huntRepositionGoal.x;z=this.#huntRepositionGoal.z;this.#tactic='reposition';}
            }
            const span=Math.hypot(x-this.#initial.x,z-this.#initial.z);
            if(span>p.roamRadius){x=this.#initial.x+(x-this.#initial.x)*p.roamRadius/span;z=this.#initial.z+(z-this.#initial.z)*p.roamRadius/span;}
            this.#goal=this.#boundedGoal({x,y:this.#position.y,z});
            if(p.runSeconds&&p.runCooldown&&p.runDistance&&d>=p.runDistance&&this.#time>=this.#pursuitRunAt&&
                Math.hypot(this.#velocity.x,this.#velocity.z)>this.species.movement.walk*.6&&facing<.4){
                this.#runApproachUntil=0;
                this.#pursuitRunUntil=this.#time+p.runSeconds;
                this.#pursuitRunAt=this.#pursuitRunUntil+p.runCooldown;
            }
            return;
        }
        if(this.species.anchored){
            const p=this.species.anchored;
            this.#tactic='observe';
            this.#anchorTarget=t;
            if(this.#active||this.#time<this.#anchorJumpStarted+p.jumpSeconds+p.landSeconds||this.#time<this.#roarStarted+p.roarSeconds||this.#time<this.#anchorRestUntil)return;
            if(this.#time>=this.#anchorJumpAt){
                this.#anchorJumpStarted=this.#time;this.#anchorJumpAt=this.#time+p.jumpInterval;
                this.#anchorRestUntil=this.#time+p.jumpSeconds+p.landSeconds+1;
                this.#emit('animation','jump',this.#position,{ability:'vertical-jump'});return;
            }
            if(this.#time>=this.#roarAt){
                this.#roarStarted=this.#time;this.#roarAt=this.#time+p.roarInterval;
                this.#anchorRestUntil=this.#time+p.roarSeconds+1;
                this.#emit('animation','roar',this.#position,{ability:'visual-roar'});return;
            }
            if(!t||Math.abs(this.#yawVelocity)>.08)return;
            const punch=this.species.abilities.find(a=>a.mechanism==='sweep'&&this.#eligible(a,t));
            if(punch){this.#start(punch,t);return;}
            if(Math.abs(wrap(Math.atan2(t.position.x-this.#position.x,t.position.z-this.#position.z)-this.#yaw))>.12)return;
            const ability=this.species.abilities.find(a=>this.#eligible(a,t));
            if(ability)this.#start(ability,t);
            return;
        }
        if(this.species.stationary){
            const profile=this.species.stationary;
            this.#tactic='observe';
            if(this.#active || this.#time<this.#stationaryRestUntil || this.#time<this.#roarStarted+profile.roarDuration ||
                this.#time<this.#stationaryPunchStarted+(profile.idlePunchDuration??0))return;
            const punch=this.species.abilities[0];
            if(t&&punch&&this.#eligible(punch,t)&&this.#start(punch,t)){
                this.#stationaryPunchStarted=this.#time;
                this.#stationaryRestUntil=this.#time+punch.warning+punch.windup+punch.active+punch.recovery+(profile.actionRestSeconds??0);
                return;
            }
            if(this.#time>=this.#roarAt){
                this.#roarStarted=this.#time;this.#roarAt=this.#time+profile.roarInterval;
                this.#stationaryRestUntil=this.#time+profile.roarDuration+(profile.actionRestSeconds??0);
                this.#emit('animation','roar',this.#position,{ability:'stationary-roar'});return;
            }
            // A distant aircraft still sees an authored threat display. This is
            // presentation only: attack damage continues to require a real sweep.
            if(profile.idlePunchDuration && this.#stationaryPunchStarted<this.#roarStarted){
                this.#stationaryPunchStarted=this.#time;
                this.#stationaryRestUntil=this.#time+profile.idlePunchDuration+(profile.actionRestSeconds??0);
                this.#emit('animation','punch',this.#position,{ability:'stationary-display-punch'});
            }
            return;
        }

        if(this.#stopForAction)return;
        if (!t) {
            this.#tactic = this.#memory.length ? 'hunt' : 'recover';
            this.#goal = { ...(this.#memory.at(-1)?.position ?? this.#position) };
            return;
        }
        if (this.#observedId !== t.id) {
            this.#observedId = t.id;
            this.#visibleSince = this.#time;
            this.#memory = [];
        }
        this.#lastSeen = this.#time;
        const turn = wrap(Math.atan2(t.velocity.x, t.velocity.z) - Math.atan2(this.#previousTargetVelocity.x, this.#previousTargetVelocity.z));
        this.#previousTargetVelocity = { ...t.velocity };
        this.#memory.push({ at: this.#time, position: { ...t.position }, velocity: { ...t.velocity }, turn, rear: (t.position.x - this.#position.x) * Math.sin(this.#yaw) + (t.position.z - this.#position.z) * Math.cos(this.#yaw) < 0 });
        while (this.#memory.length > 90 || this.#memory[0] && this.#time - this.#memory[0].at > profile.memory)
            this.#memory.shift();
        if (this.#time - this.#visibleSince < profile.reaction)
            return;
        const d = distance(this.#position, t.position), speed = Math.hypot(t.velocity.x, t.velocity.z), recent = this.#memory.slice(-15), circling = Math.abs(recent.reduce((n, v) => n + v.turn, 0)) > .8, stationary = speed < 20, high = t.position.y - this.#position.y > this.species.height;
        const rearPressure = d < this.species.height * 3 && recent.filter(v => v.rear).length > recent.length * .6;
        const threatenedBody=this.species.director?this.#anchor('body'):this.#position;
        let danger = threats.slice(0, 32).some(p => p.encounterId === this.id && distance(p.position, this.#position) <= this.species.senses.range && this.#env.lineOfSight(this.#anchor('body'), p.position) && projectileImpactFraction(p.position, { x: p.position.x + p.velocity.x * 2, y: p.position.y + p.velocity.y * 2, z: p.position.z + p.velocity.z * 2 }, { x: this.#anchor('body').x + this.#velocity.x * 2, y: this.#anchor('body').y + this.#velocity.y * 2, z: this.#anchor('body').z + this.#velocity.z * 2 }, this.#velocity, 2, this.species.radius + p.radius) !== null);
        if(this.species.director){if(danger&&this.#threatSince<0)this.#threatSince=this.#time;else if(!danger)this.#threatSince=-1;danger=danger&&this.#time-this.#threatSince>=profile.reaction;}
        const available = this.species.abilities.filter(a => this.#eligible(a, t,false,!!this.species.director));
        if(this.species.director){this.#direct(t,danger,available);return;}
        const scores: Record<Tactic, number> = {retreat:-Infinity,reengage:-Infinity,observe:-Infinity, hunt: .3, intercept: speed > 30 ? .65 : .2, 'control-space': high ? .8 : .2, reposition: circling || rearPressure ? .9 : .3, defend: danger ? .8 + .8 * profile.awareness : .05, recover: this.#time < this.#recoverUntil ? 1.5 : .05, attack: available.length ? 1.05 : .1 };
        if (rearPressure && available.some(a => a.requires.includes('tail')))
            scores.attack += .25;
        if (this.species.personality === 'defensive')
            scores.defend += .15;
        if (this.species.personality === 'aggressive')
            scores.attack += .1 + (1 - this.#health / this.species.health) * .2;
        if (d > this.species.height * 3)
            scores.intercept += .3;
        if (this.#misses > 1)
            scores.reposition += Math.min(.5, this.#misses * .1);
        const winner = (Object.keys(scores) as Tactic[]).reduce((a, b) => scores[a] >= scores[b] ? a : b);
        const renewIntent = this.#time >= this.#commitUntil || scores[winner] > scores[this.#tactic] + .3;
        const previousGoal = this.#goal;
        if (renewIntent) {
            this.#tactic = winner;
            this.#commitUntil = this.#time + Math.max(this.species.movement.intentDuration ?? .6, profile.reaction * 2);
        }
        const lead = clamp(d / Math.max(100, this.species.movement.run + speed), 0, 3) * profile.prediction;
        this.#goal = { x: t.position.x + t.velocity.x * lead, y: this.#position.y, z: t.position.z + t.velocity.z * lead };
        if (this.#tactic === 'reposition' || this.#tactic === 'defend') {
            const span = this.species.movement.repositionDistance ?? this.species.height;
            const side = this.#avoidSign * span;
            // A travel-capable species commits to a forward flanking leg instead of
            // repeatedly selecting a point directly beside its changing heading.
            const forward = this.species.movement.repositionDistance ? span * .75 : 0;
            this.#goal = renewIntent ? { x: this.#position.x + Math.cos(this.#yaw) * side + Math.sin(this.#yaw) * forward, y: this.#position.y, z: this.#position.z - Math.sin(this.#yaw) * side + Math.cos(this.#yaw) * forward } : previousGoal;
        }
        if (this.#tactic === 'control-space') {
            this.#goal.x -= t.velocity.x * 2;
            this.#goal.z -= t.velocity.z * 2;
        }
        const travelSpan = this.species.movement.repositionDistance;
        if (travelSpan && ['attack', 'intercept', 'control-space'].includes(this.#tactic) &&
            Math.hypot(t.position.x - this.#position.x, t.position.z - this.#position.z) < travelSpan * .8 &&
            !available.some(a => a.mechanism === 'sweep' || a.mechanism === 'charge')) {
            // Do not park underneath an airborne target: advance to another usable
            // firing angle, retaining the leg while the aircraft moves overhead.
            const reached = Math.hypot(previousGoal.x - this.#position.x, previousGoal.z - this.#position.z) < this.species.radius * 2;
            this.#goal = renewIntent || reached ? {
                x: this.#position.x + Math.sin(this.#yaw) * travelSpan + Math.cos(this.#yaw) * travelSpan * .6 * this.#avoidSign,
                y: this.#position.y,
                z: this.#position.z + Math.cos(this.#yaw) * travelSpan - Math.sin(this.#yaw) * travelSpan * .6 * this.#avoidSign
            } : previousGoal;
        }
        if (this.#tactic === 'recover')
            this.#goal = { ...this.#position };
        const bounds = this.#env.bounds, margin = this.species.radius + 100;
        this.#goal.x = clamp(this.#goal.x, bounds.minX + margin, bounds.maxX - margin);
        this.#goal.z = clamp(this.#goal.z, bounds.minZ + margin, bounds.maxZ - margin);
        if (this.#leapGoal && !this.#active) {
            if (danger || this.#time > this.#leapPrepareUntil)
                this.#leapGoal = null;
            else if (Math.hypot(this.#velocity.x, this.#velocity.z) > 1)
                return;
            else {
                const leap = this.species.abilities.find(a => a.mechanism === 'leap'), landing = leap && this.#leapDestination(this.#leapGoal, leap);
                this.#leapGoal = null;
                if (leap && landing && this.#start(leap, t, landing))
                    return;
            }
        }
        if (this.species.movement.traversalLeap && !this.#active && this.#time >= this.#nextTraversal && this.#tactic !== 'recover' && !danger && Math.hypot(this.#goal.x - this.#position.x, this.#goal.z - this.#position.z) > this.species.height) {
            this.#nextTraversal = this.#time + 5;
            const leap = this.species.abilities.find(a => a.mechanism === 'leap' && this.#time >= (this.#cooldowns.get(a.id) ?? 0));
            const landing = leap && this.#traversalDestination(this.#goal, leap);
            if (landing && (!this.species.movement.traversalOnlyWhenBlocked || !this.#valid(this.#position, landing))) {
                this.#leapGoal = landing;
                if(this.species.movement.idleBetweenActions)this.#stopForAction=true;
                this.#leapPrepareUntil = this.#time + this.species.movement.run / this.species.movement.deceleration + 2;
                return;
            }
        }
        if (!this.#active && available.length && (this.#tactic === 'attack' || this.#tactic === 'defend')) {
            // Rank practical geometry, adaptation and continuity; never force a scripted power rotation.
            const scored = available.filter(a => this.#tactic !== 'defend' || a.moving && ['projectile', 'beam'].includes(a.mechanism)).map(a => ({ a, score: (a.mechanism === 'projectile' || a.mechanism === 'beam' ? (high ? .8 : .4) : .5) + (stationary && a.mechanism === 'area' ? .5 : 0) + (circling && a.directional ? .3 : 0) - (a.id === this.#lastAbility ? this.#misses * .15 : 0) + (a.moving && this.#speed > 1 ? .15 : 0) })).sort((a, b) => b.score - a.score || a.a.id.localeCompare(b.a.id));
            for (const candidate of scored)
                if (this.#start(candidate.a, t))
                    break;
        }
        if(!this.#active&&!this.#stopForAction)this.#idleCompleted=false;
    }
    /** Bounded extension of the shared planner: intentions use the same flight,
     * anatomy, abilities and collision authority as every other Titan. */
    #direct(t: Target, danger: boolean, available: readonly Ability[]) {
        const d = this.species.director!, m = this.species.movement;
        const horizontal = Math.hypot(t.position.x - this.#position.x, t.position.z - this.#position.z);
        this.#pressure *= Math.exp(-(this.#time - this.#pressureAt) / 3);
        this.#pressureAt = this.#time;
        const active = this.#active;
        const engaging = d.engagementRange !== undefined && horizontal <= d.engagementRange;
        if (active) {
            const stage = titanTimeline(active.definition, this.#time - active.start).stage;
            if (danger && active.definition.interruptible && ['WARNING', 'WINDUP'].includes(stage)) {
                this.#cooldowns.set(active.definition.id, this.#time + active.definition.cooldown);
                this.#active = null;
                this.#directorUntil = 0;
            }
            else {
                // Mobile ranged attacks must not hold a stale movement destination
                // while the aircraft flies away during the authored attack.
                if(active.definition.moving && !active.scenery && !engaging && (d.maintainCombatDistance || horizontal>4000)){
                    this.#goal=this.#combatGoal(t);
                }
                return;
            }
        }
        if (t.scenery) {
            this.#engageWithinRange(t, available, horizontal);
            return;
        }
        if (this.#leapGoal) {
            if (danger || this.#time > this.#leapPrepareUntil)
                this.#leapGoal = null;
            else if (Math.hypot(this.#velocity.x, this.#velocity.z) > 1)
                return;
            else {
                const leap = this.species.abilities.find(a => a.mechanism === 'leap'), landing = leap && this.#leapDestination(this.#leapGoal, leap);
                this.#leapGoal = null;
                if (leap && landing && this.#start(leap, t, landing))
                    return;
            }
        }
        const closing = horizontal > 1 ? -((t.position.x - this.#position.x) * t.velocity.x + (t.position.z - this.#position.z) * t.velocity.z) / horizontal : 0;
        const pressured = this.#pressure >= d.pressureThreshold;
        const canRetreat = this.#time - this.#directorRetreatAt > 18;
        const retreatScore = canRetreat ? ((danger ? 1.4 : 0) + (pressured ? 1 : 0) + (this.#misses >= 3 ? .8 : 0)) : .0;
        if (this.#directorRoute.length > 1 && Math.hypot(this.#goal.x - this.#position.x, this.#goal.z - this.#position.z) < this.species.radius * 1.5) {
            this.#directorRoute.shift();
            this.#goal = this.#directorRoute[0];
        }
        if (this.#tactic === 'defend' && this.#time < this.#directorUntil)
            return;
        if (danger && !canRetreat) {
            for (const side of [1, -1]) {
                const goal = this.#boundedGoal({ x: this.#position.x + Math.sin(this.#yaw + side * .9) * m.run * 1.5, y: this.#position.y, z: this.#position.z + Math.cos(this.#yaw + side * .9) * m.run * 1.5 }), route = this.#routeTo(goal);
                if (route) {
                    this.#goal = route[0];
                    this.#directorRoute = route;
                    this.#tactic = 'defend';
                    this.#directorUntil = this.#time + 2;
                    return;
                }
            }
        }
        if (this.#tactic === 'retreat') {
            const reached = Math.hypot(this.#goal.x - this.#position.x, this.#goal.z - this.#position.z) < this.species.radius * 1.5;
            if (this.#time < this.#directorUntil && !reached && !(closing > 100 && horizontal < 2500 && available.length))
                return;
            this.#tactic = 'reengage';
            this.#directorUntil = this.#time + d.reengageDuration;
            this.#directorReentry = true;
            this.#directorRoute = [];
        }
        else if (retreatScore > .9) {
            const away = Math.atan2(this.#position.x - t.position.x, this.#position.z - t.position.z);
            for (const offset of [0, .65, -.65, 1.2, -1.2]) {
                const span = d.retreatMin + (d.retreatMax - d.retreatMin) * Math.min(1, this.#pressure / (d.pressureThreshold * 2));
                const goal = this.#boundedGoal({ x: this.#position.x + Math.sin(away + offset) * span, y: this.#position.y, z: this.#position.z + Math.cos(away + offset) * span });
                const route = this.#routeTo(goal);
                if (route) {
                    this.#directorRoute = route;
                    this.#goal = route[0];
                    this.#tactic = 'retreat';
                    this.#directorUntil = this.#time + Math.max(d.retreatDuration, Math.min(14, Math.abs(wrap(Math.atan2(goal.x - this.#position.x, goal.z - this.#position.z) - this.#yaw)) / m.turnRate + Math.sqrt(2 * span / m.acceleration) + span / m.run * .5));
                    this.#directorRetreatAt = this.#time;
                    this.#pressure *= .35;
                    return;
                }
            }
        }
        if (this.#directorRoute.length && Math.hypot(this.#goal.x - this.#position.x, this.#goal.z - this.#position.z) < this.species.radius * 1.5) {
            this.#directorRoute.shift();
            if (this.#directorRoute[0])
                this.#goal = this.#directorRoute[0];
        }
        if (engaging) {
            this.#engageWithinRange(t, available, horizontal);
            return;
        }
        const predicted = this.#combatGoal(t);
        const close = available.filter(a => a.mechanism === 'sweep');
        const ranged = available.filter(a => a.mechanism === 'projectile' || a.mechanism === 'beam');
        const preferredFireRange = d.projectileFireRange ?? (d.maintainCombatDistance ? Math.max(8000, (d.combatDistance ?? 0) + 4000) : 8000);
        const choices = available.map(a => ({ a, score: (a.mechanism === 'sweep' ? 2.1 : a.mechanism === 'projectile' ? (horizontal > preferredFireRange && !this.#directorReentry ? .1 : 1.1) : a.mechanism === 'beam' ? 1.2 : a.mechanism === 'charge' ? .85 : a.mechanism === 'leap' ? .75 : pressured || closing > 100 && horizontal < 1500 ? 1.3 : -1) - (a.id === this.#lastAbility ? .35 + Math.min(.35, this.#misses * .15) : 0) + (this.#directorReentry && a.mechanism === 'projectile' ? .3 : 0) })).filter(v => v.score > .3).sort((a, b) => b.score - a.score || a.a.id.localeCompare(b.a.id));
        // Keep pursuing receding aircraft, but mobile weapons can fire during that pursuit.
        const candidate=choices[0]?.a;
        const shot = horizontal>4000&&closing < -50&&!candidate?.moving ? undefined : candidate;
        if (shot && this.#time >= this.#directorAttackAt && (close.length || ranged.length || horizontal < 2500 || shot.mechanism === 'leap')) {
            this.#tactic = 'attack';
            this.#goal = this.#boundedGoal(predicted);
            if (this.#start(shot, t)) {
                this.#directorReentry = false;
                this.#directorRoute = [];
                return;
            }
        }
        if (this.#time >= this.#directorUntil || Math.hypot(this.#goal.x - this.#position.x, this.#goal.z - this.#position.z) < this.species.radius * 1.5) {
            const reentry = this.#tactic === 'reengage', angle = Math.atan2(predicted.x - this.#position.x, predicted.z - this.#position.z);
            const flank = reentry ? Math.min(2500, horizontal * .35) * (this.#avoidSign) : 0;
            const standOff = Math.min(7000, Math.max(1500, Math.abs(t.position.y - this.#anchor('body').y) * 1.2));
            const goal = d.maintainCombatDistance ? predicted : this.#boundedGoal(!d.combatDistance && horizontal < standOff && !close.length ? { x: predicted.x - Math.sin(angle) * standOff + Math.cos(angle) * flank, y: this.#position.y, z: predicted.z - Math.cos(angle) * standOff - Math.sin(angle) * flank } : { x: predicted.x + Math.cos(angle) * flank, y: this.#position.y, z: predicted.z - Math.sin(angle) * flank });
            const route = this.#routeTo(goal);
            this.#directorRoute = route ?? [];
            this.#goal = route?.[0] ?? this.#boundedGoal(predicted);
            this.#tactic = reentry ? 'reengage' : horizontal < standOff && !close.length ? 'reposition' : horizontal > this.species.height * 2 ? 'intercept' : horizontal > this.species.radius * 2 ? 'hunt' : 'observe';
            this.#directorUntil = this.#time + d.commitment;
        }
        // A traversal jump is useful only when the committed ground leg is blocked.
        if (m.traversalLeap && this.#time >= this.#nextTraversal) {
            this.#nextTraversal = this.#time + 5;
            if (this.#routeTo(this.#goal))
                return;
            const leap = this.species.abilities.find(a => a.mechanism === 'leap' && this.#time >= (this.#cooldowns.get(a.id) ?? 0));
            const landing = leap && this.#traversalDestination(this.#goal, leap);
            if (leap && landing) {
                this.#leapGoal = landing;
                this.#leapPrepareUntil = this.#time + m.run / m.deceleration + 2;
            }
        }
    }
    #engageWithinRange(t: Target, available: readonly Ability[], horizontal: number): void {
        const profile = this.species.director!;
        const weapon = this.species.abilities.find(a => a.mechanism === 'projectile');
        if (!weapon) return;
        this.#goal = { ...this.#position };
        if (available.includes(weapon) && this.#time >= this.#directorAttackAt
            && (!t.scenery || horizontal <= 7500) && this.#start(weapon, t)) {
            this.#goal = { ...this.#position };
            this.#tactic = 'attack';
            return;
        }
        const spacing = t.scenery ? 3000 : profile.combatDistance!;
        const cooldown = (this.#cooldowns.get(weapon.id) ?? 0) - this.#time;
        const tooClose = !t.scenery && horizontal < spacing - 500;
        const canSeeShot = this.#eligible(weapon, t, true, true);
        // Take a short step between volleys, keeping the rest of the cycle for turning and aiming.
        const reposition = horizontal > spacing + 700 && (t.scenery
            ? horizontal > 7500 || cooldown > .65
            : canSeeShot ? cooldown > .60 : this.#time % 3.2 < 1.35);
        this.#tactic = tooClose || reposition ? 'reposition' : 'observe';
        if (tooClose || reposition) {
            const goal = this.#combatGoal(t, spacing);
            // Small moves once engaged, with a full approach only while outside city firing range.
            const dx = goal.x - this.#position.x, dz = goal.z - this.#position.z;
            const span = Math.min(1, (t.scenery && horizontal > 7500 ? 3200 : 1150) / Math.max(1, Math.hypot(dx, dz)));
            this.#goal = this.#boundedGoal({ x: this.#position.x + dx * span, y: this.#position.y, z: this.#position.z + dz * span });
        }
    }
    #combatGoal(t: Target, spacing = this.species.director?.combatDistance ?? 0): Vec {
        const dx=t.position.x-this.#position.x,dz=t.position.z-this.#position.z;
        const range=Math.hypot(dx,dz);
        const lead=spacing?Math.min(1.5,400/Math.max(1,Math.hypot(t.velocity.x,t.velocity.z))):1.5;
        return this.#boundedGoal({x:t.position.x+t.velocity.x*lead-(range>1?dx/range:Math.sin(this.#yaw))*spacing,
            y:this.#position.y,z:t.position.z+t.velocity.z*lead-(range>1?dz/range:Math.cos(this.#yaw))*spacing});
    }
    #boundedGoal(goal: Vec): Vec {
        const b=this.#env.bounds,r=this.species.radius+100;
        let x=clamp(goal.x,b.minX+r,b.maxX-r),z=clamp(goal.z,b.minZ+r,b.maxZ-r);
        const area=this.#env.roamBoundary;
        if(area){
            // Choose an interior destination with room to brake and turn, rather than clipping motion at a wall.
            const margin=Math.max(2000,r+this.species.movement.run**2/(2*this.species.movement.deceleration));
            const limit=Math.max(r,area.radius-margin),span=Math.hypot(x-area.x,z-area.z);
            if(span>limit){x=area.x+(x-area.x)*limit/span;z=area.z+(z-area.z)*limit/span;}
        }
        return {x,y:this.#position.y,z};
    }
    #routeTo(goal: Vec): Vec[] | null {
        const clear = (a: Vec, b: Vec) => { const count = Math.min(24, Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / Math.max(200, this.species.radius)))); let from = a; for (let i = 1; i <= count; i++) {
            const to = { x: a.x + (b.x - a.x) * i / count, y: a.y, z: a.z + (b.z - a.z) * i / count };
            if (!this.#valid(from, to))
                return false;
            from = to;
        } return true; };
        if (clear(this.#position, goal))
            return [goal];
        const heading = Math.atan2(goal.x - this.#position.x, goal.z - this.#position.z), span = Math.min(2200, Math.hypot(goal.x - this.#position.x, goal.z - this.#position.z) * .6);
        for (const side of [.9, -.9, 1.5, -1.5]) {
            const via = this.#boundedGoal({ x: this.#position.x + Math.sin(heading + side) * span, y: this.#position.y, z: this.#position.z + Math.cos(heading + side) * span });
            if (clear(this.#position, via) && clear(via, goal))
                return [via, goal];
        }
        return null;
    }
    #start(a: Ability, t: Target, landing?: Vec) {
        const director = this.species.director;
        if (director && !landing) {
            const speed = a.projectileSpeed ?? 1600;
            const aim = intercept(this.#anchor(a.requires[0]), t.position, t.velocity, speed, a.maxRange / speed) ?? t.position;
            const heading = Math.atan2(aim.x - this.#position.x, aim.z - this.#position.z);
            this.#navYaw = heading;
            const withinEngagement = t.scenery || director.engagementRange !== undefined &&
                Math.hypot(t.position.x - this.#position.x, t.position.z - this.#position.z) <= director.engagementRange;
            if (!withinEngagement) {
                this.#goal = director.maintainCombatDistance && a.moving ? this.#combatGoal(t) :
                    this.#boundedGoal(a.moving ? { x: aim.x + Math.sin(heading) * 1800, y: this.#position.y, z: aim.z + Math.cos(heading) * 1800 } : aim);
            }
            if (Math.abs(wrap(heading - this.#yaw)) > director.facing ||
                (!a.moving && Math.hypot(this.#velocity.x, this.#velocity.z) > 20)) return false;
        }
        if (this.#active || (!landing && !this.#eligible(a, t)))
            return false;
        if(this.species.movement.idleBetweenActions&&!this.#idleCompleted&&(Math.hypot(this.#velocity.x,this.#velocity.z)>.5||this.#time-this.#lastTravelAt<this.species.movement.idleBetweenActions)){this.#stopForAction=true;return false;}
        const debris = a.debris ? this.#env.takeDebris?.(this.id, this.#anchor(a.requires[0])) : undefined;
        if (a.debris && (!debris || distance(debris.position, this.#anchor(a.requires[0])) > this.species.radius + a.radius))
            return false;
        if (a.mechanism === 'leap') {
            landing ??= this.#leapDestination(t.position, a) ?? undefined;
            if (!landing)
                return false;
        }
        const depth = this.#time <= this.#comboUntil ? this.#comboDepth + 1 : 1;
        if (depth > difficulties[this.species.level].combo)
            return false;
        this.#idleCompleted=false;
        this.#active = { definition: a, start: this.#time, serial: ++this.#serial, targetId: t.id, scenery: t.scenery, aim: { ...(landing ?? t.position) }, direction: unit(this.#anchor(a.requires[0]), t.position), released: 0, hit: new Set(), lastStage: 'SELECT', combo: depth, previousLimbs: new Map(), landed: false, debris: debris ?? undefined };
        this.#cooldowns.set(a.id, this.#time + a.warning + a.windup + a.active + a.recovery + a.cooldown+(this.species.hunting?.restVariation??0)*(this.#serial*7%11)/10);
        this.#emit('animation', a.event, this.#position, { ability: a.id, stage: 'SELECT', progress: 0 });
        this.#lastAbility = a.id;
        return true;
    }
    #move(dt: number, facing?: Target) {
        if(this.species.anchored){
            const p=this.species.anchored,elapsed=this.#time-this.#anchorJumpStarted;
            const jumping=elapsed<p.jumpSeconds+p.landSeconds,roaring=this.#time<this.#roarStarted+p.roarSeconds;
            const ground=this.#env.ground(this.#position.x,this.#position.z);
            const flight=p.jumpSeconds-p.jumpBend,air=clamp(elapsed-p.jumpBend,0,flight);
            const lift=jumping&&elapsed<p.jumpSeconds?4*p.jumpHeight*air*(flight-air)/(flight*flight):0;
            const previous=this.#position.y;
            this.#position.y=ground+lift;this.#velocity={x:0,y:(this.#position.y-previous)/dt,z:0};
            this.#airborne=lift>0;
            if(elapsed>=p.jumpSeconds&&elapsed-dt<p.jumpSeconds)this.#emit('animation','land',this.#position,{ability:'vertical-jump'});
            const stage=this.#active?titanTimeline(this.#active.definition,this.#time-this.#active.start).stage:'';
            const preparing=this.#active?.definition.mechanism==='projectile'&&stage==='WARNING';
            const target=this.#anchorTarget;
            const error=target?wrap(Math.atan2(target.position.x-this.#position.x,target.position.z-this.#position.z)-this.#yaw):0;
            const close=target&&this.species.abilities.some(a=>a.mechanism==='sweep'&&this.#eligible(a,target,true));
            const desired=!close&&!jumping&&!roaring&&(!this.#active||preparing)?clamp(error,-this.species.movement.turnRate,this.species.movement.turnRate):0;
            const prior=this.#yawVelocity;
            this.#yawVelocity=move(prior,desired,this.species.movement.turnAcceleration*dt);
            // Lock the facing during actual contact/release and recovery.
            if(this.#active&&!preparing)this.#yawVelocity=0;
            this.#yaw+=this.#yawVelocity*dt;
            return;
        }
        if(this.species.stationary){this.#velocity.x=0;this.#velocity.y=0;this.#velocity.z=0;return;}
        const m = this.species.movement, a = this.#active, stage = a ? titanTimeline(a.definition, this.#time - a.start).stage : '';
        let goal = this.#goal, speed = this.#leapGoal || this.#tactic === 'recover' ? 0 : this.#tactic === 'hunt' ? m.walk : m.run;
        if(this.species.hunting?.runSeconds){
            // Brake early enough to blend fully back to Walk before the configured burst deadline.
            const remaining=Math.max(0,this.#pursuitRunUntil-this.#time-.2);
            speed=Math.min(m.run,m.walk+m.deceleration*remaining);
        }
        if(this.species.director&&a?.definition.moving)speed=Math.hypot(this.#goal.x-this.#position.x,this.#goal.z-this.#position.z)>4000?m.run:m.walk;
        if (a && !a.definition.moving && stage !== 'COOLDOWN')
            speed = 0;
        if (a?.definition.mechanism === 'charge' && stage === 'ACTIVE') {
            speed = m.chargeSpeed;
            const horizontal=Math.hypot(a.direction.x,a.direction.z)||1,span=this.species.director?Math.max(1000,m.chargeSpeed*m.chargeSpeed/m.deceleration+this.species.radius*2):1000;
            goal = { x: this.#position.x + a.direction.x / (this.species.director?horizontal:1) * span, y: this.#position.y, z: this.#position.z + a.direction.z / (this.species.director?horizontal:1) * span };
        }
        const escaping = this.#time < this.#escapeUntil;
        let reverse = false;
        let sidestep = !this.#leapGoal && m.sidestep && this.#tactic === 'defend' && !this.#airborne && (!a || a.definition.moving) && stage !== 'ACTIVE';
        if(this.#stopForAction||this.#idleCompleted){speed=0;sidestep=false;}
        if(this.species.director&&(this.#tactic==='observe'||this.#tactic==='attack'&&(!a||!a.definition.moving)&&!(a?.definition.mechanism==='charge'&&stage==='ACTIVE')))speed=0;
        const d = distance(this.#position, goal);
        speed = Math.min(speed, Math.sqrt(2 * m.deceleration * Math.max(0, d - this.species.radius)));
        let wantedYaw = this.#navYaw;
        if (this.#time >= this.#nextNavigation) {
            this.#nextNavigation = this.#time + .2;
            wantedYaw = Math.atan2(goal.x - this.#position.x, goal.z - this.#position.z);
            // Bounded local fan: at most eight indexed segment queries, no world search.
            let chosen = false;
            for (const angle of [0, .45 * this.#avoidSign, -.45 * this.#avoidSign, .9 * this.#avoidSign, -.9 * this.#avoidSign, 1.4 * this.#avoidSign, -1.4 * this.#avoidSign, Math.PI * this.#avoidSign]) {
                const yaw = wantedYaw + angle, look = Math.max(this.#env.navigationProbe ?? this.species.radius * 2, this.#speed ** 2 / (2 * m.deceleration) + (this.#env.navigationProbe ?? this.species.radius) / 2), end = { x: this.#position.x + Math.sin(yaw) * look, y: this.#position.y, z: this.#position.z + Math.cos(yaw) * look };
                if (this.#valid(this.#position, end)) {
                    wantedYaw = yaw;
                    chosen = true;
                    break;
                }
            }
            if (!chosen) {
                speed = 0;
                this.#blocked += dt;
                if (this.#blocked > 1) {
                    wantedYaw = this.#yaw + this.#avoidSign * Math.PI / 2;
                    this.#tactic = 'reposition';
                }
            }
            else
                this.#blocked = 0;
            this.#navYaw = wantedYaw;
        }
        if (this.#blocked > 0)
            speed = 0;
        if (this.#airborne && this.species.director && a?.definition.mechanism==='leap') wantedYaw=Math.hypot(a.aim.x-this.#position.x,a.aim.z-this.#position.z)>1?Math.atan2(a.aim.x-this.#position.x,a.aim.z-this.#position.z):this.#yaw;
        if (sidestep)
            wantedYaw = this.#yaw;
        if(this.species.hunting&&this.#huntFocus&&!this.#active&&Math.hypot(this.#velocity.x,this.#velocity.z)<.5&&(!this.species.hunting.flankDistance||d<=this.species.radius+1))wantedYaw=Math.atan2(this.#huntFocus.x-this.#position.x,this.#huntFocus.z-this.#position.z);
        if(this.species.hunting&&this.#active)wantedYaw=this.#yaw;
        const director = this.species.director;
        const facingRange = director?.engagementRange ?? (director?.maintainCombatDistance ? director.combatDistance : undefined);
        const trackingTarget = facing && (facing.scenery || a?.scenery || facingRange !== undefined &&
            Math.hypot(facing.position.x - this.#position.x, facing.position.z - this.#position.z) <= facingRange);
        if (trackingTarget) {
            const aim = a?.scenery ? a.aim : facing.position;
            const bearing = Math.atan2(aim.x - this.#position.x, aim.z - this.#position.z);
            const travelBearing = Math.atan2(goal.x - this.#position.x, goal.z - this.#position.z);
            reverse = speed > 0 && Math.abs(wrap(travelBearing - bearing)) > Math.PI / 2;
            wantedYaw = bearing;
        }
        const error = wrap(wantedYaw - this.#yaw), rate = (this.#stopForAction||this.#idleCompleted||this.#leapGoal || a?.definition.mechanism === 'leap' && (stage === 'WARNING' || stage === 'WINDUP')) ? 0 : Math.sign(error) * Math.min(m.turnRate, Math.sqrt(2 * m.turnAcceleration * Math.abs(error)));
        this.#yawVelocity = move(this.#yawVelocity, rate, m.turnAcceleration * dt);
        const step = this.#yawVelocity * dt, previousYaw = this.#yaw;
        this.#yaw = wrap(this.#yaw + (Math.sign(step) === Math.sign(error) && Math.abs(step) > Math.abs(error) ? error : step));
        if (this.#airborne && !this.species.director) {
            this.#yaw = previousYaw;
            this.#yawVelocity = 0;
        }
        if (this.#env.poseClear && !this.#env.poseClear(this.#position, this.#position, this.#yaw, Math.max(0, this.#position.y - this.#env.ground(this.#position.x, this.#position.z)))) {
            this.#yaw = previousYaw;
            this.#yawVelocity = move(this.#yawVelocity, 0, m.turnAcceleration * dt);
            if(this.species.director&&!escaping){for(const sign of[1,-1]){const to={x:this.#position.x+Math.sin(this.#yaw)*Math.min(80,this.species.radius*.15)*sign,y:this.#position.y,z:this.#position.z+Math.cos(this.#yaw)*Math.min(80,this.species.radius*.15)*sign};if(this.#valid(this.#position,to)){this.#escapeDirection={x:Math.sin(this.#yaw)*sign,y:0,z:Math.cos(this.#yaw)*sign};this.#escapeUntil=this.#time+.5;break;}}}
            if (m.sidestep) {
                let escaped = false;
                for (const sign of [this.#avoidSign, -this.#avoidSign]) {
                    const to = { x: this.#position.x + Math.cos(this.#yaw) * sign * 80, y: this.#position.y, z: this.#position.z - Math.sin(this.#yaw) * sign * 80 };
                    if (this.#valid(this.#position, to)) {
                        sidestep = true;
                        escaped = true;
                        this.#avoidSign = sign;
                        break;
                    }
                }
                if (!escaped) {
                    const back = { x: this.#position.x - Math.sin(this.#yaw) * 100, y: this.#position.y, z: this.#position.z - Math.cos(this.#yaw) * 100 };
                    if (this.#valid(this.#position, back)) {
                        reverse = true;
                        sidestep = false;
                    }
                }
            }
        }
        if (escaping) {
            this.#yaw = previousYaw;
            this.#yawVelocity = move(this.#yawVelocity, 0, m.turnAcceleration * dt);
            sidestep = false;
            reverse = false;
        }
        if (sidestep)
            speed = 0;
        this.#lateralSpeed = move(this.#lateralSpeed, this.#leapGoal ? 0 : escaping ? (this.#escapeDirection.x * Math.cos(this.#yaw) - this.#escapeDirection.z * Math.sin(this.#yaw)) * m.walk * .6 : sidestep ? m.walk * this.#avoidSign : 0, m.acceleration * dt);
        if(this.species.hunting&&Math.abs(error)>.25)speed=0;
        speed *= Math.max(0, Math.cos(error));
        if (reverse)
            speed = director?.engagementRange || trackingTarget ? -Math.min(speed, m.walk * .5) : -m.walk * .5;
        if (escaping)
            speed = (this.#escapeDirection.x * Math.sin(this.#yaw) + this.#escapeDirection.z * Math.cos(this.#yaw)) * m.walk * .6;
        if (this.#leapGoal)
            speed = 0;
        const roarBrake = this.#time - this.#roarStarted < .5 ? this.species.director?.roarBrakeScale : undefined;
        const speedChange = roarBrake ? m.deceleration * roarBrake : speed > this.#speed ? m.acceleration : m.deceleration;
        this.#speed = move(this.#speed, speed, speedChange * dt);
        const before = { ...this.#position }, next = { x: before.x + (this.#airborne ? this.#jumpVelocity.x : Math.sin(this.#yaw) * this.#speed + Math.cos(this.#yaw) * this.#lateralSpeed) * dt, y: before.y, z: before.z + (this.#airborne ? this.#jumpVelocity.z : Math.cos(this.#yaw) * this.#speed - Math.sin(this.#yaw) * this.#lateralSpeed) * dt };
        if(this.species.director && this.#airborne && a?.definition.mechanism==='leap') {
            const remaining=Math.hypot(a.aim.x-before.x,a.aim.z-before.z),stride=Math.hypot(next.x-before.x,next.z-before.z);
            if(stride>=remaining){next.x=a.aim.x;next.z=a.aim.z;}
        }
        if (this.#valid(before, next, this.#airborne ? Math.max(0, before.y + (this.#vertical - m.gravity * dt) * dt - this.#env.ground(next.x, next.z)) : undefined)) {
            this.#position.x = next.x;
            this.#position.z = next.z;
        }
        else {
            this.#speed = move(this.#speed, 0, m.deceleration * dt);
            this.#lateralSpeed = move(this.#lateralSpeed, 0, m.deceleration * dt);
            this.#blocked += dt;
        }
        const ground = this.#env.ground(this.#position.x, this.#position.z);
        if (this.#airborne) {
            this.#position.y += this.#vertical * dt - .5 * m.gravity * dt * dt;
            this.#vertical -= m.gravity * dt;
            if (this.#position.y <= ground) {
                this.#position.y = ground;
                this.#vertical = 0;
                this.#airborne = false;
                this.#feet = {};
                this.#footSwings.clear();
                this.#jumpVelocity = { x: 0, y: 0, z: 0 };
                if (a){a.landed = true;a.landedAt=this.#time;}
                this.#emit('environment', 'landing', this.#position);
            }
        }
        else
            this.#position.y = ground;
        this.#velocity = { x: (this.#position.x - before.x) / dt, y: (this.#position.y - before.y) / dt, z: (this.#position.z - before.z) / dt };
        if(Math.hypot(this.#velocity.x,this.#velocity.z)>.5)this.#lastTravelAt=this.#time;
        if(this.#stopForAction&&!this.#airborne&&Math.hypot(this.#velocity.x,this.#velocity.z)<.5&&Math.abs(this.#yawVelocity)<.015){
            if(!this.#idleUntil)this.#idleUntil=this.#time+(m.idleBetweenActions??0);
            if(this.#time>=this.#idleUntil){this.#stopForAction=false;this.#idleCompleted=true;this.#idleUntil=0;}
        }
        const oldGait = this.#gait;
        const forward = this.#velocity.x * Math.sin(this.#yaw) + this.#velocity.z * Math.cos(this.#yaw), lateral = this.#velocity.x * Math.cos(this.#yaw) - this.#velocity.z * Math.sin(this.#yaw);
        this.#gaitRate = this.#airborne ? 0 : Math.max(Math.abs(forward) / (forward < 0 ? m.reverseStride ?? m.stride : Math.abs(forward)>m.walk*1.1?m.runStride??m.stride:m.stride) + Math.abs(lateral) / (m.lateralStride ?? m.stride), Math.abs(wrap(this.#yaw - previousYaw)) / dt * (m.turnStrideRadius ?? this.species.radius) / m.stride);
        this.#gait = (this.#gait + this.#gaitRate * dt) % 1;
        if (!this.#airborne && Math.floor(oldGait * 2) !== Math.floor(this.#gait * 2))
            this.#emit('environment', 'footstep', this.#position);
        this.#stagger = Math.max(0, this.#stagger - dt * 50);
        if (!escaping && !this.#airborne && (!a || a.definition.moving) && d > this.species.radius && Math.hypot(this.#velocity.x, this.#velocity.z) < 1)
            this.#stalled += dt;
        else
            this.#stalled = 0;
        if(this.#stalled>2&&this.species.director&&!m.sidestep){
            this.#stalled=0;
            for(const sign of [-1,1]){const to={x:this.#position.x+Math.sin(this.#yaw)*60*sign,y:this.#position.y,z:this.#position.z+Math.cos(this.#yaw)*60*sign};if(this.#valid(this.#position,to)){this.#escapeDirection={x:Math.sin(this.#yaw)*sign,y:0,z:Math.cos(this.#yaw)*sign};this.#escapeUntil=this.#time+.5;this.#directorRoute=[];this.#directorUntil=0;break;}}
        }
        if (this.#stalled > 2 && m.sidestep) {
            this.#stalled = 0;
            for (const offset of [Math.PI, Math.PI / 2, -Math.PI / 2, Math.PI * .75, -Math.PI * .75]) {
                const angle = this.#yaw + offset, to = { x: this.#position.x + Math.sin(angle) * 120, y: this.#position.y, z: this.#position.z + Math.cos(angle) * 120 };
                if (this.#valid(this.#position, to)) {
                    this.#escapeDirection = { x: Math.sin(angle), y: 0, z: Math.cos(angle) };
                    this.#escapeUntil = this.#time + 4;
                    break;
                }
            }
        }
    }
    #updatePose(dt = 0) {
        this.#updatingPose=true;
        const s = this.species, a = this.#active, timeline = a ? titanTimeline(a.definition, this.#time - a.start) : null;
        for (const [name, j] of Object.entries(s.joints)) {
            if (j.foot || name.startsWith('foot')) {
                const phase = (this.#gait + (j.gaitPhase ?? (name.endsWith('right') ? .5 : 0))) % 1;
                if (!this.#feet[name] || this.#airborne || Math.hypot(this.#velocity.x, this.#velocity.z) < .1 && Math.abs(this.#yawVelocity) < .015) {
                    this.#feet[name] = this.#anchor(name);
                    if (this.#airborne && a) {
                        const p = titanTimeline(a.definition, this.#time - a.start).progress;
                        this.#feet[name].y += Math.sin(p * Math.PI) * this.species.height * .1;
                    }
                    this.#footSwings.delete(name);
                }
                else if (phase > .6) {
                    let swing = this.#footSwings.get(name);
                    if (!swing) {
                        const lead = Math.min(1.5, .4 / Math.max(.01, this.#gaitRate));
                        const next = titanAnchor({ x: this.#position.x + this.#velocity.x * lead, y: this.#position.y, z: this.#position.z + this.#velocity.z * lead }, this.#yaw + this.#yawVelocity * lead, j.position);
                        next.y = this.#env.ground(next.x, next.z) + j.position.y;
                        swing = { from: { ...this.#feet[name] }, to: next };
                        this.#footSwings.set(name, swing);
                    }
                    const u = (phase - .6) / .4, w = u * u * (3 - 2 * u);
                    this.#feet[name] = { x: swing.from.x + (swing.to.x - swing.from.x) * w, y: swing.from.y + (swing.to.y - swing.from.y) * w + Math.sin(u * Math.PI) * s.movement.stepHeight, z: swing.from.z + (swing.to.z - swing.from.z) * w };
                }
                else
                    this.#footSwings.delete(name);
            }
            const previous = this.#limbs[name];
            this.#previousPose[name] = previous;
            this.#limbs[name] = a && timeline && a.definition.mechanism === 'sweep' && a.definition.requires.includes(name) ? titanAttackPose({ ...this.#position, y: this.#position.y - this.#crouch() }, this.#yaw, j.position, a.definition, timeline.stage, timeline.progress, j.mirror ?? name === 'hand-right') : this.#feet[name] ?? this.#anchor(name);
        }
        if (a && timeline && a.definition.limbTargets) {
            const stage = timeline.stage, progress = timeline.progress, w = progress * progress * (3 - 2 * progress);
            for (const [name, targets] of Object.entries(a.definition.limbTargets)) {
                const rest = this.species.joints[name].position;
                const from = stage === 'WARNING' ? rest : stage === 'WINDUP' ? targets.warning : stage === 'ACTIVE' ? targets.windup : targets.active;
                const to = stage === 'WARNING' ? targets.warning : stage === 'WINDUP' ? targets.windup : stage === 'ACTIVE' ? targets.active : rest;
                const local = { x: from.x + (to.x - from.x) * w, y: from.y + (to.y - from.y) * w, z: from.z + (to.z - from.z) * w };
                this.#limbs[name] = titanAnchor({ ...this.#position, y: this.#position.y - this.#crouch() }, this.#yaw, local);
                if (this.species.joints[name].foot)
                    this.#feet[name] = this.#limbs[name];
            }
        }
        // One authoritative arm pose: counter-swing follows actual gait, not a
        // second client animation layered over the collision skeleton.
        if (!a && s.movement.independentAim) {
            const weight = Math.min(1, Math.hypot(this.#velocity.x, this.#velocity.z) / s.movement.walk), swing = Math.sin(this.#gait * Math.PI * 2) * s.height * .035 * weight;
            for (const side of ['left', 'right']) {
                const name = `hand-${side}`, rest = s.joints[name];
                if (rest)
                    this.#limbs[name] = titanAnchor(this.#position, this.#yaw, { ...rest.position, z: rest.position.z + (side === 'left' ? swing : -swing) });
            }
        }
        const roarDuration=this.species.stationary?.roarDuration??this.species.director?.roarDuration;
        this.#authoredAnimation=this.#env.articulate?.(this.#limbs,this.#feet,{...this.#position,y:this.#position.y-this.#crouch()},this.#yaw,this.#volumeAxes,{running:this.species.hunting?.runSeconds!==undefined&&Math.hypot(this.#velocity.x,this.#velocity.z)>this.species.movement.walk+.5,anchoredMotion:this.species.hunting&&this.#time<this.#roarStarted+this.species.hunting.roarSeconds?{kind:"roar",elapsed:this.#time-this.#roarStarted}:this.species.anchored?(this.#time<this.#anchorJumpStarted+this.species.anchored.jumpSeconds+this.species.anchored.landSeconds?{kind:"jump",elapsed:this.#time-this.#anchorJumpStarted}:this.#time<this.#roarStarted+this.species.anchored.roarSeconds?{kind:"roar",elapsed:this.#time-this.#roarStarted}:undefined):undefined,stationaryPunchElapsed:this.species.stationary?.idlePunchDuration&&this.#time<this.#stationaryPunchStarted+this.species.stationary.idlePunchDuration?this.#time-this.#stationaryPunchStarted:undefined,roarElapsed:roarDuration!==undefined&&this.#time<this.#roarStarted+roarDuration?this.#time-this.#roarStarted:undefined,resting:this.#stopForAction||this.#idleCompleted,time:this.#time,health:this.#health,headYaw:this.#headYaw,headPitch:this.#headPitch,gait:this.#gait,velocity:this.#velocity,yawVelocity:this.#yawVelocity,airborne:this.#airborne,ability:a&&timeline?{id:a.definition.id,stage:timeline.stage,progress:timeline.progress,elapsed:this.#time-a.start,active:a.definition.active,warning:a.definition.warning,windup:a.definition.windup,recovery:a.definition.recovery}:null})??undefined;
        this.#updatingPose=false;
        if (dt > 0)
            for (const [name, p] of Object.entries(this.#limbs)) {
                const before = this.#previousPose[name];
                this.#limbVelocities[name] = before ? { x: (p.x - before.x) / dt, y: (p.y - before.y) / dt, z: (p.z - before.z) / dt } : { x: 0, y: 0, z: 0 };
            }
    }
    #hit(a: Active, t: Target, position: Vec) {
        if (a.hit.has(t.id))
            return;
        a.hit.add(t.id);
        this.#emit('damage', a.definition.mechanism, position, { ability: a.definition.id, targetId: t.id, amount: a.definition.damage });
    }
    #shotVelocity(t: Target): Vec {
        // M20 releases against the latest authoritative velocity, not a stale turn average.
        if(this.species.id==='striking-warlord')return {...t.velocity};
        const recent = this.#memory.slice(-5), q = difficulties[this.species.level].prediction;
        if(this.species.hunting)return {x:t.velocity.x*q,y:t.velocity.y*q,z:t.velocity.z*q};
        if (!recent.length)
            return { ...t.velocity };
        const average = recent.reduce((v, s) => ({ x: v.x + s.velocity.x / recent.length, y: v.y + s.velocity.y / recent.length, z: v.z + s.velocity.z / recent.length }), { x: 0, y: 0, z: 0 });
        return { x: t.velocity.x * q + average.x * (1 - q), y: t.velocity.y * q + average.y * (1 - q), z: t.velocity.z * q + average.z * (1 - q) };
    }
    #combat(dt: number, targets: readonly Target[], visible: Target | undefined) {
        const a = this.#active;
        if (!a)
            return;
        const def = a.definition, elapsed = this.#time - a.start, t = titanTimeline(def, elapsed);
        if (t.stage !== a.lastStage) {
            a.lastStage = t.stage;
            if (def.mechanism === 'beam' && t.stage === 'WINDUP')
                a.direction = { x: Math.sin(this.#yaw + this.#headYaw) * Math.cos(this.#headPitch), y: Math.sin(this.#headPitch), z: Math.cos(this.#yaw + this.#headYaw) * Math.cos(this.#headPitch) };
            this.#emit('animation', def.event, this.#position, { ability: def.id, stage: t.stage, progress: t.progress });
        }
        if (t.stage === 'COOLDOWN' || t.stage === 'DONE'||this.species.director&&a.landedAt!==undefined&&this.#time-a.landedAt>=def.recovery) {
            this.#comboDepth = a.combo;
            this.#comboUntil = this.#time + .8;
            if(!a.scenery&&(!this.species.director||def.mechanism!=='projectile'||!this.#directorShots.has(a.serial)))this.#misses = a.hit.size ? 0 : Math.min(8, this.#misses + 1);
            this.#active = null;
            if(this.species.hunting){const p=this.species.hunting;this.#huntRestUntil=this.#time+(p.restSeconds??1)+(p.restVariation??0)*(this.#serial*7%11)/10;}
            if(this.species.anchored)this.#anchorRestUntil=this.#time+1;
            if(this.species.director){this.#directorAttackAt=this.#time+this.species.director.attackSpacing;this.#directorUntil=0;}
            if(this.species.movement.idleBetweenActions){this.#stopForAction=true;this.#idleUntil=0;}
            return;
        }
        if(this.species.director&&def.mechanism==='sweep'&&visible&&['WARNING','WINDUP'].includes(t.stage)&&!this.#eligible(def,visible,true)){this.#cooldowns.set(def.id,this.#time+def.recovery);this.#active=null;this.#directorAttackAt=this.#time+.3;return;}
        if (t.stage === 'WINDUP' && def.mechanism === 'beam') {
            this.#headYaw = clamp(wrap(Math.atan2(a.direction.x, a.direction.z) - this.#yaw), -.8, .8);
            this.#headPitch = clamp(Math.atan2(a.direction.y, Math.hypot(a.direction.x, a.direction.z)), -.6, .6);
            this.#updatePose(0);
        }
        if (t.stage !== 'ACTIVE'){
            if((this.species.stationary||this.species.anchored||this.species.hunting)&&def.mechanism==='sweep')for(const name of def.requires)a.previousLimbs.set(name,{...this.#limbs[name]});
            return;
        }
        let origin = this.#anchor(def.requires[0]);
        if (def.mechanism === 'beam' && !a.released) {
            a.released = 1;
        }
        if (visible?.id === a.targetId && def.mechanism === 'beam' && this.#withinCone(origin, visible.position, def.cone)) {
            const desired = unit(origin, visible.position), rate = (def.tracking ?? 0) * dt;
            // Direction constrained by real angular speed, not component-wise snapping.
            const dot = clamp(a.direction.x * desired.x + a.direction.y * desired.y + a.direction.z * desired.z, -1, 1), angle = Math.acos(dot), blend = angle > 1e-8 ? Math.min(1, rate / angle) : 1;
            a.direction = unit({ x: 0, y: 0, z: 0 }, { x: a.direction.x + (desired.x - a.direction.x) * blend, y: a.direction.y + (desired.y - a.direction.y) * blend, z: a.direction.z + (desired.z - a.direction.z) * blend });
        }
        if (def.mechanism === 'beam') {
            this.#headYaw = clamp(wrap(Math.atan2(a.direction.x, a.direction.z) - this.#yaw), -.8, .8);
            this.#headPitch = clamp(Math.atan2(a.direction.y, Math.hypot(a.direction.x, a.direction.z)), -.6, .6);
            a.direction = { x: Math.sin(this.#yaw + this.#headYaw) * Math.cos(this.#headPitch), y: Math.sin(this.#headPitch), z: Math.cos(this.#yaw + this.#headYaw) * Math.cos(this.#headPitch) };
            this.#updatePose(0);
            origin = this.#anchor(def.requires[0]);
        }
        const validTargets = targets.slice(0, 16).filter(v => v.authorized && v.alive && v.encounterId === this.id);
        if (def.mechanism === 'projectile') {
            if (this.species.director?.projectileFireRange !== undefined && !a.scenery &&
                (!visible || visible.id !== a.targetId || !this.#withinProjectileFireRange(visible))) return;
            const count = def.count ?? 1, burst = def.burstSize ?? 1, waves = Math.ceil(count / burst), due = def.simultaneous ? count : Math.min(count, burst * (1 + Math.floor(t.progress * waves)));
            const range = this.species.director?.engagementRange;
            if ((range || a.scenery) && def.simultaneous && a.released === 0 && this.#shots.filter(v => v.live).length + count > 32) return;
            while (a.released < due) {
                const index = a.released, debris = a.debris;
                if (def.debris && !debris)
                    break;
                const from = origin, speed = def.projectileSpeed!, point = !a.scenery && visible?.id === a.targetId ? intercept(from, visible.position, this.#shotVelocity(visible), speed, def.maxRange / speed) : a.aim;
                if(point&&!a.scenery&&def.groundClearanceAim&&visible?.id===a.targetId){
                    const floor=this.#env.ground(point.x,point.z);
                    // The sphere's lower edge must clear the runway. The raised aim still intersects the aircraft sphere.
                    if(point.y-floor<def.radius+visible.radius)point.y=Math.max(point.y,floor+def.radius+visible.radius*.25);
                }
                if (point && !(def.horizontalCone?Math.abs(wrap(Math.atan2(point.x-this.#position.x,point.z-this.#position.z)-this.#yaw))<=def.cone:this.#withinCone(from, point, def.cone)))
                    break;
                if (!point || this.#shots.filter(v => v.live).length >= 32)
                    break;
                // Staggered attacks cannot compress overdue rounds into a burst;
                // explicitly simultaneous volleys release together instead.
                if(!def.simultaneous&&index%burst===0&&this.species.director&&a.lastReleaseAt!==undefined&&this.#time-a.lastReleaseAt+1e-9<def.active/waves)break;
                a.released++;if(index%burst===0)a.lastReleaseAt=this.#time;
                const dir=titanProjectileDirection(unit(from,point),def.burstSize?index%burst:index,def.burstSize?burst:count,a.scenery ? .055 : def.spread,def.spreadPattern);
                const shot: Shot = { id: `${this.id}:shot:${a.serial}:${index}`, position: { ...from }, velocity: { x: dir.x * speed, y: dir.y * speed, z: dir.z * speed }, radius: debris?.radius ?? def.radius, damage: def.damage, life: (a.scenery ? distance(from, point) : range ? Math.min(def.maxRange,range*1.35) : def.maxRange) / speed, ability: def.id, attack: a.serial, scenery: a.scenery, live: true };
                if(this.species.director&&!a.scenery&&!this.#directorShots.has(a.serial))this.#directorShots.set(a.serial,false);
                const slot = this.#shots.findIndex(v => !v.live);
                if (slot < 0)
                    this.#shots.push(shot);
                else
                    this.#shots[slot] = shot;
                this.#emit('animation', 'release', from, { ability: def.id, stage: 'ACTIVE', progress: t.progress });
            }
        }
        else if (def.mechanism === 'leap' && !a.released) {
            // Windup deceleration may have moved the body. Validate the actual
            // launch pose again instead of jumping along a stale safe corridor.
            const landing = this.#leapDestination(a.aim, def);
            if (!landing) {
                this.#active = null;
                return;
            }
            a.aim = landing;
            a.released++;
            this.#vertical = this.species.movement.jumpSpeed;
            const flight = (this.#vertical + Math.sqrt(this.#vertical ** 2 - 2 * this.species.movement.gravity * (this.#env.ground(a.aim.x,a.aim.z) - this.#position.y))) / this.species.movement.gravity, travel = Math.min(def.maxRange, Math.hypot(a.aim.x - this.#position.x, a.aim.z - this.#position.z), this.species.movement.run * flight), dir = unit(this.#position, { ...a.aim, y: this.#position.y });
            this.#jumpVelocity = { x: dir.x * travel / flight, y: 0, z: dir.z * travel / flight };
            this.#airborne = true;
            this.#emit('animation', 'jump', this.#position, { ability: def.id });
        }
        for (const target of validTargets) {
            if (def.mechanism === 'beam') {
                const end = { x: origin.x + a.direction.x * def.maxRange, y: origin.y + a.direction.y * def.maxRange, z: origin.z + a.direction.z * def.maxRange }, hit = projectileImpactFraction(origin, end, target.position, target.velocity, dt, def.radius + target.radius), block = this.#env.obstruction(origin, end, def.radius);
                if (hit !== null && (block === null || hit < block))
                    this.#hit(a, target, target.position);
            }
            else if (def.mechanism === 'sweep') {
                for (const name of def.requires) {
                    const end = this.#limbs[name], start = a.previousLimbs.get(name) ?? titanAttackPose(this.#position, this.#yaw, this.species.joints[name].position, def, 'ACTIVE', 0, this.species.joints[name].mirror ?? name === 'hand-right');
                    const hit = projectileImpactFraction(start, end, target.position, target.velocity, dt, def.radius + target.radius), block = this.#env.obstruction(start, end, def.radius);
                    if (hit !== null && (block === null || hit < block))
                        this.#hit(a, target, end);
                }
            }
            else if (def.mechanism === 'charge') {
                const end=def.impactJoint?this.#limbs[def.impactJoint]:{...this.#position,y:this.#position.y+this.species.height*.35};
                const start={x:end.x-this.#velocity.x*dt,y:end.y,z:end.z-this.#velocity.z*dt};
                if (projectileImpactFraction(start, end, target.position, target.velocity, dt, def.radius + target.radius) !== null && this.#env.lineOfSight(end, target.position))
                    this.#hit(a, target, end);
            }
            else if (def.mechanism === 'area' || def.mechanism === 'leap' && a.landed) {
                const impact = def.impactJoint ? this.#limbs[def.impactJoint] : this.#position;
                const from = def.directional ? origin : { ...impact, y: this.#env.ground(impact.x, impact.z) }, alt = target.position.y - this.#env.ground(target.position.x, target.position.z), angle = Math.abs(wrap(Math.atan2(target.position.x - from.x, target.position.z - from.z) - this.#yaw));
                if (alt <= def.maxAltitude && (!def.directional || this.#withinCone(from, target.position, def.cone)) && projectileImpactFraction(from, from, target.position, target.velocity, dt, def.radius + target.radius) !== null && this.#env.lineOfSight(from, target.position))
                    this.#hit(a, target, from);
            }
        }
        if ((def.mechanism === 'area' || def.mechanism === 'charge' || def.mechanism === 'leap' && a.landed) && !a.released) {
            a.released++;
            this.#emit('environment', def.event, this.#position, { ability: def.id });
        }
        for (const name of def.requires)
            a.previousLimbs.set(name, { ...this.#limbs[name] });
    }
    #projectiles(dt: number, targets: readonly Target[]) {
        for (const p of this.#shots) {
            if (!p.live)
                continue;
            const step = Math.min(dt, p.life);
            const end = { x: p.position.x + p.velocity.x * step, y: p.position.y + p.velocity.y * step, z: p.position.z + p.velocity.z * step };
            let first = this.#env.obstruction(p.position, end, p.radius) ?? Infinity, target: Target | undefined;
            for (const t of p.scenery ? [] : targets) {
                if (t.scenery || !t.authorized || !t.alive || t.encounterId !== this.id)
                    continue;
                const hit = projectileImpactFraction(p.position, end, { x: t.position.x - t.velocity.x * (dt - step), y: t.position.y - t.velocity.y * (dt - step), z: t.position.z - t.velocity.z * (dt - step) }, t.velocity, step, p.radius + t.radius);
                if (hit !== null && hit < first) {
                    first = hit;
                    target = t;
                }
            }
            if (Number.isFinite(first)) {
                p.live = false;
                if (target) {
                    this.#misses = 0;if(this.species.director)this.#directorShots.set(p.attack,true);
                    if (this.#active?.serial === p.attack)
                        this.#active.hit.add(target.id);
                    this.#emit('damage', 'projectile', { x: p.position.x + (end.x - p.position.x) * first, y: p.position.y + (end.y - p.position.y) * first, z: p.position.z + (end.z - p.position.z) * first }, { ability: p.ability, attackId: `${this.id}:attack:${p.attack}`, targetId: target.id, amount: p.damage });
                }
                else
                    this.#emit('environment', p.scenery ? 'city-fireball-impact' : 'projectile-impact', p.scenery ? {
                        x:p.position.x+(end.x-p.position.x)*first,
                        y:p.position.y+(end.y-p.position.y)*first,
                        z:p.position.z+(end.z-p.position.z)*first,
                    } : end, { ability: p.ability });
            }
            if (p.scenery && p.live && p.life <= step) {
                this.#emit('environment', 'city-fireball-impact', { ...end, y: this.#env.ground(end.x, end.z) + 20 }, { ability: p.ability });
            }
            p.position = end;
            p.life -= step;
            if (p.life <= 0)
                p.live = false;
        }
        for(const [serial,hit]of this.#directorShots){if(this.#active?.serial===serial||this.#shots.some(p=>p.live&&p.attack===serial))continue;this.#misses=hit?0:Math.min(8,this.#misses+1);this.#directorShots.delete(serial);}
    }
    /** Integrate exactly supplied authoritative time (no hidden wall clock). Oversized steps rejected. */
    step(dt: number, targets: readonly Target[], threats: readonly Threat[] = []): Snapshot {
        if (this.#disposed || !Number.isFinite(dt) || dt <= 0 || dt > .1 || targets.length > 16 || threats.length > 32)
            throw Error('Invalid/oversized encounter step');
        if (targets.some(t => !Number.isFinite(t.radius) || t.radius <= 0 || [...Object.values(t.position), ...Object.values(t.velocity)].some(v => !Number.isFinite(v))))
            throw Error('Invalid authoritative observation');
        this.#events = this.#pendingEvents;
        this.#pendingEvents = [];
        this.#stepping = true;
        if (this.#health <= 0) {
            this.#stepping = false;
            return this.snapshot();
        }
        this.#time += dt;
        const visible = this.#target(targets);
        if (this.#time + 1e-9 >= this.#nextDecision)
            this.#plan(visible, threats);
        if (this.#time - this.#lastSeen > difficulties[this.species.level].memory) {
            this.#memory = [];
            this.#observedId = '';
        }
        if (visible && this.species.movement.independentAim) {
            const head = this.species.joints.head ? this.#anchor('head') : this.#position;
            this.#headYaw = move(this.#headYaw, clamp(wrap(Math.atan2(visible.position.x - head.x, visible.position.z - head.z) - this.#yaw), -.8, .8), dt);
            this.#headPitch = move(this.#headPitch, clamp(Math.atan2(visible.position.y - head.y, Math.hypot(visible.position.x - head.x, visible.position.z - head.z)), -.6, .6), dt);
        }
        // Continuous projectile/body sweeps need no redundant skeletal integrations.
        // Refine only curved limbs or beams when their angular travel exceeds the hit-volume tolerance.
        const ability = this.#active?.definition;
        const sweepSteps = ability?.mechanism === 'sweep' ? Math.ceil(Math.abs((ability.arcEnd ?? .8) - (ability.arcStart ?? -.8)) * dt / ability.active / Math.max(.005, Math.sqrt(.8 * ability.radius / Math.max(1, ability.reach ?? 1)))) : 1;
        const beamSteps = ability?.mechanism === 'beam' ? Math.ceil(((ability.tracking ?? 0) + this.species.movement.turnRate) * dt * ability.maxRange / Math.max(1, 2 * ability.radius)) : 1;
        const count = Math.min(12, Math.max(1, Math.ceil(dt / .05), sweepSteps, beamSteps)), delta = dt / count;
        const end = this.#time;
        this.#time -= dt;
        for (let i = 0; i < count; i++) {
            this.#time += delta;
            const remaining = end - this.#time, local = targets.map(t => ({ ...t, position: { x: t.position.x - t.velocity.x * remaining, y: t.position.y - t.velocity.y * remaining, z: t.position.z - t.velocity.z * remaining } }));
            this.#move(delta, visible);
            this.#updatePose(delta);
            this.#combat(delta, local, local.find(t => t.id === visible?.id));
            this.#projectiles(delta, local);
        }
        for (const id of this.#lastContacts.keys())
            if (!targets.some(t => t.id === id && t.authorized && t.encounterId === this.id))
                this.#lastContacts.delete(id);
        if (this.species.contactDamage)
            for (const target of targets) {
                if (target.scenery || !target.authorized || !target.alive || target.encounterId !== this.id || this.#time - (this.#lastContacts.get(target.id) ?? -Infinity) < 1)
                    continue;
                const from = { x: target.position.x - target.velocity.x * dt, y: target.position.y - target.velocity.y * dt, z: target.position.z - target.velocity.z * dt };
                if (this.species.regions.some(r => !r.weakDuring && this.#regionFraction(r, from, target.position, target.radius, dt) !== null)) {
                    this.#lastContacts.set(target.id, this.#time);
                    this.#emit('damage', 'contact', target.position, { targetId: target.id, amount: this.species.contactDamage });
                }
            }
        this.#time = end;
        this.#stepping = false;
        return this.snapshot();
    }
    #regionFraction(r: Species['regions'][number], from: Vec, to: Vec, radius: number, delta: number): number | null {
        const anchor = this.#limbs[r.joint] ?? this.#anchor(r.joint), velocity = this.#limbVelocities[r.joint] ?? this.#velocity;
        if (!r.radii)
            return projectileImpactFraction(from, to, anchor, velocity, delta, r.radius + radius);
        const bone = this.species.joints[r.joint].bone, weight = bone === 'Neck' ? (this.species.joints.neck?.aimWeight ?? 0) : ['Head', 'Jaw'].includes(bone) ? 1 : 0;
        const axes = this.#volumeAxes[r.joint], angle = this.#yaw + this.#headYaw * weight, c = Math.cos(angle), sn = Math.sin(angle), pitch = this.#headPitch * weight;
        const local = (p: Vec) => {
            const d = { x: p.x - anchor.x, y: p.y - anchor.y, z: p.z - anchor.z };
            let x: number, y: number, z: number;
            if (axes) {
                const dot = (v: Vec) => d.x * v.x + d.y * v.y + d.z * v.z;
                x = dot(axes.x);
                y = dot(axes.y);
                z = dot(axes.z);
            }
            else {
                x = c * d.x - sn * d.z;
                const depth = sn * d.x + c * d.z;
                y = Math.cos(pitch) * d.y - Math.sin(pitch) * depth;
                z = Math.sin(pitch) * d.y + Math.cos(pitch) * depth;
            }
            return { x: x / (r.radii!.x + radius), y: y / (r.radii!.y + radius), z: z / (r.radii!.z + radius) };
        };
        return projectileImpactFraction(local(from), local(to), { x: 0, y: 0, z: 0 }, local({ x: anchor.x + velocity.x, y: anchor.y + velocity.y, z: anchor.z + velocity.z }), delta, 1);
    }
    /** Trusted host supplies ordered, monotonic per-source contact sequences, including misses. */
    /** Read-only acquisition query; uses the same live regions and obstruction as damage. */
    hitTest(from:Vec,to:Vec,radius=1):Vec|null {
        if(this.#disposed || this.#health<=0 || !Number.isFinite(radius) || radius<0 ||
            [...Object.values(from),...Object.values(to)].some(v=>!Number.isFinite(v)))return null;
        let first=Infinity;
        for(const region of this.species.regions){
            if(region.weakDuring && !(this.#active?.definition.id===region.weakDuring && ['WARNING','WINDUP'].includes(titanTimeline(this.#active.definition,this.#time-this.#active.start).stage)))continue;
            const fraction=this.#regionFraction(region,from,to,radius,0);
            if(fraction!==null && fraction<first)first=fraction;
        }
        const block=this.#env.obstruction(from,to,radius);
        if(!Number.isFinite(first) || block!==null && block<first)return null;
        return {x:from.x+(to.x-from.x)*first,y:from.y+(to.y-from.y)*first,z:from.z+(to.z-from.z)*first};
    }
    damage(input: {
        encounterId: string;
        source: string;
        sequence: number;
        from: Vec;
        to: Vec;
        amount: number;
        radius: number;
        delta: number;
    }): number {
        this.#damageImpact=null;
        if (this.#disposed || input.encounterId !== this.id || this.#health <= 0 || (!this.#damageReceipts.has(input.source) && this.#damageReceipts.size >= 16) || !input.source || !Number.isSafeInteger(input.sequence) || input.sequence < 1 || input.sequence <= (this.#damageReceipts.get(input.source) ?? 0) || !Number.isFinite(input.delta) || input.delta < 0 || input.delta > .1 || !Number.isFinite(input.amount) || input.amount <= 0 || !Number.isFinite(input.radius) || input.radius < 0 || [...Object.values(input.from), ...Object.values(input.to)].some(v => !Number.isFinite(v)))
            return 0;
        this.#damageReceipts.set(input.source, input.sequence);
        let selected: Species['regions'][number] | undefined, first = Infinity;
        for (const r of this.species.regions) {
            if (r.weakDuring && !(this.#active?.definition.id === r.weakDuring && ['WARNING', 'WINDUP'].includes(titanTimeline(this.#active.definition, this.#time - this.#active.start).stage)))
                continue;
            const f = this.#regionFraction(r, input.from, input.to, input.radius, input.delta);
            if (f !== null && f < first) {
                first = f;
                selected = r;
            }
        }
        const block = this.#env.obstruction(input.from, input.to, input.radius);
        if (!selected || block !== null && block < first)
            return 0;
        const exposed = !selected.weakDuring || this.#active?.definition.id === selected.weakDuring && ['WARNING', 'WINDUP'].includes(titanTimeline(this.#active.definition, this.#time - this.#active.start).stage);
        const amount = Math.min(this.#health, input.amount * (exposed ? selected.multiplier : 1));
        this.#damageImpact={x:input.from.x+(input.to.x-input.from.x)*first,y:input.from.y+(input.to.y-input.from.y)*first,z:input.from.z+(input.to.z-input.from.z)*first};
        this.#health -= amount;
        if(this.species.director){this.#pressure*=Math.exp(-(this.#time-this.#pressureAt)/3);this.#pressure+=amount;this.#pressureAt=this.#time;}
        this.#stagger += amount;
        if((!this.species.stationary&&!this.species.anchored&&!this.species.hunting)||this.#health<=0)this.#emit('animation', this.#health <= 0 ? 'defeat' : 'hit', this.#position, { amount });
        if (this.#stagger >= selected.stagger && this.#active?.definition.interruptible&&(!this.species.director||this.#time-this.#lastStaggerAt>2)) {
            this.#cooldowns.set(this.#active.definition.id, this.#time + this.#active.definition.recovery + this.#active.definition.cooldown);
            this.#active = null;
            this.#tactic = 'recover';
            this.#recoverUntil = this.#time + .65;
            this.#stagger = 0;this.#lastStaggerAt=this.#time;
            this.#commitUntil = this.#time + .65;
        }
        if (this.#health <= 0) {
            this.#active = null;
            this.#shots = [];this.#directorShots.clear();
            this.#speed = 0;
            this.#velocity = { x: 0, y: 0, z: 0 };
        }
        return amount;
    }
    snapshot(): Snapshot {
        const a = this.#active, t = a ? titanTimeline(a.definition, this.#time - a.start) : null;
        return { animation:this.#authoredAnimation, encounterId: this.id, time: this.#time, health: this.#health, poseOffsetY: -this.#crouch(), position: { ...this.#position }, velocity: { ...this.#velocity }, yaw: this.#yaw, yawVelocity: this.#yawVelocity, headYaw: this.#headYaw, headPitch: this.#headPitch, gait: this.#gait, gaitRate: this.#gaitRate, feet: structuredClone(this.#feet), limbs: structuredClone(this.#limbs), tactic: this.#tactic, locomotion: this.#health <= 0 ? 'defeat' : this.#airborne ? 'jump' : a?.definition.mechanism === 'charge' && t?.stage === 'ACTIVE' ? 'charge' : this.#tactic === 'recover' ? 'recover' : Math.abs(this.#lateralSpeed) > 1 ? 'sidestep' : (this.species.movement.runOnly && Math.abs(this.#speed)>.1 || Math.abs(this.#speed) > this.species.movement.walk) ? 'run' : Math.abs(this.#speed) > .1 ? 'walk' : 'idle', ability: a && t ? { id: a.definition.id, landing:a.definition.mechanism==='leap'?{...a.aim}:undefined,landed:a.landed,radius:a.definition.radius, eventId: `${this.id}:attack:${a.serial}`, stage: t.stage, progress: t.progress, animation: a.definition.animation, heldObject: a.debris && t && ['WARNING', 'WINDUP'].includes(t.stage) ? { id: a.debris.id, radius: a.debris.radius, position: { x: a.debris.position.x + (this.#anchor(a.definition.requires[0]).x - a.debris.position.x) * Math.min(1, (this.#time - a.start) / a.definition.warning), y: a.debris.position.y + (this.#anchor(a.definition.requires[0]).y - a.debris.position.y) * Math.min(1, (this.#time - a.start) / a.definition.warning), z: a.debris.position.z + (this.#anchor(a.definition.requires[0]).z - a.debris.position.z) * Math.min(1, (this.#time - a.start) / a.definition.warning) } } : undefined, comboDepth: a.combo, origin: this.#anchor(a.definition.requires[0]), direction: { ...a.direction }, beamLength: a.definition.mechanism === 'beam' ? a.definition.maxRange * (this.#env.obstruction(this.#anchor(a.definition.requires[0]), { x: this.#anchor(a.definition.requires[0]).x + a.direction.x * a.definition.maxRange, y: this.#anchor(a.definition.requires[0]).y + a.direction.y * a.definition.maxRange, z: this.#anchor(a.definition.requires[0]).z + a.direction.z * a.definition.maxRange }, a.definition.radius) ?? 1) : undefined } : null, projectiles: this.#shots.filter(v => v.live).map(v => ({ id: v.id, position: { ...v.position }, radius: v.radius, velocity: { ...v.velocity }, ability: v.ability })), events: [...this.#events, ...this.#pendingEvents].map(e => ({ ...e, position: { ...e.position } })) };
    }
    reset() {
        this.#env.reset?.(this.id);
        this.#position = { ...this.#initial };
        this.#position.y = this.#env.ground(this.#position.x, this.#position.z);
        this.#velocity = { x: 0, y: 0, z: 0 };
        this.#yaw = 0;
        this.#yawVelocity = 0;
        this.#speed = 0;
        this.#health = this.species.health;
        this.#damageImpact=null;
        this.#gait = 0;
        this.#headYaw = 0;
        this.#headPitch = 0;
        this.#pressure=0;this.#pressureAt=0;this.#lastStaggerAt=-10;this.#threatSince=-1;this.#directorUntil=0;this.#directorAttackAt=0;this.#directorRetreatAt=-30;this.#directorReentry=false;this.#directorRoute=[];
        this.#nextDecision = 0;
        this.#commitUntil = 0;
        this.#tactic = 'hunt';
        this.#goal = { ...this.#position };
        this.#memory = [];
        this.#observedId = '';
        this.#visibleSince = 0;
        this.#lastSeen = 0;
        this.#active = null;
        if(this.species.director?.roarInterval){this.#roarStarted=-Infinity;this.#roarAt=this.#time+this.species.director.roarInterval;}
        if(this.species.stationary){this.#stationaryPunchStarted=-Infinity;this.#stationaryRestUntil=0;this.#roarStarted=-Infinity;this.#roarAt=this.#time+(this.species.stationary.firstRoarAfter??20);}
        if(this.species.hunting){this.#runApproachUntil=0;this.#pursuitRunUntil=0;this.#pursuitRunAt=this.#time+2;this.#huntRepositionUntil=0;this.#huntRepositionGoal=undefined;this.#huntLastVelocity=undefined;this.#huntRepositionAt=0;this.#huntFocus=undefined;this.#huntRestUntil=this.#time+(this.species.hunting.restSeconds??1);this.#roarStarted=-Infinity;this.#roarAt=this.#time+this.species.hunting.roarInterval;}
        if(this.species.anchored){this.#anchorJumpStarted=-Infinity;this.#anchorJumpAt=this.#time+this.species.anchored.jumpInterval;this.#anchorRestUntil=this.#time+1;this.#anchorTarget=undefined;this.#roarStarted=-Infinity;this.#roarAt=this.#time+this.species.anchored.roarInterval;}
        this.#stopForAction=false;this.#idleUntil=0;this.#idleCompleted=false;this.#lastTravelAt=-Infinity;
        this.#cooldowns.clear();
        this.#shots = [];
        this.#events = [];
        this.#pendingEvents = [];
        this.#stepping = false;
        this.#feet = {};
        this.#footSwings.clear();
        this.#limbs = {};
        this.#limbVelocities = {};
        this.#previousPose = {};
        this.#volumeAxes = {};
        this.#lastContacts.clear();
        this.#blocked = 0;
        this.#stalled = 0;
        this.#escapeUntil = 0;
        this.#escapeDirection = { x: 0, y: 0, z: 0 };
        this.#avoidSign = 1;
        this.#vertical = 0;
        this.#airborne = false;
        this.#stagger = 0;
        this.#recoverUntil = 0;
        this.#misses = 0;this.#directorShots.clear();
        this.#lastAbility = '';
        this.#nextTraversal = 0;
        this.#leapGoal = null;
        this.#leapPrepareUntil = 0;
        this.#comboDepth = 0;
        this.#comboUntil = 0;
        this.#damageReceipts.clear();
        this.#previousTargetVelocity = { x: 0, y: 0, z: 0 };
        this.#jumpVelocity = { x: 0, y: 0, z: 0 };
        this.#nextNavigation = 0;
        this.#navYaw = 0;
        this.#lateralSpeed = 0;
        this.#updatePose();
    }
    dispose() {
        if (this.#disposed)
            return;
        this.reset();
        this.#disposed = true;
    }
}
