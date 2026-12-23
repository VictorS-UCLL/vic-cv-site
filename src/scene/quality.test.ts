import { describe, expect, test } from 'vitest';
import { Judge, STEPS } from './quality';

/** Shows the judge some seconds of frames that take `frame(step)` milliseconds. Returns all steps. */
function play(judge: Judge, frame: (step: number) => number, seconds = 60) {
  const seen = [judge.step];
  for (let time = 0; time < seconds; ) {
    const elapsed = frame(judge.step) / 1000;
    time += elapsed;
    if (judge.watch(elapsed)) seen.push(judge.step);
  }
  return seen;
}

describe('the quality of the picture', () => {
  test('stays the best on a fast computer', () => {
    expect(play(new Judge(2), () => 16.7)).toEqual([0]);
  });

  test('starts at what the screen can show', () => {
    expect(STEPS[new Judge(1).step].sharpness).toBe(1);
    expect(STEPS[new Judge(1.75).step].sharpness).toBe(1.5);
    expect(STEPS[new Judge(3).step].sharpness).toBe(2);
    expect(STEPS[new Judge(0.8).step].sharpness).toBe(1); // zoomed out
  });

  test('goes down until it runs smoothly, and no further', () => {
    expect(play(new Judge(2), (step) => [60, 38, 20, 12][step])).toEqual([0, 1, 2]);
  });

  test('goes down all the way on a very slow computer', () => {
    expect(play(new Judge(2), (step) => [900, 600, 400, 200][step])).toEqual([0, 1, 2, 3]);
  });

  test('takes the step back when the graphics card is not the problem', () => {
    expect(play(new Judge(2), () => 32)).toEqual([0, 1, 0]);
    expect(play(new Judge(1), () => 32)).toEqual([2, 3, 2]);
  });

  test('tries again when it gets a lot slower later on', () => {
    const judge = new Judge(2);
    play(judge, () => 32);
    expect(play(judge, (step) => [60, 20][step], 1)).toEqual([0, 1]);
  });

  test('does not mind a hiccup, or a tab that was hidden for a while', () => {
    let frame = 0;
    expect(play(new Judge(2), () => (frame++ % 20 === 0 ? 250 : 16.7))).toEqual([0]);
    expect(play(new Judge(2), () => (frame++ === 100 ? 9000 : 16.7))).toEqual([0]);
  });
});
