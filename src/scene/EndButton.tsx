import { useState } from 'react';

interface Props {
  /** The world is ending, or the star isn't back yet. */
  isOutage: boolean;
  onPress: () => void;
}

/** The big red button. It stays down until there is a star again. */
export function EndButton({ isOutage, onPress }: Props) {
  const [wasPressed, setWasPressed] = useState(false);
  const text = isOutage ? 'Too late' : wasPressed ? 'Not again' : 'Do not press';
  return (
    <button
      className="end"
      type="button"
      // Not `disabled`: then somebody on the keyboard would lose their place on the page.
      aria-disabled={isOutage}
      aria-label={`${text}. This button ends the world`}
      onClick={() => {
        if (isOutage) return;
        setWasPressed(true);
        onPress();
      }}
    >
      <span className="end-base">
        <span className="end-cap" />
      </span>
      {text}
    </button>
  );
}
