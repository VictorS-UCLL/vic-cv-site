// How nice the picture can be on this computer. Kept apart from the drawing code so it can be tested.

export interface Quality {
  /** Pixels drawn for every pixel of the page. */
  sharpness: number;
  shadows: boolean;
}

/** From the best down. Every step is less work for the graphics card. */
export const STEPS: Quality[] = [
  { sharpness: 2, shadows: true },
  { sharpness: 1.5, shadows: true },
  { sharpness: 1, shadows: true },
  { sharpness: 0.75, shadows: false },
];

/** A frame may take this long, in milliseconds. That is 45 per second. */
const SMOOTH = 22;
/** A step down has to make it at least this much faster, or it was for nothing. */
const HELPED = 0.88;
/** How long to watch before deciding: at least this many frames, and this many seconds. */
const FRAMES = 10;
const SECONDS = 0.6;
/** After a step for nothing, it has to get this much slower before the next try. */
const MUCH_SLOWER = 1.3;

/**
 * Goes down one step at a time, for as long as that helps. When it doesn't, the graphics card is not
 * what is slow (some screens simply show 30 pictures per second). Then it takes the step back.
 */
export class Judge {
  step: number;
  private before: number | null = null;
  private limit = SMOOTH;
  private frames: number[] = [];
  private seconds = 0;

  /** `ratio` is how many pixels the screen has for every pixel of the page. */
  constructor(ratio: number) {
    this.step = STEPS.findIndex(({ sharpness }) => sharpness <= Math.max(ratio, 1));
  }

  /** Call this on every frame, with how long it took in seconds. Says whether the step changed. */
  watch(elapsed: number): boolean {
    this.frames.push(elapsed * 1000);
    this.seconds += elapsed;
    if (this.frames.length < FRAMES || this.seconds < SECONDS) return false;
    // The one in the middle, not the average: a single hiccup says nothing about the computer.
    const usual = this.frames.sort((a, b) => a - b)[this.frames.length >> 1];
    this.frames = [];
    this.seconds = 0;
    return this.decide(usual);
  }

  private decide(frame: number): boolean {
    const old = this.step;
    if (this.before !== null && frame > this.before * HELPED) {
      this.step -= 1;
      this.limit = frame * MUCH_SLOWER;
    }
    this.before = null;
    if (frame > this.limit && this.step < STEPS.length - 1) {
      this.before = frame;
      this.step += 1;
    }
    return this.step !== old;
  }
}
