// `start` (YYYY-MM) places an entry on the /timeline page; `githubOwner` tags
// that owner's merged PRs there. Neither is shown on the homepage.
export const TIMELINE = [
  {
    period: 'May 2025 – present',
    start: '2025-05',
    title: 'Rimo · Software Engineer',
    description:
      'Software engineer at Rimo, mostly working on AI features across the product. A lot of that has been knowledge agent tooling, outgoing webhooks for agent actions, and meeting group flows tied to AI prep and generation. Also spend time on RAG cost tracking, template dispatch, and how summaries get generated.',
  },
  {
    period: 'Summer 2025',
    start: '2025-05',
    githubOwner: 'business4s',
    title: 'Google Summer of Code · workflows4s',
    description:
      'Contributor for Google Summer of Code 2025 with workflows4s, a Scala workflow library. Worked on a UI and Tapir API for browsing workflow definitions and instances, plus client-side Mermaid diagrams to show execution progress. Also helped package the app with Docker and a small GitHub Actions deploy to Fly.io.',
  },
  {
    period: 'Summer 2024',
    start: '2024-06',
    githubOwner: 'zowe',
    title: 'LFX Mentorship · Zowe',
    description:
      'Mentee with the Linux Foundation\'s LFX program through Open Mainframe Project, contributing to Zowe. Started around the App Store, then spent most of the summer on server stability and making the local dev setup easier for new contributors. Documented setup issues, improved README instructions, and helped debug TypeScript runtime errors in the app server.',
  },
  {
    period: '2022 – 2026',
    start: '2022-08',
    title: 'IIITDM Jabalpur · B.Tech, Computer Science',
    description:
      'Studying computer science at the Indian Institute of Information Technology, Design and Manufacturing, Jabalpur. Co-authored an IEEE paper on Cognitive Agriculture, a Web-GIS framework for crop recommendation and plant disease detection using machine learning. A lot of my learning outside coursework has been through open source, research projects, and internships.',
  },
] as const;
