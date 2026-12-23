// Everything the CV says. Only facts belong here, and the page shows nothing that is not in it.

export interface Project {
  /** The body in src/data/system.ts that stands for this project. */
  bodyId: string;
  name: string;
  summary: string;
  details: string;
  hardestProblem?: string;
  link?: { text: string; url: string };
}

export const cv = {
  name: 'Victor Suciu',
  line: 'Applied Computer Science student at UCLL. Cloud, DevOps and applied AI.',
  links: [
    { text: 'github.com/VictorS-UCLL', url: 'https://github.com/VictorS-UCLL' },
    { text: 'linkedin.com/in/victor-suciu', url: 'https://www.linkedin.com/in/victor-suciu' },
    { text: 'suciuvictor99@gmail.com', url: 'mailto:suciuvictor99@gmail.com' },
  ],
  about:
    "I care most about what happens after the code is written: how it gets packaged, deployed and kept reliable. I'm increasingly drawn to where AI meets infrastructure: what it takes to deploy, run and maintain AI applications, not just build them.",
  education: {
    degree: 'Applied Computer Science',
    school: 'UC Leuven-Limburg',
    when: 'Graduating October 2027',
  },
  skills: [
    'Kubernetes',
    'Talos Linux',
    'Argo CD',
    'OpenShift (OKD)',
    'GitHub Actions',
    'Docker',
    'Linux',
    'Java',
    'Spring Boot',
    'Next.js',
    'PostgreSQL',
  ],
  also: 'I run small-scale 3D printing projects, from product design to finished object.',
  projects: [
    {
      bodyId: 'viclab',
      name: 'vicLab',
      summary: 'My Kubernetes homelab on one old gaming laptop.',
      details: 'Bare-metal Talos Linux, defined in Git, deployed with Argo CD, which reverts manual changes.',
      link: { text: 'github.com/VictorS-UCLL/vicLab', url: 'https://github.com/VictorS-UCLL/vicLab' },
    },
    {
      bodyId: 'leuven-airlines',
      name: 'Leuven Airlines',
      summary: 'IoT crash detection and GPS tracking, built by a team of six.',
      details:
        'As Integration Engineer I ran it on OpenShift, reworked the pipelines and tested the rollback runbook by deploying a broken image on purpose.',
      hardestProblem:
        'The device was publishing but the database was five days stale. I traced it to a missing RabbitMQ binding.',
    },
    {
      bodyId: 'dotquest',
      name: 'DotQuest',
      summary: 'An AI domain name generator for an external client, built by a team of nine.',
      details: 'I handled QA and DevOps.',
      hardestProblem:
        'Availability results we couldn\'t trust. A failed check now shows "Unknown", never "Available".',
    },
    {
      bodyId: 'nasa-space-apps',
      name: 'NASA Space Apps 2026',
      summary: "Semantic search over NASA's combustion research.",
      details:
        'I worked on the search page and on comparing embedding models with a labelled question set.',
    },
  ] satisfies Project[] as Project[],
};
