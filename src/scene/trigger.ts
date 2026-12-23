// How you say "shoot" instead of "take me there": Ctrl on a keyboard, or a finger that stays down.

/** On a Mac, Ctrl and a click is a right click. Everybody there uses Cmd for this. */
export const MODIFIER = navigator.platform.startsWith('Mac') ? 'Cmd' : 'Ctrl';
export const isShot = (event: { ctrlKey: boolean; metaKey: boolean }) => event.ctrlKey || event.metaKey;

const HOLD_SECONDS = 0.5;
/** A finger is never completely still. Further than this, in pixels, means scrolling or dragging. */
const STILL = 10;

/** Calls back once a finger has stayed down in the same place for a moment. */
export function whenHeld({ clientX, clientY }: { clientX: number; clientY: number }, then: () => void): void {
  const stop = () => {
    clearTimeout(timer);
    removeEventListener('pointermove', moved);
    removeEventListener('pointerup', stop);
    removeEventListener('pointercancel', stop); // the browser started scrolling
  };
  const moved = (event: PointerEvent) => {
    if (Math.hypot(event.clientX - clientX, event.clientY - clientY) > STILL) stop();
  };
  const timer = setTimeout(() => {
    stop();
    then();
  }, HOLD_SECONDS * 1000);
  addEventListener('pointermove', moved);
  addEventListener('pointerup', stop);
  addEventListener('pointercancel', stop);
}
