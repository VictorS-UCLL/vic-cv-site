// The skills on the CV. The page lists them, and moons.ts makes a moon of each one, for every project
// where I used it.

interface Skill {
  name: string;
  /** The bodies of the projects where I used it. Only what is true: every one shows on the page. */
  usedIn: string[];
}

export const skillGroups: { name: string; skills: Skill[] }[] = [
  {
    name: 'Cloud',
    skills: [
      { name: 'Kubernetes', usedIn: ['viclab', 'cloud-ops', 'leuven-airlines'] },
      { name: 'OpenShift (OKD)', usedIn: ['leuven-airlines', 'dotquest'] },
      { name: 'Docker', usedIn: ['junior-workplace'] },
      { name: 'Talos Linux', usedIn: ['viclab', 'cloud-ops'] },
      { name: 'Linux', usedIn: ['viclab', 'cloud-ops'] },
    ],
  },
  {
    name: 'DevOps',
    skills: [
      { name: 'Argo CD', usedIn: ['viclab', 'cloud-ops'] },
      { name: 'GitOps', usedIn: ['viclab', 'cloud-ops'] },
      { name: 'Argo Rollouts', usedIn: ['cloud-ops'] },
      { name: 'Prometheus, Grafana', usedIn: ['cloud-ops'] },
      { name: 'GitHub Actions', usedIn: ['cloud-ops', 'leuven-airlines', 'dotquest', 'ai-applications'] },
      { name: 'QA and testing', usedIn: ['dotquest'] },
    ],
  },
  {
    name: 'Software',
    skills: [
      { name: 'Java', usedIn: ['ticketing', 'junior-workplace'] },
      { name: 'Spring Boot', usedIn: ['leuven-airlines', 'ticketing', 'junior-workplace'] },
      { name: 'Maven', usedIn: ['junior-workplace'] },
      { name: 'REST APIs', usedIn: ['junior-workplace'] },
      { name: 'PostgreSQL', usedIn: ['leuven-airlines'] },
      { name: 'Flyway', usedIn: ['leuven-airlines'] },
      { name: 'Next.js', usedIn: ['dotquest'] },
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
