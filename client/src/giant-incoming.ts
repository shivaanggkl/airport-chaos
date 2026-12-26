import { TransportArrivalSequence } from './transport-arrival.ts';
import * as THREE from 'three';
import { TransportDefeatSequence } from './transport-defeat';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { transportTuning, transportGunMounts, transportHatchEntry, transportScaleForMission, type TransportStateMessage, type TransportPoint, type TransportShotState } from '../../shared/giant-incoming.mjs';
import { COMBAT_RANGE } from '../../shared/protocol.mjs';
import { journeyDallas11 } from '../../shared/journey-mission.mjs';
import { journeyCategorySlot } from '../../shared/journey-categories.mjs';
import { createProjectileCore, fitProjectileRound, projectileForwardStep } from './projectile-visual';
export type { TransportStateMessage } from '../../shared/giant-incoming.mjs';
const transportSnapshotHorizon = 0.15;
const engineCenter = [journeyDallas11.coreLocal.x, journeyDallas11.coreLocal.y, journeyDallas11.coreLocal.z];
type TransportProjectileVisual = {
    mesh: ReturnType<typeof createProjectileCore>;
    shot?: TransportShotState;
    traveled: number;
    advanceImpact?: (delta: number) => boolean;
};
function roundedBayShape(width: number, height: number): THREE.Shape {
    const half = width / 2, radius = .45;
    const s = new THREE.Shape();
    s.moveTo(-half, 0); s.lineTo(half, 0); s.lineTo(half, height-radius);
    s.quadraticCurveTo(half, height, half-radius, height);
    s.lineTo(-half+radius, height); s.quadraticCurveTo(-half, height, -half, height-radius);
    s.closePath(); return s;
}
function fortressBay(level: THREE.Group) {
    const {hatch}=journeyDallas11;
    const bay = new THREE.Group(); bay.position.set(0,hatch.bottom,hatch.z); level.add(bay);
    const dark = new THREE.MeshStandardMaterial({ color: 0x10191d, metalness: .72, roughness: .55, side: THREE.DoubleSide });
    const rim = new THREE.MeshStandardMaterial({ color: 0x596a6d, metalness: .72, roughness: .43, side: THREE.DoubleSide });
    const steel = new THREE.MeshStandardMaterial({ color: 0x343d3f, metalness: .8, roughness: .5, side: THREE.DoubleSide });
    const orange = new THREE.MeshStandardMaterial({ color: 0xb56220, emissive: 0x7d2805, emissiveIntensity: .35, metalness: .5, roughness: .48 });
    const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x:number,y:number,z:number,parent:THREE.Object3D=bay) => {
        const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);parent.add(mesh);return mesh;
    };
    // Two nested curved panels sit against the existing rear fuselage, keeping the bay recessed.
    add(new THREE.ShapeGeometry(roundedBayShape(hatch.width,hatch.height)),rim,0,0,0);
    const interior=add(new THREE.ShapeGeometry(roundedBayShape(3.55,3.05)),dark,0,.15,.04);
    for(const x of [-1.52,1.52]){
        add(new THREE.BoxGeometry(.12,2.8,.2),steel,x,1.6,.12);
        add(new THREE.BoxGeometry(.16,.16,1.55),rim,x,.2,.8).rotation.x=-.1;
    }
    for(const y of [.7,1.35,2,2.65]) add(new THREE.BoxGeometry(3.05,.1,.14),steel,0,y,.11);
    // Exposed machinery is compact and readable without a glowing disk or new texture.
    const machine=new THREE.Group();machine.position.set(0,journeyDallas11.coreLocal.y-hatch.bottom,.18);bay.add(machine);
    add(new THREE.BoxGeometry(1.65,1.4,.35),steel,0,0,0,machine);
    for(const x of [-.48,0,.48])for(const y of [-.38,0,.38])add(new THREE.BoxGeometry(.2,.22,.08),orange,x,y,.23,machine);
    for(const x of [-.95,.95])add(new THREE.CylinderGeometry(.18,.18,1.15,8),rim,x,0,.05,machine).rotation.z=Math.PI/2;
    const door=new THREE.Group();door.position.set(0,0,.12);bay.add(door);
    add(new THREE.ShapeGeometry(roundedBayShape(3.7,3.2)),steel,0,0,0,door);
    for(const x of [-1.25,-.63,0,.63,1.25]) add(new THREE.BoxGeometry(.07,2.7,.07),rim,x,1.55,.06,door);
    for(const y of [.7,1.4,2.1,2.75]) add(new THREE.BoxGeometry(3.25,.08,.08),rim,0,y,.07,door);
    const arms:THREE.Object3D[]=[];
    for(const x of [-1.7,1.7]){
        const arm=add(new THREE.CylinderGeometry(.055,.055,3.2,6),rim,x,-.75,1.2);
        arm.rotation.x=.85;arms.push(arm);
    }
    arms.forEach(a=>a.visible=false); interior.visible=false; machine.visible=false;
    return {bay,door,interior,machine,arms};
}
/** Attempt-owned view: no targets or resources are registered in Free Fly. */
export class GiantIncomingView {
    readonly root = new THREE.Group();
    readonly ready: Promise<void>;
    readonly position = new THREE.Vector3();
    readonly fortressTargetPosition = new THREE.Vector3();
    private readonly fortressTargetScratch = new THREE.Vector3();
    private readonly fortressAimForward = new THREE.Vector3();
    private levels: THREE.Group[] = [];
    private state?: TransportStateMessage;
    private receivedAt = 0;
    private disposed = false;
    private defeat?: TransportDefeatSequence;
    private finishingShotHeld = false;
    private arrival?: TransportArrivalSequence;
    private arrivalResolve?:()=>void;
    get arrivalActive():boolean{return !!this.arrival;}
    get arrivalShowsPlayer():boolean{return this.arrival?.showsPlayer??false;}
    skipArrival():void{this.arrival?.skip();}
    beginArrival(escorts: readonly THREE.Group[] = [], missionName?: string, missionId?: string):Promise<void>{
        this.root.scale.setScalar(transportScaleForMission(missionId));
        this.levels.forEach((level,index)=>{level.visible=index===0;});
        this.arrival=new TransportArrivalSequence(this.root,this.terrain,this.scene,escorts,missionName,missionId);
        return new Promise(resolve=>{this.arrivalResolve=resolve;});
    }
    private resolveDefeat!: () => void;
    readonly defeatFinished = new Promise<void>(resolve => { this.resolveDefeat = resolve; });
    private defeatEnded = false;
    onCrashImpact?: () => void;
    get defeatActive(): boolean { return !!this.defeat && !this.defeatEnded; }
    get defeatComplete(): boolean { return this.defeatEnded; }
    holdForFinishingShot(pose: TransportStateMessage['pose']): boolean {
        if (this.finishingShotHeld || this.final || this.disposed || !this.state || !this.levels.length) return false;
        this.finishingShotHeld = true;
        this.state = { ...this.state, pose };
        this.position.set(pose.x, pose.y, pose.z);
        this.root.position.copy(this.position);
        this.root.rotation.set(0, pose.yaw, pose.roll, 'YXZ');
        this.root.scale.setScalar(pose.scale ?? transportTuning.scale);
        this.root.visible = true;
        this.tracers.forEach(tracer => { tracer.mesh.visible = false; });
        this.warning.visible = false;
        return true;
    }
    finishFinishingShot(): void {
        this.finishingShotHeld = false;
        this.finish('defeat');
    }
    updateDefeatCamera(camera:THREE.Camera,delta:number,player:THREE.Object3D,
        chasePosition:THREE.Vector3,chaseTarget:THREE.Vector3):void {
        if(this.arrival)this.arrival.frame(camera,delta,player,chasePosition,chaseTarget);
        else this.defeat?.frame(camera,delta);
    }
    private elapsed = 0;
    private final?: 'defeat' | 'timeout';
    private finalAt = 0;
    private hitSequence = 0;
    private fans: THREE.Object3D[][] = [];
    private guns: {
        yaw: THREE.Object3D;
        pitch: THREE.Object3D;
    }[] = [];
    private sideGuns: { yaw: THREE.Object3D; pitch: THREE.Object3D; muzzle: THREE.Object3D }[][] = [];
    private fortressBays: ReturnType<typeof fortressBay>[] = [];
    private fortressMarkers: THREE.Mesh[][] = [];
    private readonly approachOrigin = [0,0,0];
    private hatchOpen = 0;
    // Nine live server rounds, with room for one simultaneous four-turret volley finishing visually.
    private tracers: TransportProjectileVisual[] = Array.from({ length: 13 }, () => ({ mesh: createProjectileCore(true), traveled: 0 }));
    private warningGeometry = new THREE.SphereGeometry(5, 8, 6);
    private warningMaterial = new THREE.MeshBasicMaterial({ color: 0xffce45, toneMapped: false });
    private warning = new THREE.Mesh(this.warningGeometry, this.warningMaterial);
    private particleGeometry = new THREE.BufferGeometry();
    private particleMaterial = new THREE.PointsMaterial({ size: 8, color: 0xffffff, vertexColors: true, transparent: true, opacity: .75, depthWrite: false, sizeAttenuation: true });
    private particles: THREE.Points;
    private positions = new Float32Array(96 * 3);
    private colors = new Float32Array(96 * 3);
    private velocities = new Float32Array(96 * 3);
    private life = new Float32Array(96);
    private cursor = 0;
    onHit?: () => void;
    onWarning?: () => void;
    private wasWarning = false;
    constructor(private scene: THREE.Scene, private readonly terrain:(x:number,z:number)=>number = ()=>0,
        private readonly crossfire = false, private readonly fortress = false, private readonly missionId?: string) {
        this.root.rotation.order = 'YXZ';
        this.root.name = 'mission-07-transport';
        this.root.scale.setScalar(transportTuning.scale);
        this.root.visible = false;
        scene.add(this.root);
        this.tracers.forEach(({mesh}) => { mesh.visible = false; scene.add(mesh); });
        this.warning.visible = false;
        scene.add(this.warning);
        this.positions.fill(1e8);
        this.particleGeometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
        this.particleGeometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
        this.particles = new THREE.Points(this.particleGeometry, this.particleMaterial);
        this.particles.frustumCulled = false;
        scene.add(this.particles);
        this.ready = Promise.allSettled(['near', 'mid', 'far'].map(lod => new GLTFLoader().loadAsync(`/assets/models/enemies/giant-transport-${lod}.glb`))).then(results => {
            this.levels = results.flatMap(r => r.status === 'fulfilled' ? [r.value.scene] : []);
            for (const level of this.levels) {
                this.root.add(level);
                this.fans.push([0, 1, 2, 3].map(i => level.getObjectByName(`EngineFan_${i}`)!));
                this.guns.push({ yaw: level.getObjectByName('RearGunYaw')!, pitch: level.getObjectByName('RearGunPitch')! });
                if (this.crossfire) {
                    const original = level.getObjectByName('RearGunYaw')!;
                    this.sideGuns.push(transportGunMounts(this.missionId).slice(1).map((mount,index) => {
                        const yaw = original.clone(true);
                        yaw.name = index===0 ? 'LeftGunYaw' : index===1 ? 'RightGunYaw' : 'FrontGunYaw';
                        yaw.position.set(mount.x,mount.y,mount.z);
                        yaw.rotation.y = mount.yaw;
                        level.add(yaw);
                        return { yaw, pitch: yaw.getObjectByName('RearGunPitch')!, muzzle: yaw.getObjectByName('RearGunMuzzle')! };
                    }));
                }
                if (this.fortress) {
                    level.getObjectByName('RearGunYaw')!.visible=false;
                    this.fortressBays.push(fortressBay(level));
                    const marker = (x:number,y:number,z:number,radius:number) => {
                        const ring=new THREE.Mesh(new THREE.RingGeometry(radius,radius+.25,24),new THREE.MeshBasicMaterial({
                            color:0xff4545,transparent:true,opacity:.9,depthTest:false,depthWrite:false,toneMapped:false,
                        }));
                        ring.position.set(x,y,z);level.add(ring);return ring;
                    };
                    const {coreLocal,coreRadius}=journeyDallas11;
                    const engine=marker(coreLocal.x,coreLocal.y,coreLocal.z,coreRadius);
                    engine.visible=false;
                    this.fortressMarkers.push([marker(-11,4.7,0,2.1),marker(11,4.7,0,2.1),engine]);
                }
            }
            if (this.disposed || results.some(r => r.status === 'rejected')) {
                this.releaseModels();
                if (!this.disposed)
                    throw new Error('Transport LOD could not load');
                return;
            }
            this.levels.forEach((l, i) => l.visible = i === 0);
        });
    }
    get hasState(): boolean { return this.state !== undefined; }
    engineApproachBlocked(player:THREE.Vector3):boolean {
        if (!(this.state?.fortress?.coreHealth ?? 0) || player.distanceToSquared(this.fortressTargetPosition)>COMBAT_RANGE**2) return false;
        this.root.worldToLocal(this.fortressTargetScratch.copy(player)).toArray(this.approachOrigin);
        return transportHatchEntry(this.approachOrigin,engineCenter,journeyDallas11.hatch)===undefined;
    }
    targetedFortressSide(player:THREE.Vector3,heading:number):'left'|'right'{
        if(!this.fortress || !this.state?.fortress)return 'left';
        const health=this.state.fortress;
        if(health.leftHealth<=0)return 'right';if(health.rightHealth<=0)return 'left';
        const forward=new THREE.Vector3(-Math.sin(heading),0,-Math.cos(heading));
        let best:'left'|'right'='left',score=-Infinity;
        for(const [side,x] of [['left',-11],['right',11]] as const){
            this.fortressTargetScratch.set(x,4.7,0);this.root.localToWorld(this.fortressTargetScratch);
            this.fortressTargetScratch.sub(player).normalize();
            const dot=this.fortressTargetScratch.dot(forward);if(dot>score){score=dot;best=side;}
        }
        return best;
    }
    updateFortressTarget(player:THREE.Vector3,heading:number,orientation?:THREE.Quaternion,aimTargetId?:string|null):'left'|'right'|'core'{
        const phase=this.state?.fortress;
        let side:'left'|'right'|'core'='core',score=-Infinity;
        const forward=this.fortressAimForward.set(0,0,-1);
        if(orientation)forward.applyQuaternion(orientation);
        else forward.set(-Math.sin(heading),0,-Math.cos(heading));
        const authoritativeSide=aimTargetId?.startsWith('transport:')?aimTargetId.split(':').at(-1):undefined;
        for(const [part,health,x,y,z] of [
            ['left',phase?.leftHealth??0,-11,4.7,0],['right',phase?.rightHealth??0,11,4.7,0],
            ['core',phase?.coreHealth??0,journeyDallas11.coreLocal.x,journeyDallas11.coreLocal.y,journeyDallas11.coreLocal.z]] as const){
            if(health<=0)continue;
            this.fortressTargetScratch.set(x,y,z);this.root.localToWorld(this.fortressTargetScratch);
            const dot=this.fortressTargetScratch.sub(player).normalize().dot(forward);
            if(part===authoritativeSide){side=part;break;}
            if(dot>score){score=dot;side=part;}
        }
        this.fortressComponentPosition(side,this.fortressTargetPosition);
        return side;
    }
    fortressComponentPosition(side:'body'|'left'|'right'|'core',out:THREE.Vector3,secondsAhead=0):THREE.Vector3 {
        out.set(side==='left'?-11:side==='right'?11:side==='body'?0:journeyDallas11.coreLocal.x,
            side==='body'?12/this.root.scale.x:side==='core'?journeyDallas11.coreLocal.y:4.7,side==='core'?journeyDallas11.coreLocal.z:0);
        this.root.localToWorld(out);
        const velocity=this.state?.pose.velocity;
        if(velocity){out.x+=velocity.x*secondsAhead;out.y+=velocity.y*secondsAhead;out.z+=velocity.z*secondsAhead;}
        return out;
    }
    get velocity(): TransportPoint | undefined { return this.state?.pose.velocity; }
    showHit(position?: TransportPoint) {
        if (this.disposed || this.final || this.finishingShotHeld) return;
        if (position) this.emit(position, 8, 30, .35);
        this.onHit?.();
    }
    private syncProjectileShots(shots: readonly TransportShotState[]): void {
        for (const tracer of this.tracers) {
            const id = tracer.shot?.id;
            if (id && !tracer.advanceImpact && !shots.some(shot => shot.id === id)) {
                tracer.shot = undefined;
                tracer.mesh.visible = false;
            }
        }
        for (const shot of shots) {
            const existing = this.tracers.find(tracer => tracer.shot?.id === shot.id);
            if (existing) {
                if (!existing.advanceImpact) existing.shot = shot;
                continue;
            }
            const free = this.tracers.find(tracer => !tracer.shot);
            if (!free) break;
            free.shot = shot;
            // Recover the muzzle from the first snapshot. On reconnect, old
            // rounds resume at their current position instead of replaying.
            free.traveled = shot.traveled <= shot.speed * transportSnapshotHorizon ? 0 : shot.traveled;
        }
    }

    presentProjectileImpact(shot: TransportShotState,
        prepareImpact: (mesh: THREE.Mesh) => (delta: number) => boolean): boolean {
        if (this.disposed) return false;
        const existing = this.tracers.find(tracer => tracer.shot?.id === shot.id);
        const tracer = existing ?? this.tracers.find(tracer => !tracer.shot);
        if (!tracer) return false;
        if (!existing?.mesh.visible || existing.mesh.scale.x === 0) {
            const distance = Math.min(shot.traveled, shot.speed * transportSnapshotHorizon);
            tracer.mesh.position.set(shot.position.x - shot.direction.x * distance,
                shot.position.y - shot.direction.y * distance, shot.position.z - shot.direction.z * distance);
        }
        tracer.shot = shot;
        tracer.advanceImpact = prepareImpact(tracer.mesh);
        return true;
    }

    updateProjectileShots(delta: number, camera: THREE.PerspectiveCamera, viewportHeight: number): void {
        if (this.disposed) return;
        const live = !this.final && !this.arrival && !this.finishingShotHeld && this.levels.length > 0;
        const ahead = Math.min(transportSnapshotHorizon, (performance.now() - this.receivedAt) / 1000);
        const blend = 1 - Math.exp(-delta * 34);
        for (const tracer of this.tracers) {
            const { mesh, shot } = tracer;
            if (tracer.advanceImpact) {
                mesh.visible = true;
                if (tracer.advanceImpact(delta)) {
                    tracer.advanceImpact = undefined;
                    tracer.shot = undefined;
                    mesh.visible = false;
                }
                continue;
            }
            if (!shot || !live) continue;
            const nominalStep = shot.speed * delta;
            const estimatedTravel = Math.min(COMBAT_RANGE, shot.traveled + shot.speed * ahead);
            const remaining = Math.max(0, estimatedTravel - tracer.traveled);
            const step = projectileForwardStep(nominalStep, estimatedTravel - tracer.traveled - nominalStep, blend);
            tracer.traveled += Math.min(step, remaining);
            mesh.visible = tracer.traveled < COMBAT_RANGE;
            const offset = tracer.traveled - shot.traveled;
            mesh.position.set(
                shot.position.x + shot.direction.x * offset,
                shot.position.y + shot.direction.y * offset,
                shot.position.z + shot.direction.z * offset,
            );
            fitProjectileRound(mesh, tracer.traveled, camera, viewportHeight);
        }
    }

    setState(state: TransportStateMessage, deferHit?: () => void) { if (this.disposed || this.final || this.finishingShotHeld)
        return; this.syncProjectileShots(state.shots); this.root.scale.setScalar(state.pose.scale ?? transportTuning.scale); if (!this.state)
        this.root.rotation.y = state.pose.yaw; this.state = state; this.receivedAt = performance.now(); this.position.set(state.pose.x, state.pose.y, state.pose.z); if (state.hitSequence > this.hitSequence) {
        this.hitSequence = state.hitSequence;
        if (deferHit) deferHit();
        else this.showHit(state.hitPosition);
    } }
    finish(kind: 'defeat' | 'timeout') {
        if (this.final || this.disposed || kind === 'defeat' && this.finishingShotHeld) return;
        this.finishingShotHeld = false;
        this.final=kind; this.finalAt=this.elapsed;
        this.arrival?.dispose();this.arrival=undefined;this.arrivalResolve?.();this.arrivalResolve=undefined;
        this.tracers.forEach(t=>t.mesh.visible=false);this.warning.visible=false;
        if(kind==='defeat' && this.state && this.levels.length){
            this.levels.forEach((level,index)=>{level.visible=index===0;});
            this.root.visible=true;
            const blastSizeMultiplier = this.missionId && journeyCategorySlot(this.missionId)?.categoryId === 'giant-battles' ? 2 : 1;
            this.defeat=new TransportDefeatSequence(this.scene,this.root,this.state.pose.velocity,this.terrain,blastSizeMultiplier);
            this.defeat.onImpact=()=>this.onCrashImpact?.();
        }else if(kind==='defeat'){this.defeatEnded=true;this.resolveDefeat();}
    }
    private emit(p: TransportPoint, count: number, speed: number, life: number, smoke = false) { for (let i = 0; i < count; i++) {
        const n = this.cursor++ % 96;
        this.positions[n * 3] = p.x;
        this.positions[n * 3 + 1] = p.y;
        this.positions[n * 3 + 2] = p.z;
        for (let a = 0; a < 3; a++)
            this.velocities[n * 3 + a] = (Math.random() - .5) * speed;
        this.life[n] = life;
        this.colors[n * 3] = smoke ? .36 : 1;
        this.colors[n * 3 + 1] = smoke ? .38 : .65;
        this.colors[n * 3 + 2] = smoke ? .4 : .2;
    } }
    update(delta: number, camera: THREE.PerspectiveCamera) {
        if (this.disposed || this.finishingShotHeld)
            return;
        this.elapsed += delta;
        if(this.arrival){
            this.arrival.update(delta);this.position.copy(this.root.position);
            for(const fan of this.fans[0]??[])fan.rotation.z+=delta*8;
            if(this.arrival.complete){this.arrival.dispose();this.arrival=undefined;this.root.visible=false;this.arrivalResolve?.();this.arrivalResolve=undefined;}
            return;
        }
        if (this.final === 'timeout' && this.elapsed - this.finalAt > 2) {
            this.dispose();
            return;
        }
        if(this.defeat){
            this.defeat.update(delta);this.position.copy(this.root.position);
            if(this.defeat.complete){this.defeatEnded=true;this.resolveDefeat();this.dispose();return;}
        }
        const s = this.state;
        if (s && this.levels.length && !this.disposed && !this.defeat) {
            this.root.visible = !this.final || this.elapsed - this.finalAt < 2;
            const ahead = Math.min(transportSnapshotHorizon, (performance.now() - this.receivedAt) / 1000);
            this.position.set(s.pose.x + s.pose.velocity.x * ahead, s.pose.y, s.pose.z + s.pose.velocity.z * ahead);
            this.root.position.copy(this.position);
            const turn = THREE.MathUtils.clamp(Math.atan2(Math.sin(s.pose.yaw - this.root.rotation.y), Math.cos(s.pose.yaw - this.root.rotation.y)), -delta * .8, delta * .8);
            this.root.rotation.y += turn;
            this.root.rotation.z = s.pose.roll;
            const distance = camera.position.distanceTo(this.position), lod = distance < 650 ? 0 : distance < 2200 ? 1 : 2;
            this.levels.forEach((l, i) => l.visible = i === lod);
            if(this.fortress && s.fortress){
                const exposed=s.fortress.coreHealth>0;
                this.hatchOpen=THREE.MathUtils.damp(this.hatchOpen,exposed?1:0,3,delta);
                const bay=this.fortressBays[lod]!;
                bay.door.rotation.x=this.hatchOpen*2.05;
                bay.interior.visible=bay.machine.visible=this.hatchOpen>.1;
                bay.arms.forEach(arm=>arm.visible=this.hatchOpen>.55);
                const markers=this.fortressMarkers[lod]!;
                markers[0]!.visible=s.fortress.leftHealth>0;
                markers[1]!.visible=s.fortress.rightHealth>0;
                markers[2]!.visible=exposed;
                for (const marker of markers) if (marker.visible)
                    marker.quaternion.copy(this.root.quaternion).invert().multiply(camera.quaternion);
                this.sideGuns[lod]![0]!.yaw.visible=s.fortress.leftHealth>0;
                this.sideGuns[lod]![1]!.yaw.visible=s.fortress.rightHealth>0;
            }
            for (const fan of this.fans[lod]!)
                fan.rotation.z += delta * 8;
            this.guns[lod]!.yaw.rotation.y = s.crossfireGuns?.[0]?.yaw ?? s.gunYaw;
            this.guns[lod]!.pitch.rotation.x = -(s.crossfireGuns?.[0]?.pitch ?? s.gunPitch);
            for (let side = 0; side < (this.sideGuns[lod]?.length ?? 0); side++) {
                const gun = this.sideGuns[lod]![side]!, state = s.crossfireGuns?.[side + 1];
                gun.yaw.rotation.y = transportGunMounts(this.missionId)[side+1]!.yaw + (state?.yaw ?? 0);
                gun.pitch.rotation.x = -(state?.pitch ?? 0);
            }
            const warningGun = s.activeGun ?? 0;
            const warning = !this.final && (s.crossfireGuns?.[warningGun]?.warningUntil ?? s.warningUntil) > s.serverNow;
            if (warning && !this.wasWarning)
                this.onWarning?.();
            this.wasWarning = warning;
            this.warning.visible = warning;
            this.root.updateMatrixWorld(true);
            (warningGun ? this.sideGuns[lod]?.[warningGun - 1]?.muzzle : this.levels[lod]!.getObjectByName('RearGunMuzzle'))?.getWorldPosition(this.warning.position);
            this.warning.scale.setScalar(1 + Math.sin(this.elapsed * 16) * .2);
            if (!this.final && s.health < transportTuning.health * .6 && Math.random() < delta * (s.health < transportTuning.health * .25 ? 16 : 5)) {
                const socket = this.levels[lod]!.getObjectByName(`EngineSmoke_${Math.floor(Math.random() * 4)}`)!;
                const p = socket.getWorldPosition(new THREE.Vector3());
                this.emit(p, 1, 7, 1.2, true);
            }

        }
        for (let i = 0; i < 96; i++) {
            if (this.life[i]! <= 0)
                continue;
            this.life[i] -= delta;
            for (let a = 0; a < 3; a++)
                this.positions[i * 3 + a] += this.velocities[i * 3 + a]! * delta;
            this.velocities[i * 3 + 1] -= delta * 12;
            if (this.life[i]! <= 0)
                this.positions[i * 3 + 1] = 1e8;
        }
        this.particleGeometry.attributes.position!.needsUpdate = true;
        this.particleGeometry.attributes.color!.needsUpdate = true;
    }
    private releaseModels() { const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>(), textures = new Set<THREE.Texture>(); this.root.traverse(o => { if (o instanceof THREE.Mesh) {
        geometries.add(o.geometry);
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
            materials.add(m);
            const map = (m as THREE.MeshStandardMaterial).map;
            if (map)
                textures.add(map);
        }
    } }); geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose()); textures.forEach(t => { t.dispose(); (t.image as ImageBitmap)?.close?.(); }); this.root.clear(); }
    dispose() { if (this.disposed)
        return; this.disposed = true; this.arrival?.dispose();this.arrival=undefined;this.arrivalResolve?.();this.arrivalResolve=undefined;
        this.defeat?.dispose(); this.defeatEnded=true; this.resolveDefeat(); this.scene.remove(this.root, this.warning, this.particles); this.tracers.forEach(({mesh}) => this.scene.remove(mesh)); this.releaseModels(); this.warningGeometry.dispose(); this.warningMaterial.dispose(); this.particleGeometry.dispose(); this.particleMaterial.dispose(); }
}
