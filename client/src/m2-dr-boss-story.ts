import type {ImageStoryScene} from './image-story';
import type {ShotDirection} from './image-story-cinematic';
import {audioTimelines} from './audio-registry';

// Effect positions follow the artwork in normalized image coordinates.
const shots = [
  {
    from: [50, 50, 1], to: [49, 49, 1.055],
    details: [
      ['heat', .465, .402, .05], ['heat', .515, .215, .022],
      ['light', .777, .384, .088, .25], ['liquid', .897, .558, .022],
      ['bubbles', .854, .606, .010], ['smoke', .719, .838, .12, .5],
    ],
    trails: [
      {kind: 'energy', points: [[.46, .423], [.429, .445], [.401, .439], [.369, .415]]},
      {kind: 'energy', points: [[.29, .326], [.278, .344], [.278, .375], [.264, .399]], delay: .8},
    ],
  },
  {
    from: [50, 50, 1], to: [53, 46, 1.045],
    details: [
      ['liquid', .662, .133, .033], ['bubbles', .883, .832, .054],
      ['liquid', .884, .799, .042, .35], ['heat', .883, .84, .075],
      ['heat', .591, .491, .052], ['heat', .477, .14, .022],
      ['light', .731, .677, .049, .45],
    ],
    trails: [
      {kind: 'liquid', points: [[.571, .131], [.558, .143], [.549, .159], [.542, .179], [.536, .197]]},
      {kind: 'energy', points: [[.538, .752], [.516, .711], [.496, .702], [.472, .674]], delay: .65},
    ],
  },
  {
    from: [50, 50, 1], to: [52, 48, 1.055],
    details: [
      ['heat', .574, .452, .071], ['heat', .519, .087, .026],
      ['smoke', .110, .921, .12], ['smoke', .864, .889, .12, .3],
      ['sparks', .729, .337, .089, 1.87], ['sparks', .272, .893, .085, 1.87],
      ['debris', .811, .138, .095, 2.15],
    ],
    trails: [
      {kind: 'energy', points: [[.547, .453], [.531, .528], [.491, .507], [.474, .483]]},
      {kind: 'energy', points: [[.50, .522], [.51, .551], [.531, .577], [.539, .632]], delay: .8},
      {kind: 'energy', points: [[.372, .354], [.368, .39], [.357, .407], [.354, .446], [.331, .47]], delay: 1.87},
    ],
  },
  {
    from: [50, 50, 1.025], to: [50, 50, 1],
    details: [
      ['heat', .569, .196, .065], ['heat', .533, .082, .022],
      ['smoke', .258, .927, .145], ['smoke', .787, .936, .135, .5],
      ['debris', .831, .378, .13, 2.13], ['sparks', .834, .486, .1, 2.13],
      ['bubbles', .106, .688, .021], ['liquid', .077, .922, .025],
    ],
    trails: [
      {kind: 'energy', points: [[.54, .256], [.527, .274], [.532, .303], [.555, .33]]},
      {kind: 'energy', points: [[.426, .365], [.445, .388], [.468, .396], [.488, .422], [.493, .458]], delay: .6},
    ],
  },
  {
    from: [50, 50, 1.028], to: [50, 50, 1],
    details: [
      ['heat', .563, .227, .056], ['heat', .553, .046, .02],
      ['smoke', .53, .954, .135, .45], ['debris', .532, .947, .10, .45],
      ['smoke', .156, .874, .14], ['heat', .142, .506, .071, 2.32],
      ['light', .838, .516, .036, 2.32],
    ],
    trails: [
      {kind: 'energy', points: [[.497, .307], [.505, .337], [.518, .36], [.514, .394]], delay: .5},
    ],
    fadeToBlack: false,
  },
] as const satisfies readonly ShotDirection[];

export const M2_DR_BOSS_STORY:readonly ImageStoryScene[]=Object.freeze(
  audioTimelines.M2.scenes.map((scene, index): ImageStoryScene => ({
    src: `/media/stories/m2-dr-boss-return/${index + 1}.jpg`,
    narration: '',
    durationSeconds: scene.seconds,
    direction: {...shots[index]!, cut: 'dissolve', fit: 'contain'},
  })),
);
