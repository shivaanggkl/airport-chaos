// Application close codes are stable across web and native clients. The wire
// reason is diagnostic only. Only transport failures should reconnect.
export const realtimeClose = Object.freeze({
  replaced: 4001, version: 4002, authExpired: 4003, sessionChanged: 4004,
  journeyUnavailable: 4005, unsupportedMode: 4006, trainingRequired: 4007,
  missionExpired: 4008, trainingExpired: 4009, pausedElsewhere: 4010,
  encounterUnavailable: 4011, trainingEnded: 4012, serverFull: 4013,
});
