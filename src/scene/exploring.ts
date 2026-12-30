// Explore mode is a place with its own address: vic-lab.dev/#explore. So a normal link opens it, and the back button
// of a phone closes it. No React here, because the loading screen uses this too.

/** Never true in a browser that can't show the scene. */
export const isExploring = () => location.hash === '#explore' && document.documentElement.classList.contains('has-scene');

/** Calls back when Explore mode may have opened or closed. Returns how to stop that. */
export function onExploring(changed: () => void): () => void {
  addEventListener('hashchange', changed);
  return () => removeEventListener('hashchange', changed);
}

export const explore = () => void (location.hash = 'explore');

// Remembers that the CV is one step back, also after a reload. Somebody who opened a link to #explore has no CV there.
const FROM_CV = 'from the CV';
addEventListener('hashchange', () => {
  if (location.hash === '#explore') history.replaceState(FROM_CV, '');
});

/** Back to the CV, where you were. Or, with the id of a project, to the address of that project. */
export function leaveExplore(project?: string): void {
  if (!project && history.state === FROM_CV) return history.back();
  history.replaceState(null, '', project ? `#${project}` : location.pathname);
  dispatchEvent(new Event('hashchange')); // replaceState changes the address without telling anybody
}
