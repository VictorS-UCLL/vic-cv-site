import { useEffect, useRef, useState, type RefObject } from 'react';
import type { Story } from '../loop/explain';
import { Command } from './Command';

const DONE: Story = { term: 'Healthy', text: 'Everything matches my code again.' };
/** What is over sooner than this gets no caption. Nobody could read it. */
const WORTH_TELLING = 300;
const DONE_FOR = 4000;
/** The order in which everything is rebuilt: the sync waves. */
const WAVES = ['Star', 'Planets', 'Moons'];

interface Props {
  /** What the loop is doing, or null when all is well. */
  story: Story | null;
  onScript: () => void;
  /** For the names of the planets, which have to stay away from it. */
  box: RefObject<HTMLDivElement | null>;
}

/** Tells what you see while you see it, like the subtitles of a film. Only there when something happens. */
export function Caption({ story, onScript, box }: Props) {
  const [shown, setShown] = useState(DONE);
  const [isOn, setIsOn] = useState(false);
  const isLast = useRef(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (story) setIsOn(true);
      else if (isLast.current) return setIsOn(false);
      isLast.current = story?.isLast ?? false;
      setShown(story ?? DONE);
    }, WORTH_TELLING);
    return () => clearTimeout(timer);
  }, [story]);
  useEffect(() => {
    if (shown !== DONE) return;
    const timer = setTimeout(() => setIsOn(false), DONE_FOR);
    return () => clearTimeout(timer);
  }, [shown]);

  const { term, text, wave, needsScript } = shown;
  return (
    <div className="caption" ref={box} data-on={isOn || undefined} data-alone={needsScript} aria-live="polite">
      {/* The key makes it a new element for every new text, so each one fades in. */}
      <div key={term}>
        {wave !== undefined && (
          <ol>
            {WAVES.map((name, i) => (
              <li key={name} aria-current={i === wave ? 'step' : undefined} data-done={i < wave || undefined}>
                {name}
              </li>
            ))}
          </ol>
        )}
        <h2>{term}</h2>
        <p>{text}</p>
        {needsScript && isOn && <Command onRun={onScript}>./bootstrap/install.sh</Command>}
      </div>
    </div>
  );
}
