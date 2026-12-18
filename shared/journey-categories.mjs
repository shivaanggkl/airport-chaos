import { journeyCatalog } from './journey-mission.mjs';

const catalog = new Map(journeyCatalog.map(slot => [slot.id, slot]));
const id = number => `journey-dallas-${String(number).padStart(2, '0')}`;
const shooting = number => `journey-dallas-sharpshooter-0${number}`;
const bonus = number => `journey-dallas-coin-hunt-0${number}`;
const twinHunters = 'journey-dallas-twin-hunters-01';
const group = (id, label, color, icon, missionIds) => Object.freeze({ id, label, color, icon, missionIds: Object.freeze(missionIds) });

// Gameplay families retain their original indices for flight, combat and map logic.
export const journeyCategories = Object.freeze([
  group('golden-rings', 'GOLDEN RINGS', '#ffd239', 'ring', [id(1), id(3), id(4), id(5), id(6), bonus(1)]),
  group('shooting-targets', 'SHOOTING TARGETS', '#60ef45', 'target', [shooting(1), shooting(2), shooting(3), shooting(4), shooting(5), bonus(2)]),
  group('plane-battles', 'PLANE BATTLES', '#ff683e', 'plane', [id(14), twinHunters, id(16), id(17), id(18), bonus(3)]),
  group('giant-battles', 'GIANT BATTLES', '#b76aff', 'giant', [id(7), id(8), id(10), id(11), id(12), bonus(4)]),
  group('territory-missions', 'TERRITORY MISSIONS', '#35f2e4', 'territory', ['journey-dallas-capture-01', 'journey-dallas-territory-defense-01', 'journey-dallas-capture-three-01', 'journey-dallas-territory-hold-01', 'journey-dallas-territory-domination-01', bonus(5)]),
]);

const skyPlains = buildJourney({
  cityId: 'dallas',
  categories: journeyCategories,
  chapters: [
    group('rookie-pilot', 'ROOKIE PILOT', '#ffd239', 'ring', [id(1), shooting(1), id(3), shooting(2), id(7), bonus(1)]),
    group('rising-star', 'RISING STAR', '#60ef45', 'target', [id(4), id(14), shooting(3), twinHunters, 'journey-dallas-capture-01', bonus(2)]),
    group('skilled-pilot', 'SKILLED PILOT', '#ff683e', 'plane', [id(8), shooting(5), 'journey-dallas-territory-defense-01', shooting(4), id(11), bonus(3)]),
    group('sky-commander', 'SKY COMMANDER', '#b76aff', 'giant', [id(16), 'journey-dallas-capture-three-01', id(5), id(10), id(17), bonus(4)]),
    group('legendary-pilot', 'LEGENDARY PILOT', '#35f2e4', 'territory', ['journey-dallas-territory-hold-01', id(6), id(12), 'journey-dallas-territory-domination-01', id(18), bonus(5)]),
    group('dr-boss', 'DR. BOSS', '#e05dff', 'boss', [id(23), id(19)]),
  ],
  specials: group('special-pursuits', 'SPECIAL MISSIONS', '#ff683e', 'plane', [id(15), 'journey-dallas-ace-intercept-01']),
  specialsAfter: twinHunters,
  bonusIds: [1, 2, 3, 4, 5].map(bonus),
});

function buildJourney({ cityId, categories, chapters, specials, specialsAfter, bonusIds }) {
  const gameplay = new Map(categories.flatMap(category => category.missionIds.map((id, index) =>
    [id, { categoryId: category.id, categoryNumber: index + 1 }])));
  let missionNumber = 0;
  function slots(group, chapterNumber) {
    return group.missionIds.map((id, index) => {
      const special = group === specials;
      const bonus = bonusIds.includes(id);
      // Coin Hunts share one playable definition, but each has its own receipt.
      const missionId = bonus ? bonusIds[0] : id;
      const definition = catalog.get(missionId);
      return Object.freeze({
        id, missionId, groupId: group.id, chapterNumber,
        ...(gameplay.get(id) ?? { categoryId: group.id, categoryNumber: index + 1 }),
        missionNumber: bonus || special ? null : ++missionNumber,
        kind: bonus ? 'bonus' : special ? 'special' : group.id === 'dr-boss' ? 'boss' : 'main',
        unlockAfterId: special ? group.missionIds[index - 1] ?? specialsAfter : undefined,
        title: bonus ? 'Coin Hunt' : definition.title,
        implementation: definition.implementation,
      });
    });
  }
  return Object.freeze({
    cityId, chapters: Object.freeze(chapters), specials,
    required: Object.freeze(chapters.flatMap((group, index) => slots(group, index + 1))),
    optional: Object.freeze(slots(specials, null)),
  });
}

export const releasedJourneys = Object.freeze([skyPlains]);
export const journeyDisplayGroups = skyPlains.chapters;
export const journeySpecialPursuits = skyPlains.specials;
export const journeyCategorySlots = skyPlains.required;
export const journeyPursuitSlots = skyPlains.optional;
const numbered = journeyCategorySlots.filter(slot => slot.missionNumber !== null);
export const journeyMainMissionIds = Object.freeze(numbered.map(slot => slot.id));
export const journeyPlayableMainIds = Object.freeze(numbered.filter(slot => slot.implementation === 'playable').map(slot => slot.id));
const slotById = new Map([...journeyCategorySlots, ...journeyPursuitSlots].map(slot => [slot.id, slot]));
export function journeyCategorySlot(missionId) { return slotById.get(missionId); }
export function categoryMissionAccess(missionId, completed) {
  const slot = slotById.get(missionId);
  if (!slot || slot.implementation !== 'playable') return false;
  if (completed.has(missionId)) return true;
  if (slot.kind === 'special') return completed.has(slot.unlockAfterId);
  // A replay never unlocks a later step across a gap in the required route.
  return journeyCategorySlots.find(step => step.implementation === 'playable' && !completed.has(step.id)) === slot;
}
