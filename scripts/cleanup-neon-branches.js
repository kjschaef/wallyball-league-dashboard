'use strict';

const fs = require('fs');

const DEFAULT_NEON_API_HOST = 'https://console.neon.tech/api/v2';
const DEFAULT_GITHUB_API_BASE = 'https://api.github.com';
const DEFAULT_PREVIEW_PREFIX = 'preview/';
const DEFAULT_ORPHAN_GRACE_HOURS = 6;
const RETRYABLE_STATUSES = new Set([423, 429, 500, 502, 503, 504]);
const PROTECTED_BRANCH_NAMES = new Set(['main', 'production', 'master']);

function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeBaseUrl(url) {
  return String(url || '').replace(/\/+$/, '');
}

function parseOrphanGraceHours(rawValue) {
  if (rawValue === undefined || rawValue === null || String(rawValue).trim() === '') {
    return DEFAULT_ORPHAN_GRACE_HOURS;
  }
  const parsed = Number(rawValue);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return DEFAULT_ORPHAN_GRACE_HOURS;
  }
  return parsed;
}

function isProtectedOrNonPreviewBranch(branch, prefix = DEFAULT_PREVIEW_PREFIX) {
  if (!branch || typeof branch.name !== 'string') {
    return true;
  }
  if (!branch.name.startsWith(prefix)) {
    return true;
  }
  if (branch.default === true || branch.primary === true || branch.protected === true) {
    return true;
  }
  if (PROTECTED_BRANCH_NAMES.has(branch.name)) {
    return true;
  }
  return false;
}

async function fetchWithRetry(
  url,
  options,
  {
    fetchImpl = globalThis.fetch,
    sleepImpl = defaultSleep,
    maxRetries = 3,
    retryDelaysMs = [2000, 5000, 10000],
  } = {}
) {
  let lastError;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetchImpl(url, options);
      if (!RETRYABLE_STATUSES.has(response.status) || attempt === maxRetries) {
        return response;
      }
    } catch (error) {
      lastError = error;
      if (attempt === maxRetries) {
        throw error;
      }
    }
    const delayMs =
      retryDelaysMs[attempt] !== undefined
        ? retryDelaysMs[attempt]
        : retryDelaysMs[retryDelaysMs.length - 1] || 0;
    if (delayMs > 0) {
      await sleepImpl(delayMs);
    }
  }
  throw lastError || new Error(`Request failed after retries: ${url}`);
}

async function safeReadSnippet(response) {
  try {
    const text = await response.text();
    return text.slice(0, 300);
  } catch {
    return '';
  }
}

async function listNeonBranches({
  apiHost = DEFAULT_NEON_API_HOST,
  projectId,
  apiKey,
  fetchImpl,
  sleepImpl,
}) {
  const baseHost = normalizeBaseUrl(apiHost);
  const encodedProjectId = encodeURIComponent(projectId);
  const branches = [];
  const seenCursors = new Set();
  let cursor = '';
  const maxPages = 50;

  for (let page = 0; page < maxPages; page++) {
    let url = `${baseHost}/projects/${encodedProjectId}/branches?limit=100`;
    if (cursor) {
      url += `&cursor=${encodeURIComponent(cursor)}`;
    }
    const response = await fetchWithRetry(
      url,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: 'application/json',
        },
      },
      { fetchImpl, sleepImpl }
    );

    if (!response.ok) {
      const snippet = await safeReadSnippet(response);
      throw new Error(
        `Failed to list Neon branches (HTTP ${response.status})${snippet ? `: ${snippet}` : ''}`
      );
    }

    const data = await response.json();
    if (Array.isArray(data.branches)) {
      branches.push(...data.branches);
    }

    const nextCursor = data.pagination && typeof data.pagination.next === 'string'
      ? data.pagination.next
      : '';
    if (!nextCursor || seenCursors.has(nextCursor)) {
      break;
    }
    seenCursors.add(nextCursor);
    cursor = nextCursor;
  }

  return branches;
}

async function deleteNeonBranch({
  apiHost = DEFAULT_NEON_API_HOST,
  projectId,
  branchId,
  apiKey,
  fetchImpl,
  sleepImpl,
}) {
  const baseHost = normalizeBaseUrl(apiHost);
  const url = `${baseHost}/projects/${encodeURIComponent(projectId)}/branches/${encodeURIComponent(branchId)}`;
  const response = await fetchWithRetry(
    url,
    {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json',
      },
    },
    { fetchImpl, sleepImpl }
  );

  if (response.status === 200 || response.status === 202 || response.status === 204) {
    return { status: 'deleted' };
  }
  if (response.status === 404) {
    return { status: 'already-deleted' };
  }
  const message = await safeReadSnippet(response);
  return { status: 'error', httpStatus: response.status, message };
}

function parseNextLink(linkHeader) {
  if (!linkHeader || typeof linkHeader !== 'string') {
    return '';
  }
  const parts = linkHeader.split(',');
  for (const part of parts) {
    const match = part.match(/<([^>]+)>\s*;\s*rel="next"/i);
    if (match && match[1]) {
      return match[1];
    }
  }
  return '';
}

async function listGitHubPaginated(
  initialUrl,
  { githubToken = '', fetchImpl, sleepImpl, maxPages = 20 } = {}
) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'wallyball-neon-cleanup',
  };
  if (githubToken) {
    headers.Authorization = `Bearer ${githubToken}`;
  }

  const items = [];
  const visited = new Set();
  let url = initialUrl;

  for (let page = 0; page < maxPages && url; page++) {
    if (visited.has(url)) {
      break;
    }
    visited.add(url);

    const response = await fetchWithRetry(
      url,
      { method: 'GET', headers },
      { fetchImpl, sleepImpl }
    );
    if (!response.ok) {
      const snippet = await safeReadSnippet(response);
      throw new Error(
        `GitHub API request failed for ${url} (HTTP ${response.status})${snippet ? `: ${snippet}` : ''}`
      );
    }

    const data = await response.json();
    if (Array.isArray(data)) {
      items.push(...data);
    }

    const linkHeader = response.headers && typeof response.headers.get === 'function'
      ? response.headers.get('link')
      : '';
    url = parseNextLink(linkHeader);
  }

  return items;
}

async function fetchGitHubRepoState({
  githubApiBase = DEFAULT_GITHUB_API_BASE,
  repository,
  githubToken = '',
  fetchImpl,
  sleepImpl,
}) {
  const base = normalizeBaseUrl(githubApiBase);
  const [openPrs, branches, closedPrs] = await Promise.all([
    listGitHubPaginated(`${base}/repos/${repository}/pulls?state=open&per_page=100`, {
      githubToken,
      fetchImpl,
      sleepImpl,
    }),
    listGitHubPaginated(`${base}/repos/${repository}/branches?per_page=100`, {
      githubToken,
      fetchImpl,
      sleepImpl,
    }),
    listGitHubPaginated(
      `${base}/repos/${repository}/pulls?state=closed&sort=updated&direction=desc&per_page=100`,
      { githubToken, fetchImpl, sleepImpl, maxPages: 1 }
    ),
  ]);

  const openPrBranches = new Set();
  for (const pr of openPrs) {
    if (pr && pr.head && typeof pr.head.ref === 'string') {
      openPrBranches.add(pr.head.ref);
    }
  }

  const liveGitBranches = new Set();
  for (const branch of branches) {
    if (branch && typeof branch.name === 'string') {
      liveGitBranches.add(branch.name);
    }
  }

  const closedPrBranches = new Set();
  for (const pr of closedPrs) {
    if (pr && pr.head && typeof pr.head.ref === 'string') {
      closedPrBranches.add(pr.head.ref);
    }
  }

  return { openPrBranches, liveGitBranches, closedPrBranches };
}

function selectBranchesToDelete({
  neonBranches,
  targetGitBranch = '',
  openPrBranches = null,
  liveGitBranches = null,
  closedPrBranches = null,
  reconcileOrphans = true,
  orphanGraceHours = DEFAULT_ORPHAN_GRACE_HOURS,
  nowMs = Date.now(),
  prefix = DEFAULT_PREVIEW_PREFIX,
}) {
  const targetNeonName = targetGitBranch ? `${prefix}${targetGitBranch}` : null;
  const candidateMap = new Map();
  const kept = [];

  for (const branch of neonBranches) {
    if (isProtectedOrNonPreviewBranch(branch, prefix)) {
      kept.push({ branch, reason: 'protected-or-non-preview' });
      continue;
    }

    const gitBranch = branch.name.slice(prefix.length);

    if (openPrBranches && openPrBranches.has(gitBranch)) {
      kept.push({ branch, reason: 'open-pr' });
      continue;
    }

    if (targetNeonName && branch.name === targetNeonName) {
      candidateMap.set(branch.id, { branch, reason: 'target-closed' });
      continue;
    }

    if (reconcileOrphans && liveGitBranches && closedPrBranches) {
      if (!liveGitBranches.has(gitBranch)) {
        candidateMap.set(branch.id, { branch, reason: 'git-branch-deleted' });
        continue;
      }
      if (closedPrBranches.has(gitBranch)) {
        candidateMap.set(branch.id, { branch, reason: 'pr-closed' });
        continue;
      }
      const createdMs = Date.parse(branch.created_at);
      if (
        orphanGraceHours <= 0 ||
        (Number.isFinite(createdMs) && nowMs - createdMs >= orphanGraceHours * 3600_000)
      ) {
        candidateMap.set(branch.id, { branch, reason: 'stale-non-pr-branch' });
        continue;
      }
      kept.push({ branch, reason: 'within-grace-period' });
      continue;
    }

    kept.push({ branch, reason: 'not-targeted' });
  }

  // Build parent -> children map across all Neon branches so we never delete a parent
  // that still has a live child branch we are keeping.
  const childrenByParentId = new Map();
  for (const branch of neonBranches) {
    if (!branch || !branch.parent_id) {
      continue;
    }
    if (!childrenByParentId.has(branch.parent_id)) {
      childrenByParentId.set(branch.parent_id, []);
    }
    childrenByParentId.get(branch.parent_id).push(branch);
  }

  let removedParent = true;
  while (removedParent) {
    removedParent = false;
    for (const [branchId, entry] of Array.from(candidateMap.entries())) {
      const children = childrenByParentId.get(branchId) || [];
      const hasLiveChild = children.some((child) => !candidateMap.has(child.id));
      if (hasLiveChild) {
        candidateMap.delete(branchId);
        kept.push({ branch: entry.branch, reason: 'has-live-child-branch' });
        removedParent = true;
      }
    }
  }

  // Sort remaining candidates by depth descending so children are deleted before parents.
  function computeDepth(branch) {
    let depth = 0;
    const visited = new Set([branch.id]);
    let parentId = branch.parent_id;
    while (parentId && candidateMap.has(parentId) && !visited.has(parentId)) {
      visited.add(parentId);
      depth += 1;
      parentId = candidateMap.get(parentId).branch.parent_id;
    }
    return depth;
  }

  const toDelete = Array.from(candidateMap.values()).sort(
    (a, b) => computeDepth(b.branch) - computeDepth(a.branch)
  );

  return { toDelete, kept };
}

function buildMarkdownSummary({
  dryRun,
  totalBranches,
  deleted,
  alreadyDeleted,
  dryRunMatches,
  errors,
  kept,
}) {
  const lines = [
    '### Neon Branch Cleanup Summary',
    '',
    `- **Mode:** ${dryRun ? 'Dry run (no deletions performed)' : 'Live cleanup'}`,
    `- **Total Neon branches inspected:** ${totalBranches}`,
    `- **Deleted:** ${deleted.length}`,
    `- **Already deleted (404):** ${alreadyDeleted.length}`,
    `- **Planned (dry run):** ${dryRunMatches.length}`,
    `- **Kept:** ${kept.length}`,
    `- **Errors:** ${errors.length}`,
  ];

  const actionRows = [
    ...deleted.map((item) => [item.branch.name, item.branch.id, item.reason, 'deleted']),
    ...alreadyDeleted.map((item) => [
      item.branch.name,
      item.branch.id,
      item.reason,
      'already-deleted',
    ]),
    ...dryRunMatches.map((item) => [item.branch.name, item.branch.id, item.reason, 'dry-run']),
    ...errors.map((item) => [
      item.branch.name,
      item.branch.id,
      item.reason,
      `error (HTTP ${item.httpStatus})`,
    ]),
  ];

  if (actionRows.length > 0) {
    lines.push('', '| Branch | ID | Reason | Outcome |', '| :--- | :--- | :--- | :--- |');
    for (const [name, id, reason, outcome] of actionRows) {
      lines.push(`| \`${name}\` | \`${id}\` | ${reason} | ${outcome} |`);
    }
  }

  lines.push('');
  return lines.join('\n');
}

async function runCleanup(config = {}) {
  const neonApiKey = config.neonApiKey ?? process.env.NEON_API_KEY ?? '';
  const neonProjectId = config.neonProjectId ?? process.env.NEON_PROJECT_ID ?? '';
  const neonApiHost = config.neonApiHost ?? process.env.NEON_API_HOST ?? DEFAULT_NEON_API_HOST;
  const githubApiBase = config.githubApiBase ?? process.env.GITHUB_API_URL ?? DEFAULT_GITHUB_API_BASE;
  const githubToken = config.githubToken ?? process.env.GITHUB_TOKEN ?? '';
  const repository = config.repository ?? process.env.GITHUB_REPOSITORY ?? '';
  const targetGitBranch = String(config.targetGitBranch ?? process.env.TARGET_GIT_BRANCH ?? '').trim();
  const reconcileOrphansInitial =
    config.reconcileOrphans !== undefined
      ? Boolean(config.reconcileOrphans)
      : process.env.RECONCILE_ORPHANS !== 'false';
  const orphanGraceHours =
    config.orphanGraceHours !== undefined
      ? config.orphanGraceHours
      : parseOrphanGraceHours(
          process.env.WORKFLOW_ORPHAN_GRACE_HOURS ?? process.env.ORPHAN_GRACE_HOURS
        );
  const dryRun =
    config.dryRun !== undefined
      ? Boolean(config.dryRun)
      : process.env.WORKFLOW_DRY_RUN === 'true' || process.env.DRY_RUN === 'true';
  const summaryFilePath = config.summaryFilePath ?? process.env.GITHUB_STEP_SUMMARY ?? '';
  const nowMs = config.nowMs ?? Date.now();
  const prefix = config.prefix ?? DEFAULT_PREVIEW_PREFIX;
  const fetchImpl = config.fetchImpl ?? globalThis.fetch;
  const sleepImpl = config.sleepImpl ?? defaultSleep;
  const logger = config.logger ?? console;

  if (!neonApiKey || !neonProjectId) {
    logger.log(
      'Skipping Neon cleanup: NEON_API_KEY or NEON_PROJECT_ID is not set (expected on fork PRs).'
    );
    return {
      skipped: true,
      totalBranches: 0,
      deleted: [],
      alreadyDeleted: [],
      dryRunMatches: [],
      errors: [],
      kept: [],
    };
  }

  const neonBranches = await listNeonBranches({
    apiHost: neonApiHost,
    projectId: neonProjectId,
    apiKey: neonApiKey,
    fetchImpl,
    sleepImpl,
  });

  let reconcileOrphans = reconcileOrphansInitial;
  let openPrBranches = null;
  let liveGitBranches = null;
  let closedPrBranches = null;

  if (reconcileOrphans && repository) {
    try {
      const state = await fetchGitHubRepoState({
        githubApiBase,
        repository,
        githubToken,
        fetchImpl,
        sleepImpl,
      });
      openPrBranches = state.openPrBranches;
      liveGitBranches = state.liveGitBranches;
      closedPrBranches = state.closedPrBranches;
    } catch (error) {
      if (targetGitBranch) {
        logger.warn(
          `Warning: Failed to fetch GitHub repository state (${error.message}). Falling back to explicit target '${targetGitBranch}' only.`
        );
        reconcileOrphans = false;
      } else {
        throw error;
      }
    }
  }

  const { toDelete, kept } = selectBranchesToDelete({
    neonBranches,
    targetGitBranch,
    openPrBranches,
    liveGitBranches,
    closedPrBranches,
    reconcileOrphans,
    orphanGraceHours,
    nowMs,
    prefix,
  });

  const deleted = [];
  const alreadyDeleted = [];
  const dryRunMatches = [];
  const errors = [];

  for (const entry of toDelete) {
    const { branch, reason } = entry;
    if (dryRun) {
      logger.log(`[DRY RUN] Would delete ${branch.name} (${branch.id}) [${reason}]`);
      dryRunMatches.push(entry);
      continue;
    }

    try {
      const outcome = await deleteNeonBranch({
        apiHost: neonApiHost,
        projectId: neonProjectId,
        branchId: branch.id,
        apiKey: neonApiKey,
        fetchImpl,
        sleepImpl,
      });
      if (outcome.status === 'deleted') {
        logger.log(`Deleted ${branch.name} (${branch.id}) [${reason}]`);
        deleted.push(entry);
      } else if (outcome.status === 'already-deleted') {
        logger.log(`Already deleted ${branch.name} (${branch.id}) [${reason}]`);
        alreadyDeleted.push(entry);
      } else {
        logger.error(
          `Failed to delete ${branch.name} (${branch.id}) [${reason}]: HTTP ${outcome.httpStatus} ${outcome.message}`
        );
        errors.push({ ...entry, httpStatus: outcome.httpStatus, message: outcome.message });
      }
    } catch (error) {
      logger.error(
        `Failed to delete ${branch.name} (${branch.id}) [${reason}]: ${error.message}`
      );
      errors.push({ ...entry, httpStatus: 0, message: error.message });
    }
  }

  logger.log(
    `Neon cleanup complete: total=${neonBranches.length}, deleted=${deleted.length}, alreadyDeleted=${alreadyDeleted.length}, dryRunMatches=${dryRunMatches.length}, kept=${kept.length}, errors=${errors.length}`
  );

  if (summaryFilePath) {
    try {
      const markdown = buildMarkdownSummary({
        dryRun,
        totalBranches: neonBranches.length,
        deleted,
        alreadyDeleted,
        dryRunMatches,
        errors,
        kept,
      });
      fs.appendFileSync(summaryFilePath, `${markdown}\n`, 'utf8');
    } catch (error) {
      logger.warn(`Warning: Failed to write step summary: ${error.message}`);
    }
  }

  return {
    skipped: false,
    totalBranches: neonBranches.length,
    deleted,
    alreadyDeleted,
    dryRunMatches,
    errors,
    kept,
  };
}

async function main() {
  const result = await runCleanup();
  if (result.errors.length > 0) {
    process.exitCode = 1;
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Fatal error in Neon branch cleanup: ${error.message}`);
    process.exit(1);
  });
}

module.exports = {
  DEFAULT_NEON_API_HOST,
  DEFAULT_PREVIEW_PREFIX,
  DEFAULT_ORPHAN_GRACE_HOURS,
  RETRYABLE_STATUSES,
  isProtectedOrNonPreviewBranch,
  fetchWithRetry,
  listNeonBranches,
  deleteNeonBranch,
  listGitHubPaginated,
  fetchGitHubRepoState,
  selectBranchesToDelete,
  runCleanup,
};
