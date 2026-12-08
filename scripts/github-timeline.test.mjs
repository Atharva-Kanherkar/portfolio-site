// node --test scripts/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGithubTimeline,
  formatYearStats,
} from '../src/lib/github-timeline.ts';
import {
  normalizePrs,
  normalizeRepos,
  parseContributionTotal,
} from './sync-github-timeline.mjs';

const pr = (repo, number, mergedAt, title = `PR ${number}`) => ({
  repo,
  number,
  title,
  url: `https://github.com/${repo}/pull/${number}`,
  mergedAt,
});

const repo = (fullName, createdAt, stars = 0, description = '') => ({
  fullName,
  name: fullName.split('/')[1],
  url: `https://github.com/${fullName}`,
  description,
  createdAt,
  stars,
});

const snapshot = {
  login: 'me',
  profileUrl: 'https://github.com/me',
  joinedAt: '2023-08-16T17:50:11Z',
  generatedAt: '2025-12-01T00:00:00Z',
  contributionsByYear: { 2023: 27, 2024: 107, 2025: 809 },
  mergedPrs: [
    pr('beta/b', 2, '2025-03-01T00:00:00Z'),
    pr('alpha/a', 1, '2023-10-28T00:00:00Z', '  Migrated type defs. '),
    pr('beta/c', 9, '2025-06-01T00:00:00Z'),
    pr('beta/b', 3, '2025-04-01T00:00:00Z'),
  ],
  repos: [
    repo('me/tiny', '2024-01-01T00:00:00Z', 0),
    repo('me/first', '2023-12-08T00:00:00Z', 0),
    repo('me/popular', '2025-06-01T00:00:00Z', 22, 'Prompt to video.'),
    repo('org/featured', '2025-07-01T00:00:00Z', 0),
  ],
};

const career = [
  { period: '2022 – 2026', start: '2022-08', title: 'School · B.Tech', description: 'Studying.' },
  { period: 'Summer 2025', start: '2025-05', githubOwner: 'beta', title: 'GSoC · beta', description: 'Mentored.' },
  { period: 'Someday', title: 'Undated', description: 'Not placed.' },
];

const timeline = buildGithubTimeline(snapshot, career, { featuredRepos: ['ORG/featured'] });
const yearOf = (y) => timeline.years.find((entry) => entry.year === y);

test('covers every year from the earliest event to the snapshot year', () => {
  assert.deepEqual(timeline.years.map((y) => y.year), [2022, 2023, 2024, 2025]);
  assert.equal(formatYearStats(yearOf(2022)), 'Before GitHub');
});

test('one upstream event per owner, dated by its first merged PR', () => {
  const upstream = timeline.years.flatMap((y) => y.events).filter((e) => e.kind === 'upstream');
  assert.deepEqual(upstream.map((e) => [e.title, e.date]), [
    ['First PR merged into alpha', '2023-10-28'],
    ['First PR merged into beta', '2025-03-01'],
  ]);
  const beta = upstream[1];
  assert.deepEqual(beta.prs.map((p) => p.number), [2, 3, 9]);
  assert.match(beta.detail, /3 merged PRs in total across b and c\./);
  assert.ok(beta.tags.includes('GSoC'), 'career githubOwner tags the owner');
  assert.ok(upstream[0].tags.includes('First merged PR'));
  assert.equal(upstream[0].detail, 'Migrated type defs (a #1).');
});

test('launches: first repo, starred repos, and featured repos only', () => {
  const launches = timeline.years.flatMap((y) => y.events).filter((e) => e.kind === 'launch');
  assert.deepEqual(launches.map((e) => e.title), ['Started first', 'Started popular', 'Started featured']);
  assert.ok(launches[0].tags.includes('First public repo'));
  assert.ok(launches[1].tags.includes('22 stars'));
  assert.ok(launches[2].tags.includes('org org'));
});

test('career entries with a start date are merged and merged in date order', () => {
  const y2025 = yearOf(2025).events;
  assert.equal(y2025[0].kind, 'upstream');
  assert.equal(y2025[1].title, 'GSoC · beta');
  assert.equal(y2025[1].when, 'Summer 2025');
  const all = timeline.years.flatMap((y) => y.events);
  assert.ok(!all.some((e) => e.title === 'Undated'));
  for (const y of timeline.years) {
    const dates = y.events.map((e) => e.date);
    assert.deepEqual(dates, [...dates].sort());
  }
});

test('year stats and totals', () => {
  const y2025 = yearOf(2025);
  assert.equal(y2025.mergedPrs, 3);
  assert.equal(y2025.reposCreated, 2);
  assert.equal(formatYearStats(y2025), '809 contributions · 3 upstream PRs merged · 2 public repos');
  assert.deepEqual(timeline.totals, {
    contributions: 943,
    mergedPrs: 4,
    owners: 2,
    repos: 4,
    since: '2023-08-16',
  });
});

test('normalizePrs keeps merged PRs outside own accounts', () => {
  const item = (repoPath, number, merged) => ({
    repository_url: `https://api.github.com/repos/${repoPath}`,
    number,
    title: 't',
    html_url: `https://github.com/${repoPath}/pull/${number}`,
    pull_request: { merged_at: merged },
  });
  const out = normalizePrs(
    [
      item('up/stream', 2, '2025-02-01T00:00:00Z'),
      item('Me/own', 3, '2025-01-01T00:00:00Z'),
      item('up/stream', 4, null),
      item('up/stream', 1, '2024-01-01T00:00:00Z'),
    ],
    ['me'],
  );
  assert.deepEqual(out.map((p) => p.number), [1, 2]);
});

test('normalizeRepos drops private and forked repos', () => {
  const base = { html_url: 'u', description: null, created_at: '2024-01-01T00:00:00Z', stargazers_count: 1 };
  const out = normalizeRepos([
    { ...base, full_name: 'me/public', name: 'public', private: false, fork: false },
    { ...base, full_name: 'me/secret', name: 'secret', private: true, fork: false },
    { ...base, full_name: 'me/fork', name: 'fork', private: false, fork: true },
  ]);
  assert.deepEqual(out.map((r) => r.fullName), ['me/public']);
  assert.equal(out[0].description, '');
});

test('parseContributionTotal reads the calendar headline', () => {
  assert.equal(parseContributionTotal('<h2>\n  12,193 contributions\n  in 2026\n</h2>', 2026), 12193);
  assert.equal(parseContributionTotal('<h2>1 contribution in 2023</h2>', 2023), 1);
  assert.equal(parseContributionTotal('<h2>nothing</h2>', 2023), null);
});
