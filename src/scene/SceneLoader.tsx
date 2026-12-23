import { Component, lazy, Suspense, type ReactNode } from 'react';

// The 3D code is a separate download. It starts after the CV is on the screen, and never when
// the browser can't show it.
const Scene = lazy(() => import('./Scene'));

/** The class is set by the small script at the top of index.astro. */
const page = () => document.documentElement.classList;

export default function SceneLoader() {
  if (!page().contains('has-scene')) return null;
  return (
    <GiveUpQuietly>
      <Suspense fallback={null}>
        <Scene />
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
    page().remove('has-scene', 'exploring');
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
