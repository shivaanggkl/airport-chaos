import type { ImageStoryScene } from './image-story';
import type { Framing, ShotDetail, ShotDirection } from './image-story-cinematic';

const path = '/media/stories/m19-dr-boss';
const openingLine = "Today, I will create the world's most powerful energy source!";
export const M19_STORY_AUDIO = path + '/soundtrack.m4a';
const SHOT_SECONDS = 5;
const bookWide: Framing = [52,51,1.07];
const bookClose: Framing = [61,59.5,1.78];
const labMid: Framing = [52,46,1.16];
const reactionMid: Framing = [51,55,1.30];
const transformationMid: Framing = [56,58,1.21];
const skylineWide: Framing = [50,50,1];

function shot(image: string, from: Framing, to: Framing,
  details: readonly ShotDetail[] = [], narration = '', subtitle?: readonly [number, number],
  presentation?: Pick<ShotDirection, 'blackHoldSeconds' | 'cameraBeats' | 'cut' | 'fit'>): ImageStoryScene {
  return { src: `${path}/${image}.jpg`, durationSeconds: SHOT_SECONDS, narration, direction: { from, to, details, subtitle, cut: 'hard', ...presentation } };
}

export const M19_ORIGIN_STORY: readonly ImageStoryScene[] = Object.freeze([
  shot('storyboard-01', [50,49,1], [50,49,1.07], [['light',.50,.47,.18]]),
  shot('storyboard-02', [49.5,50,1.065], [53.5,50.5,1.13],
    [['light',.62,.625,.075],['light',.72,.267,.042,.26],
     ['liquid',.94,.356,.042],['liquid',.598,.512,.02,.18],['liquid',.681,.552,.02,.4]]),
  shot('storyboard-03', bookWide, bookClose,
    [['light',.85,.705,.06],['light',.715,.265,.043,.31],['liquid',.94,.348,.04]],
    '', undefined, { cameraBeats: [[.24,bookWide],[.92,bookClose]] }),
  // Use the underlying artwork for gameplay captures 4–8 and 12.
  shot('1', [50,50,1.02], labMid,
    [['light',.11,.69,.060],['liquid',.045,.20,.034],['light',.93,.20,.055]], openingLine, [4.12,5]),
  shot('1', labMid, [51,40,1.42],
    [['liquid',.67,.305,.024],['light',.93,.20,.055]],
    openingLine, [0,2.96]),
  shot('2', [46,56,1.30], [48,66,1.46],
    [['heat',.48,.85,.075,1.05],['liquid',.485,.815,.037,.62],['light',.11,.70,.06]]),
  shot('3', [45,66,1.40], reactionMid,
    [['heat',.45,.79,.084],['smoke',.451,.49,.079],['bubbles',.45,.84,.043],['sparks',.451,.55,.057,.45]]),
  shot('3', reactionMid, [62,42,1.56],
    [['heat',.45,.79,.084],['smoke',.451,.49,.079],['light',.925,.23,.045]],
    'What is this new formula?', [.16,1.83]),
  shot('storyboard-09', [49,46,1.03], [55,43,1.10],
    [['heat',.65,.50,.082],['liquid',.654,.506,.034],['smoke',.685,.137,.050],['light',.88,.15,.04]],
    'Finally! My greatest invention!', [.18,2.58]),
  shot('storyboard-10', [50,46,1.05], [56,43,1.12],
    [['heat',.65,.51,.082],['liquid',.654,.512,.034],['smoke',.682,.14,.048],['light',.881,.16,.045]]),
  shot('storyboard-11', [52,45,1], [56,44,1.08],
    [['smoke',.607,.405,.085],['heat',.72,.77,.09],['liquid',.72,.757,.042],['light',.945,.29,.045]],
    "What is that smell? I... I can't resist!", [.17,2.94]),
  shot('4', [49,33,1.37], [47,34,1.49],
    [['heat',.425,.268,.070],['liquid',.393,.284,.024,.65],['light',.92,.224,.048]]),
  shot('5', [54,55,1.44], [50,52,1.07],
    [['heat',.53,.56,.105],['heat',.219,.36,.045],['liquid',.22,.353,.018],
     ['smoke',.17,.94,.083,.52],['light',.9,.17,.032]],
    "AAAAHHH! What's happening to me?!", [.72,3.25]),
  shot('6', [70,74,1.42], transformationMid,
    [['heat',.79,.91,.065],['cracks',.79,.94,.09,.50],['smoke',.89,.93,.074,.42]]),
  shot('6', transformationMid, [59,40,1.38],
    [['heat',.55,.58,.102],['sparks',.29,.78,.075,.59],['light',.921,.14,.036]]),
  shot('7', [53,38,1.32], [50,50,1.03],
    [['debris',.68,.08,.18,.04],['smoke',.13,.67,.09,.3],['smoke',.89,.93,.12,.35],
     ['sparks',.32,.85,.11,.42]], '', undefined, { fit: 'contain', blackHoldSeconds: 3 }),
  shot('8', [53,68,1.40], skylineWide,
    [['smoke',.47,.93,.14],['debris',.18,.91,.097,.12],['smoke',.14,.79,.13,.23]], '', undefined, { fit: 'contain' }),
  shot('8', skylineWide, skylineWide,
    [['smoke',.47,.93,.14],['smoke',.14,.79,.13],['light',.836,.50,.035]], '', undefined, { fit: 'contain' }),
  shot('citywide-alert', [50,50,1], [51,50,1.045],
    [['alarm',.240,.484,.123],['radar',.485,.767,.044,.12],['heat',.691,.795,.116,.20],
     ['heat',.627,.207,.079,.33]], '', undefined, { fit: 'contain' }),
]);
