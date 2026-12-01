import type {ImageStoryScene} from './image-story';
import {audioTimelines} from './audio-registry';
export const M19_ORIGIN_STORY:readonly ImageStoryScene[]=Object.freeze([
  {src:'/media/stories/m19-dr-boss/1.jpg',narration:'One day, a scientist named Dr. Boss was working on a secret experiment in Dallas.'},
  {src:'/media/stories/m19-dr-boss/2.jpg',narration:'Dr. Boss mixed two strange liquids together.'},
  {src:'/media/stories/m19-dr-boss/3.jpg',narration:'Suddenly, the mixture turned red and started bubbling!'},
  {src:'/media/stories/m19-dr-boss/4.jpg',narration:"The liquid smelled so good that Dr. Boss couldn't resist taking a sip!"},
  {src:'/media/stories/m19-dr-boss/5.jpg',narration:'His stomach started hurting badly, and he fell to the ground.'},
  {src:'/media/stories/m19-dr-boss/6.jpg',narration:'His body began growing bigger and bigger!'},
  {src:'/media/stories/m19-dr-boss/7.jpg',narration:'Dr. Boss had turned into a giant monster!'},
  {src:'/media/stories/m19-dr-boss/8.jpg',narration:'Monster Dr. Boss escaped and headed straight toward downtown Dallas!'},
].map((scene, index) => ({ ...scene, durationSeconds: audioTimelines.M1.scenes[index]!.seconds })));
