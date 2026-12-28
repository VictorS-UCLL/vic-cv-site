import type { ReactNode } from 'react';
import type { Story } from '../loop/explain';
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
  /** There is no star to break when vicLab is down for real. */
  hasStar: boolean;
  isOutage: boolean;
  onEnd: () => void;
}

/** What you can do here. */
export function Help({ exploring, hasStar, isOutage, onEnd }: HelpProps) {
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
      {hasStar && (
        <>
          <li>
            <Shoot /> <b>vicLab</b> to end the world
          </li>
          <li>
            {!isOutage && 'or run'}{' '}
            <Command onRun={onEnd} answer={isOutage ? <span><i>star</i> "viclab" deleted</span> : undefined}>
              kubectl delete star viclab
            </Command>
          </li>
        </>
      )}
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

function moodOf(story: Story | null): string {
  if (story?.isForReal) return 'This time it is real.';
  if (!story || story.isLast) return 'Go ahead, it all rebuilds itself. Even the moons.';
  if (story.needsScript || story.term === 'OutOfSync') return 'You broke everything. Even the loop.';
  return story.chaos === 'on' ? 'You asked for it.' : 'Watch it fix itself.';
}

/** The invitation, and what this is all about. It reacts to what you just broke. */
export function Intro({ story }: { story: Story | null }) {
  return (
    <div className="intro">
      <p className="mood">{moodOf(story)}</p>
      <p>
        My code says what should exist, and a loop keeps checking if it does. Argo CD does the same for my homelab, with
        Git.
      </p>
    </div>
  );
}
