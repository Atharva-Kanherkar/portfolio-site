#!/usr/bin/env node
// Refreshes src/data/github-timeline.json from PUBLIC GitHub data only.
//
//   npm run timeline:sync            # fail loudly
//   node scripts/sync-github-timeline.mjs --soft   # prebuild: warn and keep the snapshot
//
// Set GITHUB_TOKEN for higher rate limits. Even with a token that can see
// private repos, nothing private is written: PR search is pinned to
// `is:public`, and repo lists drop anything marked private or forked.

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export const LOGIN = 'Atharva-Kanherkar';
/** Accounts the author owns. PRs into these are not upstream contributions. */
export const OWN_ACCOUNTS = ['Atharva-Kanherkar', 'agentclash'];
/** Orgs whose public repos count as the author's own launches. */
export const OWN_ORGS = ['agentclash'];

const OUT = fileURLToPath(new URL('../src/data/github-timeline.json', import.meta.url));
const API = 'https://api.github.com';

function headers() {
  const h = {
    'User-Agent': 'portfolio-site-timeline',
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

async function getJson(url) {
  const res = await fetch(url, { headers: headers(), signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`GET ${url} -> ${res.status}`);
  return res.json();
}

export function normalizePrs(items, ownAccounts = OWN_ACCOUNTS) {
  const own = new Set(ownAccounts.map((a) => a.toLowerCase()));
  return items
    .filter((item) => item.pull_request?.merged_at)
    .map((item) => {
      const parts = item.repository_url.split('/');
      const repo = `${parts.at(-2)}/${parts.at(-1)}`;
      return {
        repo,
        number: item.number,
        title: item.title,
        url: item.html_url,
        mergedAt: item.pull_request.merged_at,
      };
    })
    .filter((pr) => !own.has(pr.repo.split('/')[0].toLowerCase()))
    .sort((a, b) => a.mergedAt.localeCompare(b.mergedAt));
}

export function normalizeRepos(items) {
  return items
    .filter((repo) => repo.private === false && repo.fork === false)
    .map((repo) => ({
      fullName: repo.full_name,
      name: repo.name,
      url: repo.html_url,
      description: repo.description ?? '',
      createdAt: repo.created_at,
      stars: repo.stargazers_count ?? 0,
    }))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function parseContributionTotal(html, year) {
  const match = html.match(new RegExp(`([\\d,]+)\\s+contributions?\\s+in\\s+${year}`, 'i'));
  return match ? Number(match[1].replace(/,/g, '')) : null;
}

async function fetchMergedPrs() {
  const q = [
    `author:${LOGIN}`,
    'type:pr',
    'is:merged',
    'is:public',
    ...OWN_ACCOUNTS.map((a) => `-user:${a}`),
  ].join(' ');
  const items = [];
  for (let page = 1; page <= 10; page++) {
    const url = `${API}/search/issues?q=${encodeURIComponent(q)}&sort=created&order=asc&per_page=100&page=${page}`;
    const json = await getJson(url);
    items.push(...json.items);
    if (json.items.length < 100) break;
  }
  return normalizePrs(items);
}

async function fetchRepoPages(path) {
  const items = [];
  for (let page = 1; page <= 10; page++) {
    const sep = path.includes('?') ? '&' : '?';
    const json = await getJson(`${API}${path}${sep}per_page=100&page=${page}`);
    items.push(...json);
    if (json.length < 100) break;
  }
  return items;
}

async function fetchContributions(year) {
  const url = `https://github.com/users/${LOGIN}/contributions?from=${year}-01-01&to=${year}-12-31`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; PortfolioTimeline/1.0)', Accept: 'text/html' },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`GET ${url} -> ${res.status}`);
  return parseContributionTotal(await res.text(), year);
}

async function readPrevious() {
  try {
    return JSON.parse(await readFile(OUT, 'utf8'));
  } catch {
    return null;
  }
}

export async function sync() {
  const previous = await readPrevious();
  const user = await getJson(`${API}/users/${LOGIN}`);
  const [mergedPrs, userRepos, ...orgRepos] = await Promise.all([
    fetchMergedPrs(),
    fetchRepoPages(`/users/${LOGIN}/repos?type=owner`),
    ...OWN_ORGS.map((org) => fetchRepoPages(`/orgs/${org}/repos?type=public`)),
  ]);

  const firstYear = Number(user.created_at.slice(0, 4));
  const lastYear = new Date().getUTCFullYear();
  const contributionsByYear = {};
  for (let year = firstYear; year <= lastYear; year++) {
    let total = null;
    try {
      total = await fetchContributions(year);
    } catch (error) {
      console.warn(`[timeline] contributions ${year}: ${error.message}`);
    }
    total ??= previous?.contributionsByYear?.[String(year)] ?? null;
    if (total !== null) contributionsByYear[String(year)] = total;
  }

  const snapshot = {
    login: user.login,
    profileUrl: user.html_url,
    joinedAt: user.created_at,
    generatedAt: new Date().toISOString(),
    contributionsByYear,
    mergedPrs,
    repos: normalizeRepos([...userRepos, ...orgRepos.flat()]),
  };

  await writeFile(OUT, `${JSON.stringify(snapshot, null, 2)}\n`);
  console.log(
    `[timeline] wrote ${snapshot.mergedPrs.length} merged PRs, ${snapshot.repos.length} repos, ` +
      `${Object.keys(contributionsByYear).length} years -> src/data/github-timeline.json`,
  );
  return snapshot;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const soft = process.argv.includes('--soft');
  sync().catch((error) => {
    if (soft) {
      console.warn(`[timeline] sync skipped, keeping committed snapshot: ${error.message}`);
      return;
    }
    console.error(error);
    process.exitCode = 1;
  });
}
