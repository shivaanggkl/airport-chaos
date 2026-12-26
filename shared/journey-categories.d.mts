export type JourneyCategory = Readonly<{
  id: string;
  label: string;
  color: string;
  icon: string;
  missionIds: readonly string[];
}>;
export type JourneyChapter = JourneyCategory & Readonly<{
  icon: 'helmet' | 'star' | 'wings' | 'chevrons' | 'crown' | 'boss';
}>;
export type JourneyCategorySlot = Readonly<{
  id: string;
  missionId: string;
  groupId: string;
  chapterNumber: number;
  categoryId: string;
  categoryNumber: number;
  missionNumber: number | null;
  kind: 'main' | 'bonus' | 'boss';
  title: string;
  implementation: 'playable' | 'placeholder';
}>;
export const releasedJourneys: readonly Readonly<{
  cityId: keyof typeof import('./city-display-names.mjs').cityDisplayNames;
  chapters: readonly JourneyChapter[];
  required: readonly JourneyCategorySlot[];
}>[];
export const journeyCategories: readonly JourneyCategory[];
export const journeyDisplayGroups: readonly JourneyChapter[];
export const journeyCategorySlots: readonly JourneyCategorySlot[];
export const journeyMainMissionIds: readonly string[];
export const journeyPlayableMainIds: readonly string[];
export function journeyCategorySlot(missionId: string): JourneyCategorySlot | undefined;
export function categoryMissionAccess(missionId: string, completed: ReadonlySet<string>): boolean;
