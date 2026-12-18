export type JourneyCategory = Readonly<{
  id: string;
  label: string;
  color: string;
  icon: string;
  missionIds: readonly string[];
}>;
export type JourneyCategorySlot = Readonly<{
  id: string;
  missionId: string;
  groupId: string;
  chapterNumber: number | null;
  unlockAfterId?: string;
  categoryId: string;
  categoryNumber: number;
  missionNumber: number | null;
  kind: 'main' | 'bonus' | 'boss' | 'special';
  title: string;
  implementation: 'playable' | 'placeholder';
}>;
export const releasedJourneys: readonly Readonly<{
  cityId: keyof typeof import('./city-display-names.mjs').cityDisplayNames;
  chapters: readonly JourneyCategory[];
  specials: JourneyCategory;
  required: readonly JourneyCategorySlot[];
  optional: readonly JourneyCategorySlot[];
}>[];
export const journeyCategories: readonly JourneyCategory[];
export const journeyDisplayGroups: readonly JourneyCategory[];
export const journeySpecialPursuits: JourneyCategory;
export const journeyCategorySlots: readonly JourneyCategorySlot[];
export const journeyPursuitSlots: readonly JourneyCategorySlot[];
export const journeyMainMissionIds: readonly string[];
export const journeyPlayableMainIds: readonly string[];
export function journeyCategorySlot(missionId: string): JourneyCategorySlot | undefined;
export function categoryMissionAccess(missionId: string, completed: ReadonlySet<string>): boolean;
