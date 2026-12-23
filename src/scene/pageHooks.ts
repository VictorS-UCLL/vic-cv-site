// How the scene and the page work together. The page itself knows nothing about the scene.

import { useEffect, useState, type RefObject } from 'react';

/** The steps of getting the scene ready, and from where to where each one is on the way to 1. */
const STEPS = { photos: [0.1, 0.4], programs: [0.4, 1] } as const;
export interface Progress {
  step: 'code' | keyof typeof STEPS;
  done: number;
}
/** Where the star is in the first picture, in pixels in the window. */
export interface Opened {
  x: number;
  y: number;
  radius: number;
}

/** For the loading screen. `share` is how much of this step is done, from 0 to 1. */
export function tellProgress(step: keyof typeof STEPS, share: number): void {
  const [from, to] = STEPS[step];
  const detail: Progress = { step, done: from + (to - from) * share };
  dispatchEvent(new CustomEvent('scene-progress', { detail }));
}
export const tellOpened = (detail: Opened) => dispatchEvent(new CustomEvent('scene-opened', { detail }));

/** The body of the project that is in the middle of the window, or null between projects. */
export function useProjectInView(): string | null {
  const [bodyId, setBodyId] = useState<string | null>(null);

  useEffect(() => {
    const inView = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          const id = (target as HTMLElement).dataset.body!;
          if (isIntersecting) inView.add(id);
          else inView.delete(id);
        }
        setBodyId([...inView].at(-1) ?? null);
      },
      { rootMargin: '-45% 0px -45% 0px' }, // only a narrow band in the middle counts
    );
    for (const project of document.querySelectorAll('[data-body]')) observer.observe(project);
    return () => observer.disconnect();
  }, []);

  return bodyId;
}

/** Scrolls to the project that a body stands for, and takes the keyboard there as well. */
export function goToProject(bodyId: string): void {
  const project = document.querySelector<HTMLElement>(`[data-body="${bodyId}"]`);
  if (!project) return;
  project.scrollIntoView({ block: 'center' }); // smooth or not is up to page.css
  project.tabIndex = -1; // makes it possible to put the keyboard on it
  project.focus({ preventScroll: true });
}

/** False once an element has been scrolled out of the window. */
export function useOnScreen(element: RefObject<Element | null>): boolean {
  const [onScreen, setOnScreen] = useState(true);
  useEffect(() => {
    if (!element.current) return;
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting));
    observer.observe(element.current);
    return () => observer.disconnect();
  }, [element]);
  return onScreen;
}

/**
 * Explore mode. The page under it stays exactly where it is, but can't be reached: `inert` takes
 * it away from the keyboard and from screen readers. The styles for `exploring` do the rest.
 */
export function useExploreMode(): [boolean, (exploring: boolean) => void] {
  const [exploring, setExploring] = useState(false);
  useEffect(() => {
    if (!exploring) return;
    const cv = document.getElementById('cv');
    const leave = (event: KeyboardEvent) => event.key === 'Escape' && setExploring(false);
    document.documentElement.classList.add('exploring');
    cv?.setAttribute('inert', '');
    addEventListener('keydown', leave);
    return () => {
      document.documentElement.classList.remove('exploring');
      cv?.removeAttribute('inert');
      removeEventListener('keydown', leave);
    };
  }, [exploring]);
  return [exploring, setExploring];
}
