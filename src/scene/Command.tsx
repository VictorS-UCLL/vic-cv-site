interface Props {
  /** The world is ending, or the star isn't back yet. */
  isOutage: boolean;
  onRun: () => void;
}

/** Ends the world with the command you would use in a real cluster. While that lasts, it shows the answer. */
export function Command({ isOutage, onRun }: Props) {
  return (
    <button
      className="command"
      type="button"
      // Not `disabled`: then somebody on the keyboard would lose their place on the page.
      aria-disabled={isOutage}
      onClick={() => !isOutage && onRun()}
    >
      {isOutage ? (
        <span>
          <i>star</i> "viclab" deleted
        </span>
      ) : (
        <>
          <span>
            <i>$</i> kubectl delete star viclab
          </span>
          <kbd className="with-mouse">Enter</kbd>
          <kbd className="with-finger">Tap</kbd>
        </>
      )}
    </button>
  );
}
