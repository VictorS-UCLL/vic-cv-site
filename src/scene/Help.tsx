import type { ReactNode } from 'react';
import { system, type BodySpec } from '../data/system';
import { statusAtRest, type Statuses } from '../loop/reconcile';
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

/** What you can do here. */
export function Help({ exploring }: { exploring: boolean }) {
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

/** Reacts to what you just broke. */
export function Mood({ statuses }: { statuses: Statuses }) {
  const isBroken = (spec: BodySpec) => statuses[spec.id] !== statusAtRest(spec);
  const star = system.find((spec) => spec.orbit === null)!;
  if (isBroken(star)) return <p className="mood">You broke everything. Give it a moment.</p>;
  if (system.some(isBroken)) return <p className="mood">Ouch. Watch it fix itself.</p>;
  return <p className="mood">Go ahead, it all rebuilds itself. Even the moons.</p>;
}
