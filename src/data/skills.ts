// The skills on the CV. The page lists them, and src/data/system.ts makes a moon of each one, for
// every project where I used it.

export interface Skill {
  name: string;
  /** The bodies of those projects. Only what the text of the project in cv.ts also says. */
  usedIn: string[];
}

export const skillGroups: { name: string; skills: Skill[] }[] = [
  {
    name: 'Cloud',
    skills: [
      { name: 'Kubernetes', usedIn: ['viclab', 'leuven-airlines'] },
      { name: 'OpenShift (OKD)', usedIn: ['leuven-airlines', 'dotquest'] },
      { name: 'Docker', usedIn: ['junior-workplace'] },
      { name: 'Talos Linux', usedIn: ['viclab'] },
      { name: 'Linux', usedIn: ['viclab'] },
    ],
  },
  {
    name: 'DevOps',
    skills: [
      { name: 'Argo CD', usedIn: ['viclab'] },
      { name: 'GitOps', usedIn: ['viclab'] },
      { name: 'GitHub Actions', usedIn: ['leuven-airlines', 'dotquest', 'ai-applications'] },
      { name: 'QA and testing', usedIn: ['dotquest'] },
    ],
  },
  {
    name: 'Software',
    skills: [
      { name: 'Java', usedIn: ['junior-workplace'] },
      { name: 'Spring Boot', usedIn: ['leuven-airlines', 'junior-workplace'] },
      { name: 'Maven', usedIn: ['junior-workplace'] },
      { name: 'REST APIs', usedIn: ['junior-workplace'] },
      { name: 'PostgreSQL', usedIn: ['leuven-airlines'] },
      { name: 'Flyway', usedIn: ['leuven-airlines'] },
      { name: 'Next.js', usedIn: [] },
    ],
  },
  {
    name: 'Applied AI',
    skills: [
      { name: 'Python', usedIn: ['ai-applications'] },
      { name: 'PyTorch', usedIn: ['ai-applications'] },
      { name: 'Computer vision', usedIn: ['ai-applications'] },
      { name: 'Small language models', usedIn: ['dotquest', 'nasa-space-apps'] },
      { name: 'Ollama', usedIn: ['dotquest'] },
      { name: 'Embedding models', usedIn: ['nasa-space-apps'] },
      { name: 'Semantic search', usedIn: ['nasa-space-apps'] },
    ],
  },
];
