import type { ReactNode } from 'react';
import { system, type BodySpec } from '../data/system';
import { statusAtRest, type Statuses } from '../loop/reconcile';
import { Command } from './Command';
import { MODIFIER } from './trigger';

const Key = ({ children }: { children: ReactNode }) => <kbd>{children}</kbd>;
/** Only shown to somebody with a mouse, or only on a touch screen. See page.css. */
const Mouse = ({ children }: { children: ReactNode }) => <span className="with-mouse">{children}</span>;
const Finger = ({ children }: { children: ReactNode }) => <span className="with-finger">{children}</span>;

const Shoot = () => (
  <>
    <Mouse>
      <Key>{MODIFIER}</Key> + <Key>click</Key>
    </Mouse>
    <Finger>
      <Key>Hold</Key>
    </Finger>
  </>
);

interface HelpProps {
  exploring: boolean;
  isOutage: boolean;
  onEnd: () => void;
}

/** What you can do here. */
export function Help({ exploring, isOutage, onEnd }: HelpProps) {
  return (
    <ul className="help">
      <li>
        <Mouse>
          <Key>Click</Key>
        </Mouse>
        <Finger>
          <Key>Tap</Key>
        </Finger>{' '}
        a planet to land on its project
      </li>
      <li>
        <Shoot /> it to send a meteor
      </li>
      <li>
        <Shoot /> <b>vicLab</b> to end the world
      </li>
      <li>
        {!isOutage && 'or run'} <Command isOutage={isOutage} onRun={onEnd} />
      </li>
      {exploring && (
        <li>
          <Key>Drag</Key> a planet away, or throw it out of the universe
        </li>
      )}
      {exploring && (
        <li className="with-mouse">
          No mouse? <Key>Tab</Key> to a name, then <Key>Enter</Key>, <Key>{MODIFIER}</Key> + <Key>Enter</Key> or the arrow
          keys. <Key>Shift</Key> + arrow throws it
        </li>
      )}
    </ul>
  );
}

/** What the loop is doing, from explain.ts. The word before the colon is the one Argo CD uses. */
export function Explanation({ text }: { text: string }) {
  const [term, rest] = text.includes(': ') ? text.split(': ') : ['', text];
  return (
    <p className="explanation" aria-live="polite">
      {term && <b>{term}: </b>}
      {rest}
    </p>
  );
}

/** Reacts to what you just broke. */
export function Mood({ statuses, isOutage }: { statuses: Statuses; isOutage: boolean }) {
  const isBroken = (spec: BodySpec) => statuses[spec.id] !== statusAtRest(spec);
  if (isOutage) return <p className="mood">You broke everything. Give it a moment.</p>;
  if (system.some(isBroken)) return <p className="mood">Watch it fix itself.</p>;
  return <p className="mood">Go ahead, it all rebuilds itself. Even the moons.</p>;
}
