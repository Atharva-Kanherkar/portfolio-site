import snapshot from './data/github-timeline.json';
import { buildGithubTimeline, type GithubTimelineSnapshot } from './lib/github-timeline';
import { PROJECTS } from './projects';
import { TIMELINE } from './timeline';

// Repos that always show up as launches, whatever their star count.
const FEATURED_REPOS = [
  ...PROJECTS.flatMap((project) =>
    project.github?.startsWith('https://github.com/')
      ? [project.github.slice('https://github.com/'.length)]
      : [],
  ),
  'Atharva-Kanherkar/kairo',
];

export const GITHUB_TIMELINE = buildGithubTimeline(
  snapshot as GithubTimelineSnapshot,
  TIMELINE,
  { featuredRepos: FEATURED_REPOS, minStars: 2 },
);
