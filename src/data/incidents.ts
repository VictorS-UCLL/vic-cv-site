// What really happened in my projects, for chaos mode. Only facts. "AI Applications" is under NDA, so
// it is never in here.

interface Incident {
  /** What the meteor hits: the planet of a project, or the moon of a skill. */
  bodyId: string;
  title: string;
  text: string;
}

// In this order. A moon comes before its own planet, because it goes down with it, and every planet comes
// only once, because it needs the time to be printed again.
export const incidents: Incident[] = [
  {
    bodyId: 'cloud-ops/Talos Linux',
    title: 'No app started',
    text: 'After a Talos update, vicLab was back but its apps were not. The node still refused new pods. One command opened it again.',
  },
  {
    bodyId: 'leuven-airlines',
    title: 'Rollback drill',
    text: 'I put a broken image live here, on purpose. That is how I tested my own runbook.',
  },
  {
    bodyId: 'cloud-ops/Argo CD',
    title: 'Weeks behind',
    text: 'Argo CD in vicLab had known security problems for weeks, until I happened to check. Now Renovate looks for updates every morning.',
  },
  {
    bodyId: 'dotquest',
    title: 'Running as root',
    text: 'The backend ran as root in its container, with more rights than it needed. I fixed that.',
  },
  {
    bodyId: 'cloud-ops',
    title: 'No data, so all good?',
    text: 'Our check passed a release that nobody had used yet. Now it sends its own requests, and no data means no release.',
  },
];
