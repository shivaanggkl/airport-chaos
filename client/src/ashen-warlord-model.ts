import {M24_INTRO,m24IntroMotion,m24Travel} from './m24-intro';
import {m23IntroMotion,m23Travel} from './m23-intro';
import {m22IntroMotion} from './m22-intro';
import {M21_INTRO,m21IntroMotion} from './m21-intro';
import {m20IntroMotion} from './m20-intro';
import {M19_INTRO,m19WalkDistance} from './m19-intro';
import type {ObstacleBounds} from './world';
import {pursuitWarlord,pursuitWarlordDowntownYaw} from '../../shared/pursuit-warlord.mjs';
import {huntingWarlord} from '../../shared/hunting-warlord.mjs';
import {strikingWarlord} from '../../shared/striking-warlord.mjs';
import {MonsterVictory,M1_VICTORY,M1_VICTORY_SECONDS,MONSTER_VICTORY_SECONDS} from './monster-victory';
import * as THREE from 'three';
import {M19_TIMEOUT,M2_TIMEOUT} from './monster-timeout';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { ashenWarlordModel as model } from '../../shared/ashen-warlord-model.mjs';
import type { TitanPresentation } from '../../shared/titan-pose.mjs';
import{applyTitanJointAim,titanLocomotionNode}from '../../shared/titan-animation.mjs';
import type { AuthoredAnimation } from '../../shared/titan-animation.mjs';
let cached: Promise<GLTF> | undefined;
const load = () => cached ??= new GLTFLoader().loadAsync(model.url).catch(error => { cached = undefined; throw error; });
const motionKeys=['idle','run','turn','punch','shoot','hit'] as const;
const motionNames=new Set(motionKeys.map(key=>model.clips[key]!.name));
const loops=new Map(['idle','walk','run','turn'].map(key=>[model.clips[key]!.name,model.clips[key]!.duration]));
/** Interpolate through the loop seam, never rewind the entire authored gait. */
export function mixAshenClipTime(clip:string,from:number,to:number,weight:number):number{const duration=loops.get(clip);if(!duration)return from+(to-from)*weight;const delta=((to-from+duration/2)%duration+duration)%duration-duration/2;return((from+delta*weight)%duration+duration)%duration;}

/** Supplied 65-bone Mixamo skeleton, authored clip playback and normal cross-fades. No procedural replacement rig. */
export class AshenWarlordModel {
    readonly root = new THREE.Group();
    readonly ready: Promise<void>;
    groundAt?: (x: number, z: number) => number;
    onFootContact?: (p: THREE.Vector3) => void;
    onLanding?: (p: THREE.Vector3) => void;
    private instance?: THREE.Group;
    private mesh?: THREE.SkinnedMesh;
    private mixer?: THREE.AnimationMixer;
    private aimBones:{node:number;bone:THREE.Object3D;base:THREE.Quaternion}[]=[];
    private aimInput=new Float64Array(4);
    private aimOutput=new Float64Array(4);
    private actions = new Map<string, THREE.AnimationAction>();
    private materials: THREE.MeshStandardMaterial[] = [];
    private frame: TitanPresentation | null = null;
    private disposed = false;
    private ending: 'defeat' | 'timeout' | null = null;
    private endingTime = 0;
    private endingFrom?:AuthoredAnimation;
    private victory?:MonsterVictory;
    private fallback = 'idle';
    private clock = 0;
    private introTime: number | null = null;
    private strikingIntro?:{returnPosition?:THREE.Vector3;position:THREE.Vector3;yaw:number;walk?:{startTime:number;distance:number;yaw:number;showdown:boolean;pursuit:boolean;final:boolean};last?:AuthoredAnimation;previous?:AuthoredAnimation;transitionAt:number};
    prepareStrikingIntro():void {
        if(!this.striking||this.hunting||this.frame||this.strikingIntro)return;
        this.strikingIntro={position:this.root.position.clone(),yaw:this.root.rotation.y,transitionAt:0};
        this.introTime=0;this.applyStrikingIntro(0);
    }
    prepareHuntingIntro(obstacles:readonly ObstacleBounds[],showdown=false,pursuit=false,final=false):void {
        if(!this.hunting||this.pursuit!==pursuit||this.frame||this.strikingIntro)return;
        if(final){this.prepareFinalIntro(obstacles);return;}
        const position=this.root.position.clone(),yaw=this.root.rotation.y,clip=model.clips.walk!;
        const nearby=obstacles.filter(o=>Math.hypot(o.x-position.x,o.z-position.z)<this.height*(pursuit?6:2)+Math.hypot(o.halfX,o.halfZ));
        const directions=pursuit?[pursuitWarlordDowntownYaw(position.x,position.z)]
            :this.height>model.height?[Math.PI/2,0,Math.PI,-Math.PI/2,Math.PI/4,-Math.PI/4]:[Math.PI/2];
        // A larger body needs a wider clear approach; cinematic placement never moves the server actor.
        const endpoints=[position];
        if(this.height>model.height)for(const distance of [4000,8000])for(const angle of directions)
            endpoints.push(new THREE.Vector3(position.x+Math.sin(angle)*distance,position.y,position.z+Math.cos(angle)*distance));
        for(const endpoint of endpoints)for(const direction of directions)for(const phase of [0,.5,.75]){
            this.strikingIntro={position:endpoint,returnPosition:position,yaw,walk:{startTime:clip.duration*phase,distance:this.height/model.height*(pursuit?(final?m24Travel(7,clip.duration*phase):m23Travel(7,clip.duration*phase)):m19WalkDistance(clip.duration)-m19WalkDistance(clip.duration*phase)),yaw:direction,showdown,pursuit,final},transitionAt:0};
            let clear=true;
            for(let step=0;step<=(final?192:128)&&clear;step++){this.applyStrikingIntro(step/8);if(this.introPoseObstructed(nearby))clear=false;}
            if(clear){this.strikingIntro.last=undefined;this.strikingIntro.previous=undefined;this.strikingIntro.transitionAt=0;this.introTime=0;this.applyStrikingIntro(0);this.grounded=[false,false];return;}
        }
        this.setIntroTime(null);throw Error(`${final?'M24':pursuit?'M23':showdown?'M22':'M21'} cinematic approach is obstructed`);
    }
    private prepareFinalIntro(obstacles:readonly ObstacleBounds[]):void {
        const saved=this.root.position.clone(),yaw=this.root.rotation.y,city=M2_TIMEOUT.downtown;
        const outward=Math.atan2(saved.x-city.x,saved.z-city.z),clip=model.clips.walk!;
        // Every candidate approaches the skyline head-on; never choose a clear path away from town.
        for(const radius of M24_INTRO.firingDistances)for(const angle of [0,-.25,.25,-.5,.5,-.8,.8])for(const phase of [0,.5,.75]){
            const heading=outward+angle,position=new THREE.Vector3(city.x+Math.sin(heading)*radius,saved.y,city.z+Math.cos(heading)*radius);
            position.y=this.groundAt?.(position.x,position.z)??saved.y;
            const direction=Math.atan2(city.x-position.x,city.z-position.z);
            const nearby=obstacles.filter(o=>Math.hypot(o.x-position.x,o.z-position.z)<this.height*6+Math.hypot(o.halfX,o.halfZ));
            this.strikingIntro={position,returnPosition:saved,yaw,walk:{startTime:clip.duration*phase,distance:this.height/model.height*m24Travel(M24_INTRO.runEnd,clip.duration*phase),yaw:direction,showdown:false,pursuit:true,final:true},transitionAt:0};
            let clear=true;
            for(let step=0;step<=192&&clear;step++){this.applyStrikingIntro(step/8);if(this.introPoseObstructed(nearby))clear=false;}
            if(clear){this.strikingIntro.last=undefined;this.strikingIntro.previous=undefined;this.strikingIntro.transitionAt=0;this.introTime=0;this.applyStrikingIntro(0);this.grounded=[false,false];return;}
        }
        this.setIntroTime(null);throw Error('M24 downtown approach is obstructed');
    }
    private introPoseObstructed(obstacles:readonly ObstacleBounds[]):boolean {
        const center=this.temp;
        for(const region of this.introRegions){
            center.copy(region.offset).applyMatrix4(region.node.matrixWorld);
            const e=region.node.matrixWorld.elements,r=region.radii;
            const x=Math.abs(e[0]!)*r.x+Math.abs(e[4]!)*r.y+Math.abs(e[8]!)*r.z+8;
            const y=Math.abs(e[1]!)*r.x+Math.abs(e[5]!)*r.y+Math.abs(e[9]!)*r.z+8;
            const z=Math.abs(e[2]!)*r.x+Math.abs(e[6]!)*r.y+Math.abs(e[10]!)*r.z+8;
            if(obstacles.some(o=>center.x+x>o.x-o.halfX&&center.x-x<o.x+o.halfX&&center.z+z>o.z-o.halfZ&&center.z-z<o.z+o.halfZ&&center.y-y<(o.baseY??0)+o.height&&center.y+y>(o.baseY??0)))return true;
        }
        return false;
    }
    private applyStrikingIntro(seconds:number):void {
        const intro=this.strikingIntro!,motion=intro.walk?(intro.walk.final?m24IntroMotion(seconds,intro.walk.startTime):intro.walk.pursuit?m23IntroMotion(seconds,intro.walk.startTime):intro.walk.showdown?m22IntroMotion(seconds,intro.walk.startTime):m21IntroMotion(seconds,intro.walk.startTime)):m20IntroMotion(seconds),clip=model.clips[motion.key]!;
        this.root.position.copy(intro.position);this.root.position.y+=motion.height;
        this.root.rotation.y=intro.yaw+motion.yawOffset;
        if(intro.walk){
            const walkMotion=motion as ReturnType<typeof m21IntroMotion>;
            const remaining=intro.walk.distance-this.height/model.height*(intro.walk.pursuit?(intro.walk.final?m24Travel(seconds,intro.walk.startTime):m23Travel(seconds,intro.walk.startTime)):m19WalkDistance(walkMotion.walkTime)-m19WalkDistance(intro.walk.startTime));
            this.root.position.set(intro.position.x-Math.sin(intro.walk.yaw)*remaining,intro.position.y,intro.position.z-Math.cos(intro.walk.yaw)*remaining);
            this.root.position.y=this.groundAt?.(this.root.position.x,this.root.position.z)??intro.position.y;
            this.root.rotation.y=intro.walk.yaw+motion.yawOffset;
        }
        const pose:AuthoredAnimation={clip:clip.name,time:motion.time,blend:1,offsetY:0};
        if(intro.walk){const look=(motion as ReturnType<typeof m21IntroMotion>).lookUp,yaw='lookYaw' in motion&&typeof motion.lookYaw==='number'?motion.lookYaw:0;pose.aim=[{node:model.boneNodes.neck!,yaw:yaw*.4,pitch:-.12*look},{node:model.boneNodes.head!,yaw:yaw*.6,pitch:-.22*look}];}
        if(intro.last&&intro.last.clip!==pose.clip){intro.previous={...intro.last};intro.transitionAt=seconds;}
        const transition=seconds-intro.transitionAt;
        if(intro.previous&&transition<.18){pose.previousClip=intro.previous.clip;pose.previousTime=Math.min(this.actions.get(intro.previous.clip)!.getClip().duration,intro.previous.time+transition);pose.blend=transition/.18;}
        this.apply(pose);this.groundIntroPose(motion.height);intro.last=pose;
    }
    private arrivalIntro?:{position:THREE.Vector3;yaw:number;walkYaw:number;startTime:number;distance:number};
    private readonly introRegions:{node:THREE.Object3D;offset:THREE.Vector3;radii:THREE.Vector3}[]=[];
    setIntroTime(seconds: number | null): void {
        this.introTime=seconds;
        if(seconds===null&&this.strikingIntro){
            const saved=this.strikingIntro;this.strikingIntro=undefined;
            this.root.position.copy(saved.returnPosition??saved.position);this.root.rotation.y=saved.yaw;
            this.apply({clip:model.clips.idle!.name,time:0,blend:1,offsetY:0});this.groundIntroPose();
        }
        if(seconds===null&&this.arrivalIntro){
            const saved=this.arrivalIntro;
            this.root.position.copy(saved.position);this.root.rotation.y=saved.yaw;this.root.visible=true;
            this.arrivalIntro=undefined;
            this.apply({clip:model.clips.idle!.name,time:0,blend:1,offsetY:0});
            this.groundIntroPose();
        }
    }
    /** Verify the authored approach once, before showing it; no authoritative entity is moved. */
    prepareArrivalIntro(obstacles:readonly ObstacleBounds[]):void {
        if(!this.stationary||this.frame||this.arrivalIntro)return;
        const position=this.root.position.clone(),yaw=this.root.rotation.y,clip=model.clips.walk!;
        // Approach east along the existing open west-Trinity corridor into downtown.
        const walkYaw=Math.PI/2;
        const nearby=obstacles.filter(o=>Math.hypot(o.x-position.x,o.z-position.z)<this.height*2+Math.hypot(o.halfX,o.halfZ));
        // Prefer a slow full step; shorten to its final planted portion if scenery requires it.
        for(const phase of [0,.5,.75]){
            this.arrivalIntro={position,yaw,walkYaw,startTime:clip.duration*phase,distance:m19WalkDistance(clip.duration)-m19WalkDistance(clip.duration*phase)};
            let clear=true;
            for(let step=0;step<=48&&clear;step++){
                this.applyArrivalIntro(M19_INTRO.reveal+(M19_INTRO.walkEnd-M19_INTRO.reveal)*step/48);
                if(this.introPoseObstructed(nearby)){clear=false;break;}
            }
            if(clear){this.introTime=0;this.applyArrivalIntro(0);this.grounded=[false,false];return;}
        }
        this.setIntroTime(null);
        throw Error('M19 cinematic approach is obstructed');
    }
    private groundIntroPose(clearance=0):void {
        if(!this.mesh||!this.instance)return;
        let lift=-Infinity;
        for(const point of model.support){this.mesh.getVertexPosition(point.index!,this.temp);this.mesh.localToWorld(this.temp);lift=Math.max(lift,(this.groundAt?.(this.temp.x,this.temp.z)??(this.root.position.y-clearance))+clearance-this.temp.y);}
        this.instance.position.y+=lift;this.root.updateMatrixWorld(true);this.mesh.skeleton.update();
    }
    private applyArrivalIntro(seconds:number):void {
        const intro=this.arrivalIntro!,walk=model.clips.walk!,roar=model.clips.roar!,idle=model.clips.idle!;
        this.root.visible=seconds>=M19_INTRO.reveal;
        const progress=THREE.MathUtils.smoothstep(seconds,M19_INTRO.reveal,M19_INTRO.walkEnd);
        const walkTime=THREE.MathUtils.lerp(intro.startTime,walk.duration,progress);
        const remaining=intro.distance-(m19WalkDistance(walkTime)-m19WalkDistance(intro.startTime));
        this.root.position.set(intro.position.x-Math.sin(intro.walkYaw)*remaining,intro.position.y,intro.position.z-Math.cos(intro.walkYaw)*remaining);
        this.root.position.y=this.groundAt?.(this.root.position.x,this.root.position.z)??intro.position.y;
        this.root.rotation.y=intro.walkYaw;
        const local=seconds-M19_INTRO.walkEnd;
        if(seconds<M19_INTRO.reveal)this.apply({clip:idle.name,time:seconds%idle.duration,blend:1,offsetY:0});
        else if(local<0)this.apply({clip:walk.name,time:walkTime,blend:1,offsetY:0});
        else if(local<roar.duration)this.apply({clip:roar.name,time:local,previousClip:local<.2?walk.name:idle.name,previousTime:local<.2?walk.duration:seconds%idle.duration,blend:Math.min(1,local/.2,(roar.duration-local)/.2),offsetY:0});
        else this.apply({clip:idle.name,time:seconds%idle.duration,blend:1,offsetY:0});
        this.groundIntroPose();
    }
    private flash = 0;
    private grounded = [true, true];
    private footAt = [-10, -10];
    private temp = new THREE.Vector3();
    private core = new THREE.Vector3();
    constructor(source?: Promise<GLTF>,private readonly stationary=false,private readonly striking=false,private readonly hunting=false,private readonly pursuit=false,originalCombat=false,readonly height=model.height) { this.ready = (source ?? load()).then(g => { if (this.disposed)
        return; const object = cloneSkeleton(g.scene) as THREE.Group; object.name = 'ashen-warlord-supplied-mixamo'; object.scale.setScalar(this.height); this.instance = object; this.root.add(object); object.traverse(o => { if (o instanceof THREE.SkinnedMesh) {
        this.mesh = o;
        o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .55, 0), 1.8);
        const clone = (m: THREE.Material) => { const copy = (m as THREE.MeshStandardMaterial).clone(); this.materials.push(copy); return copy; };
        o.material = Array.isArray(o.material) ? o.material.map(clone) : clone(o.material);
    } }); this.mixer = new THREE.AnimationMixer(object); for (const clip of g.animations) {
        // Walk and Shoot are cinematic-only for M19; combat retains its four approved motions.
        if(!(originalCombat&&motionNames.has(clip.name))&&!(this.stationary&&clip.name===model.clips.walk!.name)&&clip.name!==model.clips.shoot!.name&&!((this.stationary||this.striking)?(this.striking?(this.pursuit?pursuitWarlord:this.hunting?huntingWarlord:strikingWarlord).motions:['idle','punch','roar','defeat']).map(key=>model.clips[key]!.name).includes(clip.name):motionNames.has(clip.name)))continue;
        if((this.stationary||this.striking)&&![model.clips.idle!.name,model.clips.turn!.name,...(this.stationary?[model.clips.walk!.name]:[]),...(this.hunting?[model.clips.walk!.name]:[]),...(this.pursuit?[model.clips.run!.name]:[])].includes(clip.name)){const action=this.mixer.clipAction(clip);action.setLoop(THREE.LoopOnce,1);action.clampWhenFinished=true;}
        const action = this.mixer.clipAction(clip);
        action.play();
        action.enabled = false;
        this.actions.set(clip.name, action);
        const lower=(track:THREE.KeyframeTrack)=>titanLocomotionNode(track.name)||/Hips\.(position|quaternion)$/.test(track.name);
        for(const [suffix,tracks]of [['#upper',clip.tracks.filter(t=>!lower(t))],['#lower',clip.tracks.filter(lower)]]as const){const variant=new THREE.AnimationClip(clip.name+suffix,clip.duration,[...tracks]);const a=this.mixer.clipAction(variant);a.play();a.enabled=false;this.actions.set(variant.name,a);}
    }
    if(this.stationary||this.hunting)for(const region of model.regions){const name=g.parser.json.nodes[region.node].name.replace(/:/g,'');const node=object.getObjectByName(name);if(!node)throw Error('Missing cinematic collision bone '+name);this.introRegions.push({node,offset:new THREE.Vector3().fromArray(region.offset),radii:new THREE.Vector3().fromArray(region.radii)});}
    for(const key of['neck','head']){const bone=object.getObjectByName(model.bones[key]!);if(bone)this.aimBones.push({node:model.boneNodes[key]!,bone,base:bone.quaternion.clone()});}
    for (const c of (this.striking?(this.pursuit?pursuitWarlord:this.hunting?huntingWarlord:strikingWarlord).motions:this.stationary?['idle','punch','roar','defeat','walk']:motionKeys).map(key=>model.clips[key]!))
        if (!this.actions.has(c.name))
            throw Error('Missing supplied clip ' + c.name); this.apply({ clip: model.clips.idle!.name, time: 0, blend: 1, offsetY: 0 }); }); }
    setTitanPose(frame: TitanPresentation): void { this.frame = frame; }
    setMotion(x: number, z: number, yaw: number, _phase: number, _aimYaw: number, _aimPitch: number): void { if (!this.frame)
        this.fallback = Math.hypot(x, z) > .5 ? 'run' : Math.abs(yaw) > .015 ? 'turn' : 'idle'; }
    setJumpProgress(_progress: number | null): void { /* Ground-only M19; retained model interface. */ }
    setHandSwipe(swipe: {
        side: 'left' | 'right';
        target: {
            x: number;
            y: number;
            z: number;
        };
        progress: number;
    } | null): void { if (!this.frame && swipe)
        this.fallback = 'punch'; }
    windup(): void { if (!this.frame) {
        this.fallback = 'idle';
        this.clock = 0;
    } }
    release(): void { if (!this.frame) {
        this.fallback = 'shoot';
        this.clock = 0;
    } }
    recover(): void { if (!this.frame) {
        this.fallback = 'idle';
        this.clock = 0;
    } }
    hit(): void { this.flash = .2; }
    finish(kind: 'defeat' | 'timeout'): void { if (this.ending)
        return; this.endingFrom=this.frame?.animation?{...this.frame.animation}:undefined; this.ending = kind; this.endingTime = 0; if(kind==='defeat'&&!this.stationary&&!this.striking)this.root.visible=false; }
    beginVictory(scene:THREE.Scene,m1=false):void{
        if(this.victory)return;
        this.victory=new MonsterVictory(scene,m1?M1_VICTORY:undefined);for(const material of this.materials)this.victory.attach(material);
    }
    mouthPosition(out: THREE.Vector3): boolean { const p = this.frame?.limbs.mouth; if (p) {
        out.set(p.x, p.y, p.z);
        return true;
    } return false; }
    corePosition(out: THREE.Vector3): boolean { if (!this.mesh)
        return false; out.set(0, 0, 0); for (const v of model.coreSupport) {
        this.mesh.getVertexPosition(v.index!, this.temp);
        this.mesh.localToWorld(this.temp);
        out.addScaledVector(this.temp, 1 / model.coreSupport.length);
    } return true; }
    handPosition(side: 'left' | 'right', out: THREE.Vector3): boolean { if (!this.mesh)
        return false; out.set(0, 0, 0); const points = model.handSupport[side]!; for (const v of points) {
        this.mesh.getVertexPosition(v.index!, this.temp);
        this.mesh.localToWorld(this.temp);
        out.addScaledVector(this.temp, 1 / points.length);
    } return true; }
    private apply(a: AuthoredAnimation): void { if (!this.mixer || !this.instance)
        return; for(const b of this.aimBones)b.bone.quaternion.copy(b.base);
        for (const action of this.actions.values()) {
        action.enabled = false;
        action.setEffectiveWeight(0);
    } const suffix=a.locomotion?'#upper':'';
        const current = this.actions.get(a.clip+suffix); if (!current)
        throw Error('Unknown authored clip ' + a.clip); current.enabled = true; current.time = a.time; current.setEffectiveWeight(a.previousClip ? Math.max(0, Math.min(1, a.blend)) : 1); if (a.previousClip && a.blend < 1) {
        const old = this.actions.get(a.previousClip+suffix);
        if (old) {
            old.enabled = true;
            old.time = a.previousTime ?? 0;
            old.setEffectiveWeight(1 - a.blend);
        }
    }
    if(a.locomotion){const lower=this.actions.get(a.locomotion.clip+'#lower');if(lower){lower.enabled=true;lower.time=a.locomotion.time;lower.setEffectiveWeight(1);}}
    this.mixer.update(0);
    for(const b of this.aimBones){b.base.copy(b.bone.quaternion);const aim=a.aim?.find(x=>x.node===b.node);if(aim){b.bone.quaternion.toArray(this.aimInput);applyTitanJointAim(this.aimInput,aim.yaw,aim.pitch,this.aimOutput);b.bone.quaternion.fromArray(this.aimOutput);}}
    this.instance.position.y = a.offsetY * this.height; this.root.updateMatrixWorld(true); this.mesh?.skeleton.update(); }
    update(dt: number, _distance: number, _hitPulse: number): void {
        if (!this.instance || this.disposed)
            return;
        this.clock += dt;
        this.flash = Math.max(0, this.flash - dt);
        let a = this.frame?.animation;
        if (this.ending) {
            this.endingTime += dt;
            if((this.stationary||this.striking)&&this.ending==='defeat'){
                const clip=model.clips.defeat!;
                const timing=this.victory?.timing;
                const t=Math.min(this.endingTime,timing?timing.blastAt+timing.blastSeconds:clip.duration);
                this.apply({clip:clip.name,time:t,previousClip:this.endingFrom?.clip??model.clips.idle!.name,previousTime:this.endingFrom?.time??this.clock%model.clips.idle!.duration,blend:Math.min(1,this.endingTime/.2),offsetY:0});
                if(this.mesh){
                    let low=Infinity;
                    for(const point of model.support){this.mesh.getVertexPosition(point.index!,this.temp);this.mesh.localToWorld(this.temp);low=Math.min(low,this.temp.y);}
                    this.instance.position.y+=this.root.position.y-low;this.root.updateMatrixWorld(true);
                }
                if(this.ending==='defeat'){
                    if(this.victory&&this.mesh){
                        this.victory.update(this.endingTime,this.mesh,this.root);
                        if(this.endingTime>=(timing===M1_VICTORY?M1_VICTORY_SECONDS:MONSTER_VICTORY_SECONDS))this.root.visible=false;
                    }else{
                        const opacity=1-Math.max(0,Math.min(1,(this.endingTime-clip.duration)/.7));
                        for(const material of this.materials){material.transparent=opacity<1;material.opacity=opacity;}
                        if(this.endingTime>=clip.duration+.7)this.root.visible=false;
                    }
                }
            }else{
            const firing=this.ending==='timeout'&&this.endingTime>=M19_TIMEOUT.shootAt&&this.endingTime<M19_TIMEOUT.shootAt+3.1;
            const clip = firing?model.clips.shoot!:model.clips.idle!;
            const t=this.endingTime-M19_TIMEOUT.shootAt;
            const blend=firing?Math.min(1,t/.2,(3.1-t)/.25):1;
            this.apply({clip:clip.name,time:firing?t:this.endingTime%clip.duration,previousClip:firing?model.clips.idle!.name:undefined,previousTime:this.endingTime%model.clips.idle!.duration,blend,offsetY:0});
        }
        }
        else if(this.strikingIntro&&this.introTime!==null&&!this.frame)this.applyStrikingIntro(this.introTime);
        else if(this.arrivalIntro&&this.introTime!==null&&!this.frame)this.applyArrivalIntro(this.introTime);
        else if((this.stationary||this.striking)&&this.introTime!==null&&!this.frame){
            const t=this.introTime,clip=model.clips.roar!,local=t-.45;
            const roaring=local>=0&&local<clip.duration;
            this.apply(roaring?{clip:clip.name,time:local,previousClip:model.clips.idle!.name,previousTime:t%model.clips.idle!.duration,blend:Math.min(1,local/.2,(clip.duration-local)/.2),offsetY:0}:{clip:model.clips.idle!.name,time:t%model.clips.idle!.duration,blend:1,offsetY:0});
        }
        else if (this.introTime !== null && !this.frame) {
            // Two full authored strikes, with a short idle lead-in and recovery.
            const t=this.introTime, punch=model.clips.punch!, idle=model.clips.idle!;
            const strike=t>=.45&&t<4.95;
            const local=(t-.45)%punch.duration;
            const blend=strike?Math.min(1,local/.2,(punch.duration-local)/.2):0;
            this.apply(strike?{clip:punch.name,time:Math.max(0,local),previousClip:idle.name,previousTime:t%idle.duration,blend,offsetY:0}:{clip:idle.name,time:t%idle.duration,blend:1,offsetY:0});
        }
        else if (a)
            this.apply(a);
        else {
            const clip = model.clips[this.fallback]!;
            this.apply({ clip: clip.name, time: this.clock % clip.duration, blend: 1, offsetY: 0 });
        }
        for (const m of this.materials) {
            m.emissiveIntensity = 1 + this.flash * .6;
        }
        if(this.introTime!==null&&this.instance&&((this.arrivalIntro&&this.introTime>=M19_INTRO.reveal&&this.introTime<M19_INTRO.walkEnd)||(this.strikingIntro?.walk&&this.introTime>=M21_INTRO.walkStart&&this.introTime<(this.strikingIntro.walk.pursuit?7:4))))
            for(const [i,key] of ['foot-left','foot-right'].entries()){
                this.instance.getObjectByName(model.bones[key]!)!.getWorldPosition(this.temp);
                const low=this.temp.y-(this.groundAt?.(this.temp.x,this.temp.z)??this.root.position.y)<this.height*.09;
                if(low&&!this.grounded[i]&&this.clock-this.footAt[i]!>.3){this.footAt[i]=this.clock;this.onFootContact?.(this.temp);}
                this.grounded[i]=low;
            }
        if (this.frame && Math.hypot(this.frame.velocity.x, this.frame.velocity.z) > 1)
            for (const [i, key] of ['foot-left', 'foot-right'].entries()) {
                const p = this.frame.feet[key];
                if (!p)
                    continue;
                const low = p.y - (this.groundAt?.(p.x, p.z) ?? this.root.position.y) < 100;
                if (low && !this.grounded[i] && this.clock - this.footAt[i]! > .3) {
                    this.footAt[i] = this.clock;
                    this.temp.set(p.x, p.y, p.z);
                    this.onFootContact?.(this.temp);
                }
                this.grounded[i] = low;
            }
    }
    dispose(): void { if (this.disposed)
        return; this.setIntroTime(null);this.introRegions.length=0; this.disposed = true; this.victory?.dispose(); this.victory=undefined; this.mixer?.stopAllAction(); if (this.instance)
        this.mixer?.uncacheRoot(this.instance); for (const m of this.materials)
        m.dispose(); this.root.clear(); this.frame = null; }
}
