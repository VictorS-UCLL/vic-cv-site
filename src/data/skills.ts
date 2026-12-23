// The skills on the CV. The page lists them, and src/data/system.ts makes a moon of each one, for
// every project where I used it.

import type { MoonName } from './system';

export interface Skill {
  name: string;
  /** The real moon it looks like. The moons of one planet are all different. */
  moon: MoonName;
  /** The bodies of the projects where I used it. Only what is true: every one shows on the page. */
  usedIn: string[];
}

export const skillGroups: { name: string; skills: Skill[] }[] = [
  {
    name: 'Cloud',
    skills: [
      { name: 'Kubernetes', moon: 'europa', usedIn: ['viclab', 'leuven-airlines'] },
      { name: 'OpenShift (OKD)', moon: 'ganymede', usedIn: ['leuven-airlines', 'dotquest'] },
      { name: 'Docker', moon: 'dione', usedIn: ['junior-workplace'] },
      { name: 'Talos Linux', moon: 'io', usedIn: ['viclab'] },
      { name: 'Linux', moon: 'mimas', usedIn: ['viclab'] },
    ],
  },
  {
    name: 'DevOps',
    skills: [
      { name: 'Argo CD', moon: 'iapetus', usedIn: ['viclab'] },
      { name: 'GitOps', moon: 'phobos', usedIn: ['viclab'] },
      { name: 'GitHub Actions', moon: 'moon', usedIn: ['leuven-airlines', 'dotquest', 'ai-applications'] },
      { name: 'QA and testing', moon: 'tethys', usedIn: ['dotquest'] },
    ],
  },
  {
    name: 'Software',
    skills: [
      { name: 'Java', moon: 'ganymede', usedIn: ['junior-workplace'] },
      { name: 'Spring Boot', moon: 'iapetus', usedIn: ['leuven-airlines', 'junior-workplace'] },
      { name: 'Maven', moon: 'phobos', usedIn: ['junior-workplace'] },
      { name: 'REST APIs', moon: 'tethys', usedIn: ['junior-workplace'] },
      { name: 'PostgreSQL', moon: 'dione', usedIn: ['leuven-airlines'] },
      { name: 'Flyway', moon: 'phobos', usedIn: ['leuven-airlines'] },
      { name: 'Next.js', moon: 'io', usedIn: ['dotquest'] },
    ],
  },
  {
    name: 'Applied AI',
    skills: [
      { name: 'Python', moon: 'europa', usedIn: ['ai-applications'] },
      { name: 'PyTorch', moon: 'io', usedIn: ['ai-applications'] },
      { name: 'Computer vision', moon: 'ganymede', usedIn: ['ai-applications'] },
      { name: 'Small language models', moon: 'iapetus', usedIn: ['dotquest', 'nasa-space-apps'] },
      { name: 'Ollama', moon: 'mimas', usedIn: ['dotquest'] },
      { name: 'Embedding models', moon: 'mimas', usedIn: ['nasa-space-apps'] },
      { name: 'Semantic search', moon: 'dione', usedIn: ['nasa-space-apps'] },
    ],
  },
];
