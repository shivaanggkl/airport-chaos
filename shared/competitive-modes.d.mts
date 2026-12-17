export declare const competitiveAircraftType: 'privateJet';
export declare function usesCompetitiveAircraft(modes: {
  skyDuelMode: boolean; soloExploreMode: boolean; airAssaultMode: boolean; tutorialMode: boolean; journeyMode: boolean;
}): boolean;

export declare const competitiveModes: Readonly<{
  skyDuel: Readonly<{
    id: 'skyDuel'; cityId: 'dallas'; playerCount: 2; teamCount: 2;
    entryCredits: 500; prizeCredits: 1000;
    durationMs: 240_000; respawnMs: 3_000; protectionMs: 8_000; winningScore: 3;
  }>;
}>;
