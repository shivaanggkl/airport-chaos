// Competitive pilots keep their own models and paint. Only the handling and
// weapon profile use this type, chosen once for the entire flight.
export const competitiveAircraftType = 'privateJet';

export function usesCompetitiveAircraft({ skyDuelMode, soloExploreMode, airAssaultMode, tutorialMode, journeyMode }) {
  return skyDuelMode || !(soloExploreMode || airAssaultMode || tutorialMode || journeyMode);
}

export const competitiveModes = Object.freeze({
  skyDuel: Object.freeze({
    id: 'skyDuel', cityId: 'dallas', playerCount: 2, teamCount: 2,
    entryCredits: 500, prizeCredits: 1000,
    durationMs: 240_000, respawnMs: 3_000, protectionMs: 8_000, winningScore: 3,
  }),
});
