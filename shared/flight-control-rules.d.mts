export const MOBILE_STICK_X_SMOOTH_SECONDS: number;
export const MOBILE_STICK_Y_SMOOTH_SECONDS: number;
export const COORDINATED_TURN_STRONG_INPUT: number;
export const COORDINATED_BANK_STRONG_TARGET: number;
export const COORDINATED_BANK_CAP: number;
export const MOBILE_BANK_STRONG_TARGET: number;
export const MOBILE_BANK_CAP: number;
export function desktopTurnIntent(turnLeft:boolean,turnRight:boolean):number;
export function normalizedPitchCommand(rawPitchCommand:number,inverted:boolean):number;
export function smoothMobileSteering(current:{x:number;y:number},target:{x:number;y:number},delta:number,responseSeconds?:number|{x:number;y:number}):{x:number;y:number};
export function coordinatedBankTarget(turnInput:number):number;
export function stepCoordinatedBank(currentBank:number,turnInput:number,delta:number,envelope:{rollRate:number;rollInputResponse:number;rollLevelRate?:number}):number;
export function mobileBankTarget(turnInput:number):number;
export function stepMobileBank(currentBank:number,turnInput:number,delta:number,envelope:{rollRate:number;rollInputResponse:number;rollLevelRate?:number}):number;
export function turnFlightVelocity(velocity:{x:number;z:number},headingChange:number):void;
export function throttleSpeedTarget(throttle:number,envelope:{stallSpeed:number;safeLandingSpeed:number;maxSpeed:number}):number;
export function throttleDecelerationResponse(throttle:number,envelope:{airbrakeResponse?:number;inertia:number}):number;
export function throttleTargetDeceleration(airspeed:number,throttle:number,envelope:{stallSpeed:number;safeLandingSpeed:number;maxSpeed:number;airbrakeResponse?:number;inertia:number;cruiseResponse?:number},landingAssistActive?:boolean):number;
export function airborneAirbrakeDeceleration(forwardSpeed:number,strength:number,envelope:{drag:number;maxSpeed:number;airbrakeDrag?:number;inertia:number}):number;
export function airbornePitchTarget(pitchControl:number,envelope:{maxClimbPitch:number;maxDivePitch?:number}):number;
export function airborneLiftFactor(forwardSpeed:number,angleOfAttack:number,throttle:number,stallFactor:number,envelope:{lift:number;takeoffSpeed:number;climbLiftBoost:number}):number;
export function hasRunwayLiftoffLift(speed:number,pitch:number,throttle:number,envelope:{lift:number;takeoffSpeed:number;climbLiftBoost:number}):boolean;

export const cruiseThrottleStops:readonly number[];
export function cruiseThrottleSelection(value:number):number;
export function controlledEngineThrust(speed:number,target:number,available:number,drag:number,response:number):number;

export function stepBoostBlend(current:number,active:boolean,delta:number):number;

export function landingApproachSpeedTarget(throttle:number,envelope:{stallSpeed:number;safeLandingSpeed:number}):number|undefined;

export function runwayPowerScale(throttle:number):number;
export function runwayRotationSpeed(envelope:{takeoffSpeed:number}):number;
