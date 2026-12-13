import {scaleDallasPoint} from './dallas-world-scale.mjs';
import {dallasDowntownCenter} from './dallas-skyline.mjs';
import {ashenWarlordModel as model} from './ashen-warlord-model.mjs';
export const finalWarlordDowntown=Object.freeze(scaleDallasPoint(dallasDowntownCenter));
export const pursuitWarlord=Object.freeze({
 motions:Object.freeze(['idle','walk','run','turn','punch','roar','charge','shoot','defeat']),
 downtown:Object.freeze({...scaleDallasPoint({x:-2191,z:-1201}),radius:18000}),
 hitSmokeScale:6,timeoutBlastScale:6,finalSizeScale:2,
 fireball:Object.freeze({finalCount:12,scale:6,radius:144,speed:1800,spread:.24}),
 roarInterval:20,roarSeconds:model.clips.roar.duration,combatDistance:3000,engagementRange:12000,roamRadius:6000,
 castSeconds:model.clips.charge.duration,shootSeconds:model.clips.shoot.duration,releaseSeconds:1.3,
 defeatSeconds:model.clips.defeat.duration+.7,runSeconds:3,runCooldown:10,runDistance:3500,
});

export function pursuitWarlordDowntownYaw(x,z){
 return Math.atan2(pursuitWarlord.downtown.x-x,pursuitWarlord.downtown.z-z);
}

export function finalWarlordDowntownYaw(x,z){
 return Math.atan2(finalWarlordDowntown.x-x,finalWarlordDowntown.z-z);
}
