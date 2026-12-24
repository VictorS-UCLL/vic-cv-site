import type { ReactNode } from 'react';

interface Props {
  /** The command. It is only a button: nothing real runs, not here and not on my homelab. */
  children: string;
  onRun: () => void;
  /** What it says after you ran it. As long as this is there, it can't be run again. */
  answer?: ReactNode;
}

/** A button that looks like a command in a terminal. */
export function Command({ children, onRun, answer }: Props) {
  return (
    <button
      className="command"
      type="button"
      // Not `disabled`: then somebody on the keyboard would lose their place on the page.
      aria-disabled={answer !== undefined}
      onClick={() => answer === undefined && onRun()}
    >
      {answer ?? (
        <>
          <span>
            <i>$</i> {children}
          </span>
          <kbd className="with-mouse">Enter</kbd>
          <kbd className="with-finger">Tap</kbd>
        </>
      )}
    </button>
  );
}
