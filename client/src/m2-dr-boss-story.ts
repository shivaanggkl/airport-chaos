import type {ImageStoryScene} from './image-story';
import {audioTimelines} from './audio-registry';
export const M2_DR_BOSS_STORY:readonly ImageStoryScene[]=Object.freeze([
  {src:'/media/stories/m2-dr-boss-return/1.jpg',narration:'Defeated, Dr. Boss returned to his lab.'},
  {src:'/media/stories/m2-dr-boss-return/2.jpg',narration:'He drank more of the strange liquid.'},
  {src:'/media/stories/m2-dr-boss-return/3.jpg',narration:'Power surged through his body.'},
  {src:'/media/stories/m2-dr-boss-return/4.jpg',narration:'He became stronger than ever.'},
  {src:'/media/stories/m2-dr-boss-return/5.jpg',narration:'Dr. Boss returned to Dallas to destroy the city.'},
].map((scene, index) => ({ ...scene, durationSeconds: audioTimelines.M2.scenes[index]!.seconds })));
