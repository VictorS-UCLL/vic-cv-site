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

/** The one line next to the CV, and on a small screen in Explore mode. */
export const ShortHelp = () => (
  <p className="short-help">
    <Mouse>Click</Mouse>
    <Finger>Tap</Finger> a planet to read about it. <Shoot /> to break it.<span className="only-small"> Drag to throw it.</span>
  </p>
);

interface HelpProps {
  /** There is no star to break when vicLab is down for real. */
  hasStar: boolean;
  isOutage: boolean;
  onEnd: () => void;
}

/** Everything you can do here, for Explore mode. A small screen only gets the command. */
export function Help({ hasStar, isOutage, onEnd }: HelpProps) {
  return (
    <ul className="help">
      <li className="only-wide">
        <Mouse>
          <Key>Click</Key>
        </Mouse>
        <Finger>
          <Key>Tap</Key>
        </Finger>{' '}
        a planet to land on its project
      </li>
      <li className="only-wide">
        <Shoot /> it to send a meteor
      </li>
      {hasStar && (
        <>
          <li className="only-wide">
            <Shoot /> <b>vicLab</b> to end the world
          </li>
          <li>
            {!isOutage && <span className="only-wide">or run </span>}
            <Command onRun={onEnd} answer={isOutage ? <span><i>star</i> "viclab" deleted</span> : undefined}>
              kubectl delete star viclab
            </Command>
          </li>
        </>
      )}
      <li className="only-wide">
        <Key>Drag</Key> a planet away, or throw it out of the universe
      </li>
      <li className="with-mouse only-wide">
        No mouse? <Key>Tab</Key> to a name, then <Key>Enter</Key>, <Key>{MODIFIER}</Key> + <Key>Enter</Key> or the arrow
        keys. <Key>Shift</Key> + arrow throws it
      </li>
    </ul>
  );
}

function moodOf(story: Story | null): string {
  if (story?.isForReal) return 'This time it is real.';
  if (!story || story.isLast) return 'Go ahead, it all rebuilds itself. Even the moons.';
  if (story.needsScript || story.term === 'OutOfSync') return 'You broke everything. Even the loop.';
  return story.chaos === 'on' ? 'You asked for it.' : 'Watch it fix itself.';
}

/** The invitation, which reacts to what you just broke. In Explore mode also what this is all about. */
export function Intro({ story, exploring }: { story: Story | null; exploring: boolean }) {
  return (
    <div className="intro">
      <p className="mood">{moodOf(story)}</p>
      {exploring && (
        <p>
          My code says what should exist, and a loop keeps checking if it does. Argo CD does the same for my homelab,
          with Git.
        </p>
      )}
    </div>
  );
}
