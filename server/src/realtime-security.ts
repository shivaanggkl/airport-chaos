// Two cities of legacy discovery IDs (256 x 96 characters each) can expand
// to almost 300 KiB with JSON escapes. Flight packets are only a few hundred bytes.
export const maxRealtimePayload = 384 * 1024;
const maxControlBytes = 4096;

// The client streams poses and aim at 10 Hz each, plus shots and occasional
// controls. Keep the existing 180/s burst allowance without per-packet arrays.
export class RealtimeBudget {
  private until = 0;
  private packets = 0;
  private bytes = 0;

  accept(size: number, now: number): boolean {
    if (now >= this.until) {
      this.until = now + 1000;
      this.packets = 0;
      this.bytes = 0;
    }
    this.bytes += size;
    return ++this.packets <= 180 && this.bytes <= 3 * maxRealtimePayload;
  }
}

const controls = new Set([
  'player', 'analyticsEvent', 'trainingResume', 'tutorialState', 'tutorialStepStatus', 'tutorialRunReset', 'tutorialTargetRequest',
  'airAssaultReady', 'airAssaultSkip', 'airAssaultCrash', 'airAssaultExit',
  'skyDuelRematchReady', 'skyDuelRematchLeave', 'skyDuelBackgrounded', 'skyDuelResultSeen', 'skyDuelReady',
  'skyDuelPresentationReady', 'skyDuelQueue', 'skyDuelPractice', 'skyDuelCancel', 'skyDuelSurrender', 'skyDuelGroundCrash',
  'portalEnter', 'portalCancel', 'portalTransit', 'portalReady', 'portalRecovered', 'portalArrived',
  'journeyCrash',
  'firehawkPromotionRequest', 'startFighterTrial', 'fighterTrialBoundary',
  'purchaseCosmetic', 'equipCosmetic', 'seasonRewardClaim', 'weeklyEventRewardClaim', 'intercityRouteStart',
  'redeemTesterCode', 'missionAccept', 'chaosAction', 'chaosQa',
  'challengeStart', 'challengeGate', 'eventJoin', 'pvpChallengeInvite', 'collision', 'respawn',
]);

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

// The individual handlers check mode, ownership, IDs, physics and timing.
export function validRealtimeMessage(value: unknown, bytes: number): boolean {
  if (!record(value) || typeof value.type !== 'string') return false;
  if (value.type === 'profileImport') return record(value.legacy) &&
    (value.legacy.pilotName === undefined || typeof value.legacy.pilotName === 'string' && value.legacy.pilotName.length <= 256);
  if (value.type === 'profileProgress') return value.progress === undefined || record(value.progress);
  if (bytes > maxControlBytes) return false;
  switch (value.type) {
    case 'state':
      return record(value.position) && record(value.rotation) &&
        (value.boostActive === undefined || typeof value.boostActive === 'boolean') &&
        (value.boostInputMs === undefined || Number.isSafeInteger(value.boostInputMs));
    case 'lock':
      return (value.aimHorizontal === undefined || Number.isFinite(value.aimHorizontal)) &&
        (value.aimVertical === undefined || Number.isFinite(value.aimVertical));
    case 'fire':
      return (value.clientShotId === undefined || typeof value.clientShotId === 'string' && value.clientShotId.length <= 80) &&
        (value.targetId == null || typeof value.targetId === 'string') &&
        (value.transform === undefined || record(value.transform));
    case 'journeyPause': case 'journeyResume': case 'journeyCountdownComplete': case 'transportReady':
      return typeof value.attemptId === 'string';
    case 'purchaseAircraft': case 'equipAircraft':
      return typeof value.aircraftType === 'string';
    case 'pvpChallengeResponse':
      return typeof value.challengeId === 'string' && typeof value.accept === 'boolean';
    case 'missionAbandon':
      return typeof value.expectedAttemptId === 'string';
    case 'landingIntent':
      return typeof value.airportId === 'string' && record(value.telemetry);
    default:
      return controls.has(value.type);
  }
}
