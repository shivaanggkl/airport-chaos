export const pursuitWarlord:Readonly<{
 downtown:Readonly<{x:number;z:number;radius:number}>;hitSmokeScale:number;timeoutBlastScale:number;finalSizeScale:number;
 fireball:Readonly<{finalCount:number;scale:number;radius:number;speed:number;spread:number}>;
 motions:readonly string[];roarInterval:number;roarSeconds:number;combatDistance:number;engagementRange:number;roamRadius:number;
 castSeconds:number;shootSeconds:number;releaseSeconds:number;defeatSeconds:number;
 runSeconds:number;runCooldown:number;runDistance:number;
}>;
export function pursuitWarlordDowntownYaw(x:number,z:number):number;
export const finalWarlordDowntown:Readonly<{x:number;z:number}>;
export function finalWarlordDowntownYaw(x:number,z:number):number;
