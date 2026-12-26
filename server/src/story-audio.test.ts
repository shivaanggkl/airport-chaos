import assert from 'node:assert/strict';
import test from 'node:test';
import {audioAssets, audioEvents, audioTimelines, type ProductionAudioAssetId} from '../../client/src/audio-registry.js';
import {gameplayStoryHandoff, STORY_NARRATION_LOOKAHEAD, StoryPlayback, storyCues, storyDuration, type StoryAudioOutput, type StoryCue} from '../../client/src/story-audio.js';

function playbackFixture(missing = new Set<ProductionAudioAssetId>()) {
  let status = { audible: true, suspended: false, revision: 0 };
  const scheduled: { cue: StoryCue; elapsed: number }[] = [];
  const loads: ProductionAudioAssetId[][] = [];
  let stops = 0;
  const output: StoryAudioOutput = {
    cinematicStatus: () => status,
    prepareAssets: async assets => { loads.push([...assets]); },
    startCinematicCue: (cue, elapsed) => {
      if (missing.has(cue.asset)) return false;
      scheduled.push({cue, elapsed});
      return true;
    },
    cancelAudioScope: () => { stops++; },
  };
  return { output, scheduled, loads, stops: () => stops,
    setStatus: (change: Partial<typeof status>) => { status = { ...status, ...change }; },
  };
}

for (const story of ['M1', 'M2'] as const) {
  test(`${story} scene and sound markers match the approved playback`, async () => {
    const fixture = playbackFixture();
    const playback = new StoryPlayback(story, fixture.output);
    const duration = story === 'M1' ? 50.9 : 31;
    const scenes = audioTimelines[story].scenes;
    const markers = storyCues(story);
    assert.equal(storyDuration(story), duration);
    assert.equal(playback.durationMs, duration * 1000);
    await playback.preload();
    assert.equal(new Set(fixture.loads[0]).size, fixture.loads[0]!.length);
    assert(fixture.loads[0]!.includes('gameplay-transition'));
    const ends = scenes.map(scene => scene.start + scene.seconds);
    assert.deepEqual(scenes.slice(1).map(scene => scene.start), ends.slice(0, -1));
    for (const scene of scenes) {
      const line = markers.find(cue => cue.asset === scene.narration);
      if (story === 'M1') {
        assert(line);
        assert.equal(line.event, '45');
        assert.equal(line.start, scene.start + scene.narrationOffset);
        assert(line.end > line.start);
        assert(line.end <= scene.start + scene.seconds - .28, 'narration has a margin before the next cut');
      } else {
        assert.equal(line, undefined);
        assert(!fixture.loads[0]!.includes(scene.narration as ProductionAudioAssetId));
      }
      for (const asset of audioEvents[scene.event as keyof typeof audioEvents].assets) {
        if (story === 'M2' && asset === scene.narration) continue;
        assert(markers.some(cue => cue.asset === asset && cue.start < scene.start + scene.seconds && cue.end > scene.start),
          `${asset} covers scene ${scene.event}`);
      }
    }
    for (let ms = 0; ms <= playback.durationMs + 16; ms += 16) playback.advance(ms);
    assert.equal(fixture.scheduled.length, markers.length);
    assert.equal(fixture.scheduled.filter(({cue}) => cue.event === '46').length, 1);
    for (const {cue, elapsed} of fixture.scheduled) {
      assert(elapsed <= cue.start && cue.start - elapsed <= (cue.event === '45' ? STORY_NARRATION_LOOKAHEAD : .045) + 1e-9, `${cue.asset} scheduled ahead of its onset`);
    }
    const score = fixture.scheduled.find(({cue}) => cue.asset === audioTimelines[story].score)!.cue;
    assert.equal(score.end, duration);
    assert(Math.abs(score.end * score.rate! - audioAssets[score.asset].seconds) < 1e-9);
    playback.dispose();
    assert.equal(fixture.stops(), 1);
  });
}

test('pause and interruption freeze the picture clock and restore the score and active spoken line at the same offset', () => {
  const f = playbackFixture();
  const story = new StoryPlayback('M1', f.output);
  for (let now = 0; now <= 1000; now += 20) story.advance(now);
  f.setStatus({ audible: false, suspended: true, revision: 1 });
  assert.equal(Math.round(story.advance(1020)), 1000);
  assert.equal(Math.round(story.advance(20_000)), 1000);
  f.setStatus({ audible: true, suspended: false, revision: 2 });
  assert.equal(Math.round(story.advance(20_020)), 1000);
  const restored = f.scheduled.slice(-3);
  assert.deepEqual(restored.map(({cue}) => cue.asset), ['m1-score', 'lab-ambience', 'narration-30']);
  assert(restored.every(({elapsed}) => Math.abs(elapsed - 1) < 1e-9));
  story.dispose();
  story.dispose();
  const total = f.scheduled.length;
  story.advance(40_000);
  assert.equal(f.scheduled.length, total);
  assert.equal(f.stops(), 1);
});

test('unavailable recordings never block captions or start a line halfway through', () => {
  const missing = new Set<ProductionAudioAssetId>(['narration-30','m1-score']);
  const f = playbackFixture(missing);
  const story = new StoryPlayback('M1', f.output);
  for (let now = 0; now <= 6100; now += 20) {
    if (now === 2000) missing.clear();
    story.advance(now);
  }
  assert(!f.scheduled.some(({cue}) => cue.asset === 'narration-30'));
  assert(f.scheduled.some(({cue, elapsed}) => cue.asset === 'm1-score' && elapsed >= 2));
  assert(Math.round(story.advance(6150)) === 6150);
  story.dispose();
});

test('the separate gameplay cue uses the manifest duration and cannot run past the countdown boundary', () => {
  assert.equal(gameplayStoryHandoff(4).end, audioAssets['gameplay-transition'].seconds);
  assert.equal(gameplayStoryHandoff(2.1).end, 2.1);
  assert.equal(gameplayStoryHandoff(4).event, '47');
});

test('a line that becomes ready just after a dropped render frame still plays from its first word', () => {
  const missing = new Set<ProductionAudioAssetId>(['narration-31']);
  const f = playbackFixture(missing);
  const story = new StoryPlayback('M1', f.output);
  for (let now = 0; now < 7200; now += 16) story.advance(now);
  missing.clear();
  story.advance(7300);
  const line = f.scheduled.find(({cue}) => cue.asset === 'narration-31')!;
  assert.equal(line.elapsed, line.cue.start);
  assert(Math.abs(line.cue.end - line.cue.start - audioAssets['narration-31'].seconds) < 1e-9);
  assert(line.cue.end < 11);
  story.dispose();
});

test('M2 starts the deeper growth sound and reveal boom on the Scene 4 cut', () => {
  const scene = audioTimelines.M2.scenes[3]!;
  const cues = storyCues('M2');
  const growth = cues.find(cue => cue.asset === 'body-stretch-m2')!;
  const score = cues.find(cue => cue.event === '44')!;
  assert.equal(growth.start, scene.start);
  assert.equal(growth.rate, .78);
  assert(Math.abs((growth.end - growth.start) * growth.rate - audioAssets[growth.asset].seconds) < 1e-9);
  assert.equal(growth.gain.at(-1)?.[1], 0);
  assert(score.gain.some(([time, gain]) => time === scene.start && gain === .40));
  assert.equal(cues.find(cue => cue.asset === 'reveal-boom-m2')!.start, scene.start);
});

test('an M2 render hitch keeps the score playing once without scheduling narration', () => {
  const f = playbackFixture();
  const story = new StoryPlayback('M2', f.output);
  for (let time = 0; time <= 6200; time += 20) story.advance(time);
  assert.equal(Math.round(story.advance(6600)), 6600);
  assert.equal(f.scheduled.filter(({cue}) => cue.asset === 'm2-score').length, 1);
  assert.equal(f.scheduled.filter(({cue}) => cue.event === '45').length, 0);
  assert.equal(f.stops(), 0);
  story.dispose();
});
