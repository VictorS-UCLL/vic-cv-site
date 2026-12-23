// Everything the CV says. Only facts belong here, and the page shows nothing that is not in it.

export interface Project {
  /** The body in src/data/system.ts that stands for this project. */
  bodyId: string;
  name: string;
  /** Leave it out when the dates aren't known. */
  when?: string;
  summary: string;
  details: string;
  /**
   * The long version, folded away until somebody opens it. A string is a paragraph, a list of
   * strings is a list.
   */
  story?: (string | string[])[];
  links?: { text: string; url: string }[];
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
      story: [
        "An old HP Pavilion gaming laptop that runs Kubernetes on bare-metal Talos Linux, managed entirely from one Git repository. If it's not in Git, it doesn't exist: if the laptop dies, I reinstall Talos, run one script, and Argo CD rebuilds the rest.",
        'How it is built:',
        [
          'GitOps with Argo CD: a new service is one new file and a merged pull request',
          "The laptop's graphics card is available to the apps in the cluster",
          'Secrets are encrypted with SOPS and age before they are committed, and every version is pinned',
          "AI tools get read-only access: they can look at the cluster, but can't change anything or read secrets",
          'Big decisions are written down, like why there is only one node: three nodes on one laptop would still share one disk and one power supply',
        ],
        "Hardest problem: the graphics card. Under Proxmox it couldn't be passed through to the cluster, so I removed Proxmox and installed Talos directly on the laptop. Then the GPU plugin still started nowhere: it only runs on nodes with a certain label, which I added to the Talos config.",
        'Next up: monitoring, backups, and a timed rebuild from zero.',
      ],
      links: [{ text: 'github.com/VictorS-UCLL/vicLab', url: 'https://github.com/VictorS-UCLL/vicLab' }],
    },
    {
      bodyId: 'leuven-airlines',
      name: 'Leuven Airlines',
      when: 'May 2026 – Jun 2026',
      summary: 'IoT crash detection and GPS tracking, built by a team of six.',
      details:
        'As Integration Engineer I ran it on OpenShift, reworked the pipelines and tested the rollback runbook by deploying a broken image on purpose.',
      story: [
        "An IoT system for crash detection and GPS tracking, built by a six-person Scrum team in UCLL's IT Integration Project. An ESP32 device sends telemetry through RabbitMQ to a Spring Boot backend and PostgreSQL, and a web dashboard shows it live.",
        'I was the Integration Engineer, responsible for the backend and getting it deployed:',
        [
          'Ran the stack on OKD (OpenShift), with health probes, resource limits and persistent storage',
          'Reworked the GitHub Actions pipelines and added code quality checks',
          'Moved plaintext database credentials into Kubernetes Secrets',
          'Added versioned database migrations with Flyway, and nightly backups with a tested restore',
          'Wrote a rollback runbook and tested it by deploying a broken image on purpose',
        ],
        'Hardest problem: the device was publishing, but the database had been stale for five days. I traced it from the message broker through the pod logs to the database and found a missing binding between the RabbitMQ exchange and the queue.',
      ],
    },
    {
      bodyId: 'dotquest',
      name: 'DotQuest',
      when: 'Sep 2026 – Dec 2026',
      summary: 'An AI domain name generator for an external client, built by a team of nine.',
      details:
        "Handling QA and DevOps taught me to test a product before the client sees it, to get a whole team's work released, and to never let a failed check pass for a good result.",
      story: [
        "A proof of concept for DNS Belgium, built by a team of nine in UCLL's Senior IT Industry Project. You describe a business or idea in English, Dutch or French, and the app suggests domain names and shows which ones are still available across several extensions.",
        'I was responsible for QA and DevOps:',
        [
          'Extended the GitHub Actions pipeline with tests, coverage, linting and build checks on pull requests',
          'Managed releases to production on OKD (OpenShift), on a platform provided by UCLL',
          "Set up the Git workflow, branch protection and the team's rules for using AI coding tools",
          'Fixed security issues, including a backend container running as root and outdated dependencies',
          'Compared three small language models on speed and valid output, and ran the chosen one (gemma3:4b) with Ollama',
        ],
        'Hardest problem: availability results we couldn\'t trust. I fixed how registry answers were read and added a fallback for .be domains, so a failed check shows "Unknown" and never "Available".',
        'By the end, the team had 558 automated backend tests and 76 frontend tests.',
      ],
    },
    {
      bodyId: 'nasa-space-apps',
      name: 'NASA Space Apps 2026',
      when: 'Nov 2026',
      summary: "Semantic search over NASA's combustion research.",
      details:
        'I worked on the search page and on comparing embedding models with a labelled question set.',
      story: [
        "Flame in Freefall, built by our team Data Beyond Space in one weekend. Astronauts in a Moon Base will breathe air with more oxygen than on Earth, and fire starts more easily in it. Our dashboard reads all 24 combustion investigations in NASA's repository and shows how much of that data was gathered in Moon Base air, and where it stops.",
        "I worked on the data and on Ask, the page that searches NASA's records:",
        [
          "Wrote the first scripts that collected NASA's 24 investigations, their tables and the publications they list",
          "Extended the search: next to quotations it shows numbers counted from NASA's tables, and it says so when NASA has no data",
          'Measured it with 40 test questions, and kept half of them apart from the tuning for a fairer score',
          'Compared two small language models that run in the browser. Matching by meaning alone, the new one put the right investigation first for 14 of the 20 questions kept apart, the old one for 9',
          "Checked the AI-written texts against NASA's records, and marked which drawings were made with AI",
        ],
        'Most useful result: I tried several smarter ways to rank the answers. None of them beat the simple one, so none of them went in.',
        'We built it with AI assistance, also for the test questions, and the site says so openly.',
      ],
      links: [
        { text: 'Flame in Freefall (live site)', url: 'https://lamaaboukhalilucll.github.io/Data-Beyond-Space/#/' },
        { text: 'The code on GitHub', url: 'https://github.com/LamaAboukhalilUCLL/Data-Beyond-Space' },
      ],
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
