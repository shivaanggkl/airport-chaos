import * as THREE from 'three';

import { captureMissionInstructions, territoryDefenseInstructions, captureThreeInstructions } from './mission-journey-content';

const SINGLE_TERRITORY_OVERVIEW_MS = 10_000;

type CaptureTerritory = Readonly<{
  id?: string;
  displayName: string;
  bounds: Readonly<{ minX: number; maxX: number; minZ: number; maxZ: number }>;
  center: Readonly<{ x: number; z: number }>;
}>;

/** Presentation-only lesson. Never moves the player or changes capture state. */
export class MissionCaptureIntroPath {
  get sweepMs():number {return this.sequence&&!this.sequence.combinedOverview?this.durationMs-500:this.defense?11_500:14_000;}
  get durationMs():number {return this.sequence&&!this.sequence.combinedOverview?Math.max(12_000,5_000+this.sequence.territories.length*2_000):this.defense?12_000:15_000;}
  private readonly radius: number;
  private readonly sequenceFrames: {territory:CaptureTerritory;focus:THREE.Vector3;radius:number}[];
  private readonly overviewFrame?: {focus:THREE.Vector3;radius:number};
  private readonly focus: THREE.Vector3;
  private readonly streamingFocus: THREE.Vector3;
  private readonly overviewDirection = new THREE.Vector3();
  private readonly chaseDirection = new THREE.Vector3();

  constructor(territory: CaptureTerritory, _captureMs: number,
    heightAt: (x: number, z: number) => number, readonly defense?:{player:THREE.Group;invader:THREE.Group},readonly sequence?:{player:THREE.Group;territories:readonly CaptureTerritory[];instructions?:readonly string[];owners?:readonly Readonly<{territoryId:string;name:string}>[];showNeutralOwnership?:boolean;combinedOverview?:boolean}) {
    const { minX, maxX, minZ, maxZ } = territory.bounds;
    const { x, z } = territory.center;
    const ground = heightAt(x, z);
    // Fit the complete territory, not just its western edge, on every viewport.
    this.radius = Math.hypot((maxX - minX) / 2, (maxZ - minZ) / 2, 1_000);
    this.focus = new THREE.Vector3(x, ground + 450, z);
    this.streamingFocus = this.focus.clone();
    this.sequenceFrames=(sequence?.territories??[]).map(territory=>({territory,focus:new THREE.Vector3(territory.center.x,heightAt(territory.center.x,territory.center.z)+450,territory.center.z),
      radius:Math.hypot((territory.bounds.maxX-territory.bounds.minX)/2,(territory.bounds.maxZ-territory.bounds.minZ)/2,1000)}));
    if(sequence?.combinedOverview && sequence.territories.length){
      const minX=Math.min(...sequence.territories.map(t=>t.bounds.minX)),maxX=Math.max(...sequence.territories.map(t=>t.bounds.maxX));
      const minZ=Math.min(...sequence.territories.map(t=>t.bounds.minZ)),maxZ=Math.max(...sequence.territories.map(t=>t.bounds.maxZ));
      const x=(minX+maxX)/2,z=(minZ+maxZ)/2;
      this.overviewFrame={focus:new THREE.Vector3(x,heightAt(x,z)+450,z),radius:Math.hypot((maxX-minX)/2,(maxZ-minZ)/2,1000)};
      if (sequence.combinedOverview) this.streamingFocus.copy(this.overviewFrame.focus);
    }
  }

  private sequenceIndex(elapsed:number):number {
    return Math.max(0,Math.min(this.sequenceFrames.length-1,this.sequenceFrames.length>3?Math.floor((elapsed-3000)/2000):elapsed<6000?0:elapsed<8000?1:2));
  }

  territoryAt(elapsed:number):CaptureTerritory|undefined{return this.sequence?.combinedOverview?undefined:this.sequenceFrames[this.sequenceIndex(elapsed)]?.territory;}

  text(elapsed: number): string {
    if(this.sequence){
      const territory=this.territoryAt(elapsed),owner=this.sequence.owners?.find(owner=>owner.territoryId===territory?.id);
      const ownership=territory&&this.showsTerritory(elapsed)&&(owner||this.sequence.showNeutralOwnership)?`${territory.displayName.toUpperCase()} · ${owner?.name??'UNASSIGNED'}\n`:'';
      return ownership+(this.sequence.instructions??captureThreeInstructions).join('\n');
    }
    if(this.defense)return territoryDefenseInstructions.join('\n');
    return captureMissionInstructions.join('\n');
  }

  showsTerritory(elapsed: number): boolean { return this.sequence&&!this.sequence.combinedOverview?elapsed>=3000&&elapsed<this.durationMs-2000:this.defense?elapsed>=3000&&elapsed<6000:elapsed >= 0 && elapsed < SINGLE_TERRITORY_OVERVIEW_MS; }

  showsCaptureRow(elapsed: number): boolean { return (!this.sequence || this.sequence.combinedOverview === true) && !this.defense && elapsed >= 3_000 && this.showsTerritory(elapsed); }

  demonstrationPercent(elapsed: number): number | undefined {
    if (!this.showsCaptureRow(elapsed)) return undefined;
    return Math.max(45, Math.round(THREE.MathUtils.clamp((elapsed - 6_500) / 3_000, 0, 1) * 100));
  }

  sample(elapsed: number, position: THREE.Vector3, target: THREE.Vector3,
    chasePosition: THREE.Vector3, chaseTarget: THREE.Vector3, aspect = 16 / 9): void {
    if(this.sequence&&!this.sequence.combinedOverview){
      if(elapsed<3000){position.copy(chasePosition);target.copy(this.sequence.player.position);this.streamingFocus.copy(this.sequence.player.position);return;}
      const frame=this.sequenceFrames[this.sequenceIndex(elapsed)]!;
      const halfFov=Math.atan(Math.tan(THREE.MathUtils.degToRad(29))*Math.min(1,Math.max(.5,aspect)));
      const distance=frame.radius/Math.sin(halfFov)*1.28;
      this.shotSequence(position,target,frame.focus,distance);
      const blend=THREE.MathUtils.smoothstep(elapsed,this.durationMs-2000,this.durationMs);position.lerp(chasePosition,blend);target.lerp(chaseTarget,blend);this.streamingFocus.copy(target);return;
    }
    if(this.defense){
      if(elapsed<3000){
        target.copy(this.defense.player.position);position.copy(chasePosition);return;
      }
      if(elapsed>=6000){
        const invader=this.defense.invader;target.copy(invader.position);
        position.set(invader.position.x-800,invader.position.y+250,invader.position.z+1100);
        const blend=THREE.MathUtils.smoothstep(elapsed,9000,12000);
        position.lerp(chasePosition,blend);target.lerp(chaseTarget,blend);return;
      }
    }
    const progress = this.defense ? THREE.MathUtils.smoothstep(elapsed, 2_500, this.sweepMs)
      : THREE.MathUtils.smoothstep(elapsed, 0, SINGLE_TERRITORY_OVERVIEW_MS);
    const verticalHalfFov = THREE.MathUtils.degToRad(58 / 2);
    const limitingHalfFov = Math.atan(Math.tan(verticalHalfFov) * Math.min(1, Math.max(0.5, aspect)));
    const frame = this.sequence?.combinedOverview ? this.overviewFrame : undefined;
    const focus = frame?.focus ?? this.focus;
    const distance = (frame?.radius ?? this.radius) / Math.sin(limitingHalfFov) * 1.28;
    const angle = THREE.MathUtils.lerp(-0.25, 0.15, progress);
    position.set(focus.x + Math.sin(angle) * distance * 0.36,
      focus.y + distance * Math.sqrt(1 - 0.36 ** 2),
      focus.z + Math.cos(angle) * distance * 0.36);
    target.copy(focus);
    if (!this.defense && elapsed >= SINGLE_TERRITORY_OVERVIEW_MS) {
      const blend = THREE.MathUtils.smoothstep(elapsed, SINGLE_TERRITORY_OVERVIEW_MS, this.durationMs);
      this.streamingFocus.copy(focus).lerp(chaseTarget, blend);
      if (blend >= 1) {
        position.copy(chasePosition); target.copy(chaseTarget); return;
      }
      // Ease the camera's direction independently of the shrinking look distance.
      this.overviewDirection.subVectors(target, position);
      this.chaseDirection.subVectors(chaseTarget, chasePosition);
      const lookDistance = THREE.MathUtils.lerp(this.overviewDirection.length(), this.chaseDirection.length(), blend);
      this.overviewDirection.normalize().lerp(this.chaseDirection.normalize(), blend).normalize();
      position.lerp(chasePosition, blend);
      target.copy(position).addScaledVector(this.overviewDirection, lookDistance);
    }
  }

  fov(elapsed: number, chaseFov: number): number {
    if ((!this.sequence || this.sequence.combinedOverview === true) && !this.defense)
      return THREE.MathUtils.lerp(58, chaseFov, THREE.MathUtils.smoothstep(elapsed, SINGLE_TERRITORY_OVERVIEW_MS, this.durationMs));
    return this.showsTerritory(elapsed) ? 58 : chaseFov;
  }

  private shotSequence(position:THREE.Vector3,target:THREE.Vector3,focus:THREE.Vector3,distance:number):void{
    position.set(focus.x-distance*.12,focus.y+distance*.94,focus.z+distance*.32);target.copy(focus);
  }

  streamingPosition(): THREE.Vector3 { return this.streamingFocus; }
}
