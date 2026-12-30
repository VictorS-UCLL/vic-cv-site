import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { isExploring, leaveExplore } from './exploring';
import { useExploreMode } from './pageHooks';

// The 3D code is a separate download. It starts after the CV is on the screen, and never when
// the browser can't show it. On a small screen it waits until somebody opens Explore mode.
const Scene = lazy(() => import('./Scene'));

/** The class is set by the small script at the top of index.astro. */
const page = () => document.documentElement.classList;
/** Room for the scene next to the CV. The same width as in page.css. */
const wide = matchMedia('(min-width: 60rem)');

export default function SceneLoader() {
  const exploring = useExploreMode();
  const [isWanted, setIsWanted] = useState(wide.matches);
  // Once it is there it stays, so it opens at once the next time.
  if (exploring && !isWanted) setIsWanted(true);
  useEffect(() => {
    const grown = () => wide.matches && setIsWanted(true); // a tablet that turns, or a window that gets wider
    wide.addEventListener('change', grown);
    return () => wide.removeEventListener('change', grown);
  }, []);

  if (!isWanted || !page().contains('has-scene')) return null;
  return (
    <GiveUpQuietly>
      <Suspense fallback={null}>
        <Scene exploring={exploring} />
      </Suspense>
    </GiveUpQuietly>
  );
}

/**
 * If the 3D code fails to load or to start, the scene goes away and the CV takes the whole page.
 * React only offers this to class components.
 */
class GiveUpQuietly extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    if (isExploring()) leaveExplore();
    page().remove('has-scene');
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
