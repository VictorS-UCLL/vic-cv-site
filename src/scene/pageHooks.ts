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

/**
 * The body of the project that is in the middle of the window. In the gap between two projects that is
 * still the last one, so the camera goes straight on to the next. Null above and below all of them.
 */
export function useProjectInView(): string | null {
  const [bodyId, setBodyId] = useState<string | null>(null);

  useEffect(() => {
    const inView = new Set<string>();
    const projects = [...document.querySelectorAll<HTMLElement>('[data-body]')];
    const isBetween = () => {
      const [first, last] = [projects[0], projects.at(-1)!].map((project) => project.getBoundingClientRect());
      return first.top < innerHeight / 2 && last.bottom > innerHeight / 2;
    };
    /** On the way to a project that was clicked. The ones it passes don't count. */
    let goingTo: ReturnType<typeof setTimeout> | undefined;
    const update = () => {
      if (!goingTo) setBodyId((before) => [...inView].at(-1) ?? (isBetween() ? before : null));
    };
    const arrived = () => {
      clearTimeout(goingTo);
      goingTo = undefined;
      update();
    };
    const go = (event: Event) => {
      clearTimeout(goingTo);
      goingTo = setTimeout(arrived, 2000); // in case it was there already, and nothing scrolls
      setBodyId((event as CustomEvent<string>).detail);
    };
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          const id = (target as HTMLElement).dataset.body!;
          if (isIntersecting) inView.add(id);
          else inView.delete(id);
        }
        update();
      },
      { rootMargin: '-45% 0px -45% 0px' }, // only a narrow band in the middle counts
    );
    for (const project of projects) observer.observe(project);
    addEventListener('go-to-project', go);
    addEventListener('scrollend', arrived);
    return () => {
      observer.disconnect();
      removeEventListener('go-to-project', go);
      removeEventListener('scrollend', arrived);
      clearTimeout(goingTo);
    };
  }, []);

  return bodyId;
}

/** True when vicLab is down and this page is the copy that Cloudflare keeps. See worker/index.ts. */
export const isBackup = () => document.documentElement.classList.contains('from-backup');

/** Scrolls to the project that a body stands for, and takes the keyboard there as well. */
export function goToProject(bodyId: string): void {
  const project = document.querySelector<HTMLElement>(`[data-body="${bodyId}"]`);
  if (!project) return;
  dispatchEvent(new CustomEvent('go-to-project', { detail: bodyId }));
  project.scrollIntoView({ block: 'center' }); // smooth or not is up to page.css
  project.tabIndex = -1; // makes it possible to put the keyboard on it
  project.focus({ preventScroll: true });
}

/** The button on the page that ships a bad version. It only works while there is something to ship to. */
export function useReleaseButton(canShip: boolean, ship: () => void): void {
  useEffect(() => {
    const button = document.querySelector<HTMLButtonElement>('.ship');
    if (!button || !canShip) return;
    button.ariaDisabled = 'false';
    button.addEventListener('click', ship);
    return () => {
      button.ariaDisabled = 'true';
      button.removeEventListener('click', ship);
    };
  }, [canShip, ship]);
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
