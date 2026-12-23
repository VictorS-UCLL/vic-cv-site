// Everything the CV says. Only facts belong here, and the page shows nothing that is not in it.

export interface Project {
  /** The body in src/data/system.ts that stands for this project. */
  bodyId: string;
  name: string;
  /** Leave it out when the dates aren't known. */
  when?: string;
  summary: string;
  details: string;
  /** The long version, one string per paragraph. It is folded away until somebody opens it. */
  story?: string[];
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
      details: 'Bare-metal Talos Linux, defined in Git, deployed with Argo CD.',
      link: { text: 'github.com/VictorS-UCLL/vicLab', url: 'https://github.com/VictorS-UCLL/vicLab' },
    },
    {
      bodyId: 'leuven-airlines',
      name: 'Leuven Airlines',
      summary: 'IoT crash detection and GPS tracking, built by a team of six.',
      details:
        'As Integration Engineer I ran it on OpenShift, reworked the pipelines and tested the rollback runbook by deploying a broken image on purpose.',
    },
    {
      bodyId: 'dotquest',
      name: 'DotQuest',
      summary: 'An AI domain name generator for an external client, built by a team of nine.',
      details:
        "Handling QA and DevOps taught me to test a product before the client sees it, to get a whole team's work released, and to never let a failed check pass for a good result.",
    },
    {
      bodyId: 'nasa-space-apps',
      name: 'NASA Space Apps 2026',
      summary: "Semantic search over NASA's combustion research.",
      details:
        'I worked on the search page and on comparing embedding models with a labelled question set.',
      link: { text: 'Flame in Freefall (live site)', url: 'https://lamaaboukhalilucll.github.io/Data-Beyond-Space/#/' },
    },
    {
      bodyId: 'junior-workplace',
      name: 'Junior Workplace',
      when: 'Sep 2025 – Jan 2026',
      summary: 'A full-stack web platform, built with senior students and an external company, BuildBase.',
      details:
        'I built features from user stories in Agile sprints, developed and tested REST APIs in Java with Spring Boot and Maven, and took part in the CI/CD that builds Docker images and deploys the app in containers.',
      story: [
        'Developed as part of the UCLL Junior Workplace course in collaboration with senior students and an external company, BuildBase.',
        'Worked with an Agile workflow using OpenProject for sprint planning and GitHub for version control, pull requests, and automated pipelines. Implemented features from user stories and contributed to the backend using Java with Spring Boot and Maven, developing and testing REST API functionality.',
        'Participated in the CI/CD process that builds Docker images and deploys the application in a containerized environment.',
      ],
    },
  ] satisfies Project[] as Project[],
};
