// Turns the public GitHub snapshot (src/data/github-timeline.json, written by
// scripts/sync-github-timeline.mjs) into a year-by-year list of life events.
//
// Pure and dependency-free on purpose: `node --test` imports this file
// directly with Node's built-in type stripping, so keep to erasable syntax
// (no enums, no parameter properties, type-only imports).

export interface SnapshotPr {
  repo: string;
  number: number;
  title: string;
  url: string;
  mergedAt: string;
}

export interface SnapshotRepo {
  fullName: string;
  name: string;
  url: string;
  description: string;
  createdAt: string;
  stars: number;
}

export interface GithubTimelineSnapshot {
  login: string;
  profileUrl: string;
  joinedAt: string;
  generatedAt: string;
  contributionsByYear: Record<string, number>;
  mergedPrs: SnapshotPr[];
  repos: SnapshotRepo[];
}

export interface CareerEntry {
  period: string;
  title: string;
  description: string;
  /** YYYY-MM, used only for placing the entry on the timeline. */
  start?: string;
  /** GitHub owner whose PRs belong to this entry (e.g. a GSoC org). */
  githubOwner?: string;
}

export type TimelineEventKind = 'career' | 'joined' | 'upstream' | 'launch';

export interface TimelinePr {
  repo: string;
  number: number;
  title: string;
  url: string;
  date: string;
}

export interface TimelineEvent {
  /** YYYY-MM-DD, or YYYY-MM for career entries. */
  date: string;
  /** Human date shown on the page. */
  when: string;
  kind: TimelineEventKind;
  label: string;
  title: string;
  detail?: string;
  url?: string;
  tags: string[];
  prs: TimelinePr[];
}

export interface TimelineYear {
  year: number;
  contributions: number | null;
  mergedPrs: number;
  reposCreated: number;
  newOwners: number;
  events: TimelineEvent[];
}

export interface GithubTimeline {
  login: string;
  profileUrl: string;
  generatedAt: string;
  totals: {
    contributions: number;
    mergedPrs: number;
    owners: number;
    repos: number;
    since: string;
  };
  years: TimelineYear[];
}

export interface BuildOptions {
  /** Repos always shown as launches, as `owner/name` (case-insensitive). */
  featuredRepos?: readonly string[];
  /** Any repo with at least this many stars counts as a launch. */
  minStars?: number;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const KIND_ORDER: Record<TimelineEventKind, number> = {
  career: 0,
  joined: 1,
  upstream: 2,
  launch: 3,
};

function day(iso: string): string {
  return iso.slice(0, 10);
}

function formatDay(date: string): string {
  const [, m, d] = date.split('-');
  return `${MONTHS[Number(m) - 1]} ${Number(d)}`;
}

function ownerOf(repo: string): string {
  return repo.split('/')[0] ?? repo;
}

function shortRepo(repo: string): string {
  return repo.split('/')[1] ?? repo;
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
}

function listNames(names: string[]): string {
  if (names.length <= 1) return names.join('');
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`;
}

function careerTag(entry: CareerEntry): string {
  return entry.title.split(' · ')[0]?.trim() || entry.title;
}

function upstreamEvents(prs: SnapshotPr[], career: readonly CareerEntry[]): TimelineEvent[] {
  const byOwner = new Map<string, SnapshotPr[]>();
  for (const pr of [...prs].sort((a, b) => a.mergedAt.localeCompare(b.mergedAt))) {
    const owner = ownerOf(pr.repo);
    const list = byOwner.get(owner) ?? [];
    list.push(pr);
    byOwner.set(owner, list);
  }

  const firstOverall = [...byOwner.values()]
    .map((list) => list[0])
    .sort((a, b) => a.mergedAt.localeCompare(b.mergedAt))[0];

  return [...byOwner.entries()].map(([owner, list]) => {
    const first = list[0];
    const repos = [...new Set(list.map((pr) => shortRepo(pr.repo)))];
    const tags: string[] = [];
    if (first === firstOverall) tags.push('First merged PR');
    for (const entry of career) {
      if (entry.githubOwner && entry.githubOwner.toLowerCase() === owner.toLowerCase()) {
        tags.push(careerTag(entry));
      }
    }

    const more =
      list.length > 1
        ? ` ${plural(list.length, 'merged PR')} in total across ${listNames(repos)}.`
        : '';

    return {
      date: day(first.mergedAt),
      when: formatDay(day(first.mergedAt)),
      kind: 'upstream',
      label: 'Upstream',
      title: `First PR merged into ${owner}`,
      detail: `${first.title.trim().replace(/[.\s]+$/, '')} (${shortRepo(first.repo)} #${first.number}).${more}`,
      url: first.url,
      tags,
      prs: list.map((pr) => ({
        repo: pr.repo,
        number: pr.number,
        title: pr.title.trim(),
        url: pr.url,
        date: day(pr.mergedAt),
      })),
    } satisfies TimelineEvent;
  });
}

function launchEvents(
  repos: SnapshotRepo[],
  login: string,
  options: BuildOptions,
): TimelineEvent[] {
  const featured = new Set((options.featuredRepos ?? []).map((r) => r.toLowerCase()));
  const minStars = options.minStars ?? 2;
  const sorted = [...repos].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const first = sorted[0];

  return sorted
    .filter(
      (repo) =>
        repo === first || repo.stars >= minStars || featured.has(repo.fullName.toLowerCase()),
    )
    .map((repo) => {
      const tags: string[] = [];
      if (repo === first) tags.push('First public repo');
      const owner = ownerOf(repo.fullName);
      if (owner.toLowerCase() !== login.toLowerCase()) tags.push(`${owner} org`);
      if (repo.stars > 0) tags.push(`${plural(repo.stars, 'star')}`);
      return {
        date: day(repo.createdAt),
        when: formatDay(day(repo.createdAt)),
        kind: 'launch',
        label: 'Built',
        title: `Started ${repo.name}`,
        detail: repo.description.trim() || undefined,
        url: repo.url,
        tags,
        prs: [],
      } satisfies TimelineEvent;
    });
}

function careerEvents(career: readonly CareerEntry[]): TimelineEvent[] {
  return career
    .filter((entry) => entry.start)
    .map((entry) => ({
      date: entry.start as string,
      when: entry.period,
      kind: 'career',
      label: 'Life',
      title: entry.title,
      detail: entry.description,
      tags: [],
      prs: [],
    }));
}

export function buildGithubTimeline(
  snapshot: GithubTimelineSnapshot,
  career: readonly CareerEntry[] = [],
  options: BuildOptions = {},
): GithubTimeline {
  const joinedDay = day(snapshot.joinedAt);
  const events: TimelineEvent[] = [
    ...careerEvents(career),
    {
      date: joinedDay,
      when: formatDay(joinedDay),
      kind: 'joined',
      label: 'GitHub',
      title: 'Joined GitHub',
      detail: `Signed up as @${snapshot.login}.`,
      url: snapshot.profileUrl,
      tags: [],
      prs: [],
    },
    ...upstreamEvents(snapshot.mergedPrs, career),
    ...launchEvents(snapshot.repos, snapshot.login, options),
  ];

  const endYear = Number(snapshot.generatedAt.slice(0, 4));
  const startYear = Math.min(...events.map((e) => Number(e.date.slice(0, 4))));
  const upstream = events.filter((e) => e.kind === 'upstream');

  const years: TimelineYear[] = [];
  for (let year = startYear; year <= endYear; year++) {
    const y = String(year);
    const yearEvents = events
      .filter((e) => e.date.startsWith(y))
      .sort((a, b) => a.date.localeCompare(b.date) || KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
    years.push({
      year,
      contributions: snapshot.contributionsByYear[y] ?? null,
      mergedPrs: snapshot.mergedPrs.filter((pr) => pr.mergedAt.startsWith(y)).length,
      reposCreated: snapshot.repos.filter((r) => r.createdAt.startsWith(y)).length,
      newOwners: upstream.filter((e) => e.date.startsWith(y)).length,
      events: yearEvents,
    });
  }

  return {
    login: snapshot.login,
    profileUrl: snapshot.profileUrl,
    generatedAt: snapshot.generatedAt,
    totals: {
      contributions: Object.values(snapshot.contributionsByYear).reduce((a, b) => a + b, 0),
      mergedPrs: snapshot.mergedPrs.length,
      owners: upstream.length,
      repos: snapshot.repos.length,
      since: joinedDay,
    },
    years,
  };
}

export function yearStatParts(year: TimelineYear): string[] {
  if (year.contributions === null && year.mergedPrs === 0 && year.reposCreated === 0) {
    return ['Before GitHub'];
  }
  const parts: string[] = [];
  if (year.contributions !== null) parts.push(plural(year.contributions, 'contribution'));
  if (year.mergedPrs > 0) parts.push(plural(year.mergedPrs, 'upstream PR') + ' merged');
  if (year.reposCreated > 0) parts.push(plural(year.reposCreated, 'public repo'));
  return parts;
}

export function formatYearStats(year: TimelineYear): string {
  return yearStatParts(year).join(' · ');
}

export function formatMonthYear(iso: string): string {
  const [y, m] = iso.split('-');
  return `${MONTHS[Number(m) - 1]} ${y}`;
}
