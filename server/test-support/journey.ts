import type { DatabaseSync } from 'node:sqlite';
import { journeyCategorySlots } from '../../shared/journey-categories.mjs';

/** Seed only the route leading to this mission, including distinct bonus clears. */
export function seedJourneyPrerequisites(db: DatabaseSync, pilotId: string, missionId: string, completedAt = 1): void {
  const index = journeyCategorySlots.findIndex(slot => slot.id === missionId);
  if (index < 0) throw new Error(`Unknown journey slot: ${missionId}`);
  const insert = db.prepare(`INSERT INTO journey_completions
    (pilot_id,mission_id,first_attempt_id,completed_at,best_time_ms) VALUES (?,?,?,?,1000)
    ON CONFLICT(pilot_id,mission_id) DO NOTHING`);
  for (const slot of journeyCategorySlots.slice(0, index)) {
    insert.run(pilotId, slot.id, `clear:${pilotId}:${slot.id}`, completedAt);
  }
}
