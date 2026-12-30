/** @jest-environment node */
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  isProtectedOrNonPreviewBranch,
  selectBranchesToDelete,
  runCleanup,
} from '../../scripts/cleanup-neon-branches.js';

interface NeonBranch {
  id: string;
  name: string;
  parent_id?: string | null;
  default?: boolean;
  primary?: boolean;
  protected?: boolean;
  created_at?: string;
}

interface MockResponseOptions {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
}

function makeResponse({ status = 200, body = {}, headers = {} }: MockResponseOptions) {
  const normalizedHeaders = new Map<string, string>(
    Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value])
  );
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name: string) => normalizedHeaders.get(name.toLowerCase()) ?? null,
    },
    json: async () => body,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
  };
}

function makeLogger() {
  return {
    log: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  };
}

const noSleep = async () => {};

describe('scripts/cleanup-neon-branches.js', () => {
  const NOW_MS = Date.parse('2026-12-30T00:00:00Z');
  const OLD_ISO = '2026-12-28T00:00:00Z';
  const FRESH_ISO = '2026-12-29T23:00:00Z';

  describe('isProtectedOrNonPreviewBranch', () => {
    it('protects default, primary, protected, and non-preview branches', () => {
      expect(isProtectedOrNonPreviewBranch({ id: '1', name: 'main' })).toBe(true);
      expect(isProtectedOrNonPreviewBranch({ id: '2', name: 'production' })).toBe(true);
      expect(isProtectedOrNonPreviewBranch({ id: '3', name: 'master' })).toBe(true);
      expect(isProtectedOrNonPreviewBranch({ id: '4', name: 'staging' })).toBe(true);
      expect(
        isProtectedOrNonPreviewBranch({ id: '5', name: 'preview/feat/a', default: true })
      ).toBe(true);
      expect(
        isProtectedOrNonPreviewBranch({ id: '6', name: 'preview/feat/b', primary: true })
      ).toBe(true);
      expect(
        isProtectedOrNonPreviewBranch({ id: '7', name: 'preview/feat/c', protected: true })
      ).toBe(true);
      expect(isProtectedOrNonPreviewBranch(null)).toBe(true);
    });

    it('allows unprotected preview/* branches', () => {
      expect(isProtectedOrNonPreviewBranch({ id: '8', name: 'preview/feat/foo' })).toBe(false);
    });
  });

  describe('selectBranchesToDelete', () => {
    it('keeps open PR branches even if targeted or old', () => {
      const neonBranches: NeonBranch[] = [
        { id: 'br-main', name: 'main', default: true, created_at: OLD_ISO },
        { id: 'br-open', name: 'preview/feat/open', created_at: OLD_ISO },
      ];
      const { toDelete, kept } = selectBranchesToDelete({
        neonBranches,
        targetGitBranch: 'feat/open',
        openPrBranches: new Set(['feat/open']),
        liveGitBranches: new Set(['main', 'feat/open']),
        closedPrBranches: new Set(['feat/open']),
        nowMs: NOW_MS,
      });

      expect(toDelete).toHaveLength(0);
      expect(kept.find((k: { branch: NeonBranch }) => k.branch.id === 'br-open')?.reason).toBe(
        'open-pr'
      );
      expect(kept.find((k: { branch: NeonBranch }) => k.branch.id === 'br-main')?.reason).toBe(
        'protected-or-non-preview'
      );
    });

    it('selects target, deleted git branch, and closed PR branch', () => {
      const neonBranches: NeonBranch[] = [
        { id: 'br-target', name: 'preview/feat/target', created_at: FRESH_ISO },
        { id: 'br-gone', name: 'preview/feat/deleted-branch', created_at: FRESH_ISO },
        { id: 'br-closed', name: 'preview/feat/closed-pr', created_at: FRESH_ISO },
      ];
      const { toDelete } = selectBranchesToDelete({
        neonBranches,
        targetGitBranch: 'feat/target',
        openPrBranches: new Set(),
        liveGitBranches: new Set(['main', 'feat/target', 'feat/closed-pr']),
        closedPrBranches: new Set(['feat/closed-pr']),
        nowMs: NOW_MS,
      });

      const byId = new Map<string, string>(
        toDelete.map((item: { branch: NeonBranch; reason: string }) => [item.branch.id, item.reason])
      );
      expect(byId.get('br-target')).toBe('target-closed');
      expect(byId.get('br-gone')).toBe('git-branch-deleted');
      expect(byId.get('br-closed')).toBe('pr-closed');
    });

    it('respects orphanGraceHours for non-PR preview branches', () => {
      const neonBranches: NeonBranch[] = [
        { id: 'br-fresh', name: 'preview/feat/fresh-non-pr', created_at: FRESH_ISO },
        { id: 'br-old', name: 'preview/feat/old-non-pr', created_at: OLD_ISO },
      ];
      const baseArgs = {
        neonBranches,
        openPrBranches: new Set<string>(),
        liveGitBranches: new Set(['main', 'feat/fresh-non-pr', 'feat/old-non-pr']),
        closedPrBranches: new Set<string>(),
        nowMs: NOW_MS,
      };

      const withGrace = selectBranchesToDelete({ ...baseArgs, orphanGraceHours: 6 });
      expect(withGrace.toDelete.map((i: { branch: NeonBranch }) => i.branch.id)).toEqual(['br-old']);
      expect(
        withGrace.kept.find((i: { branch: NeonBranch }) => i.branch.id === 'br-fresh')?.reason
      ).toBe('within-grace-period');

      const immediate = selectBranchesToDelete({ ...baseArgs, orphanGraceHours: 0 });
      expect(immediate.toDelete.map((i: { branch: NeonBranch }) => i.branch.id).sort()).toEqual([
        'br-fresh',
        'br-old',
      ]);
    });

    it('orders child branches before parents and keeps parents with live children', () => {
      const neonBranches: NeonBranch[] = [
        { id: 'br-parent-del', name: 'preview/parent-del', created_at: OLD_ISO },
        {
          id: 'br-child-del',
          name: 'preview/child-del',
          parent_id: 'br-parent-del',
          created_at: OLD_ISO,
        },
        { id: 'br-parent-keep', name: 'preview/parent-keep', created_at: OLD_ISO },
        {
          id: 'br-child-open',
          name: 'preview/child-open',
          parent_id: 'br-parent-keep',
          created_at: OLD_ISO,
        },
      ];

      const { toDelete, kept } = selectBranchesToDelete({
        neonBranches,
        openPrBranches: new Set(['child-open']),
        liveGitBranches: new Set(['main', 'child-open']),
        closedPrBranches: new Set(),
        nowMs: NOW_MS,
      });

      expect(toDelete.map((i: { branch: NeonBranch }) => i.branch.id)).toEqual([
        'br-child-del',
        'br-parent-del',
      ]);
      expect(
        kept.find((i: { branch: NeonBranch }) => i.branch.id === 'br-parent-keep')?.reason
      ).toBe('has-live-child-branch');
    });
  });

  describe('runCleanup', () => {
    it('skips gracefully without calling fetch when Neon secrets are missing', async () => {
      const fetchImpl = jest.fn();
      const logger = makeLogger();
      const result = await runCleanup({
        neonApiKey: '',
        neonProjectId: '',
        fetchImpl,
        sleepImpl: noSleep,
        logger,
      });

      expect(result.skipped).toBe(true);
      expect(fetchImpl).not.toHaveBeenCalled();
      expect(logger.log).toHaveBeenCalledWith(expect.stringContaining('Skipping Neon cleanup'));
    });

    it('paginates Neon and GitHub APIs, retries 423/503, treats 404 as already-deleted, and writes summary', async () => {
      const deleteAttempts: Record<string, number> = {};
      const tmpSummary = path.join(os.tmpdir(), `neon-summary-${Date.now()}.md`);

      const fetchImpl = jest.fn(async (url: string, init?: { method?: string }) => {
        const method = init?.method ?? 'GET';

        if (method === 'GET' && url.includes('/projects/proj-1/branches?limit=100')) {
          if (url.includes('cursor=page2')) {
            return makeResponse({
              body: {
                branches: [
                  { id: 'br-404', name: 'preview/gone-already', created_at: OLD_ISO },
                  { id: 'br-open', name: 'preview/still-open', created_at: OLD_ISO },
                ],
                pagination: {},
              },
            });
          }
          return makeResponse({
            body: {
              branches: [
                { id: 'br-main', name: 'main', default: true, created_at: OLD_ISO },
                { id: 'br-retry', name: 'preview/retry-me', created_at: OLD_ISO },
              ],
              pagination: { next: 'page2' },
            },
          });
        }

        if (method === 'GET' && url.includes('/pulls?state=open')) {
          if (url.includes('page=2')) {
            return makeResponse({ body: [{ head: { ref: 'still-open' } }] });
          }
          return makeResponse({
            body: [{ head: { ref: 'another-open' } }],
            headers: {
              Link: '<https://api.github.com/repos/o/r/pulls?state=open&per_page=100&page=2>; rel="next"',
            },
          });
        }

        if (method === 'GET' && url.includes('/branches?per_page=100')) {
          return makeResponse({ body: [{ name: 'main' }, { name: 'still-open' }] });
        }

        if (method === 'GET' && url.includes('/pulls?state=closed')) {
          return makeResponse({ body: [{ head: { ref: 'retry-me' } }] });
        }

        if (method === 'DELETE' && url.endsWith('/branches/br-retry')) {
          deleteAttempts['br-retry'] = (deleteAttempts['br-retry'] ?? 0) + 1;
          if (deleteAttempts['br-retry'] === 1) return makeResponse({ status: 423, body: 'locked' });
          if (deleteAttempts['br-retry'] === 2) {
            return makeResponse({ status: 503, body: 'unavailable' });
          }
          return makeResponse({ status: 200, body: {} });
        }

        if (method === 'DELETE' && url.endsWith('/branches/br-404')) {
          return makeResponse({ status: 404, body: 'not found' });
        }

        throw new Error(`Unexpected request: ${method} ${url}`);
      });

      try {
        const result = await runCleanup({
          neonApiKey: 'secret-key',
          neonProjectId: 'proj-1',
          repository: 'o/r',
          githubToken: 'gh-token',
          summaryFilePath: tmpSummary,
          nowMs: NOW_MS,
          fetchImpl,
          sleepImpl: noSleep,
          logger: makeLogger(),
        });

        expect(result.skipped).toBe(false);
        expect(result.totalBranches).toBe(4);
        expect(result.deleted.map((i: { branch: NeonBranch }) => i.branch.id)).toEqual(['br-retry']);
        expect(result.alreadyDeleted.map((i: { branch: NeonBranch }) => i.branch.id)).toEqual([
          'br-404',
        ]);
        expect(result.errors).toHaveLength(0);
        expect(deleteAttempts['br-retry']).toBe(3);

        const summary = fs.readFileSync(tmpSummary, 'utf8');
        expect(summary).toContain('Neon Branch Cleanup Summary');
        expect(summary).toContain('preview/retry-me');
        expect(summary).toContain('preview/gone-already');
      } finally {
        if (fs.existsSync(tmpSummary)) {
          fs.unlinkSync(tmpSummary);
        }
      }
    });

    it('issues zero DELETE calls in dryRun mode', async () => {
      const fetchImpl = jest.fn(async (url: string, init?: { method?: string }) => {
        if ((init?.method ?? 'GET') === 'DELETE') {
          throw new Error('DELETE must not be called during dry run');
        }
        if (url.includes('/projects/proj-1/branches')) {
          return makeResponse({
            body: {
              branches: [
                { id: 'br-main', name: 'main', default: true },
                { id: 'br-stale', name: 'preview/stale', created_at: OLD_ISO },
              ],
              pagination: {},
            },
          });
        }
        if (url.includes('/pulls?state=open')) return makeResponse({ body: [] });
        if (url.includes('/branches?per_page=100')) return makeResponse({ body: [{ name: 'main' }] });
        if (url.includes('/pulls?state=closed')) return makeResponse({ body: [] });
        throw new Error(`Unexpected request: ${url}`);
      });

      const result = await runCleanup({
        neonApiKey: 'secret-key',
        neonProjectId: 'proj-1',
        repository: 'o/r',
        dryRun: true,
        nowMs: NOW_MS,
        fetchImpl,
        sleepImpl: noSleep,
        logger: makeLogger(),
      });

      expect(result.dryRunMatches.map((i: { branch: NeonBranch }) => i.branch.id)).toEqual([
        'br-stale',
      ]);
      expect(result.deleted).toHaveLength(0);
      expect(result.errors).toHaveLength(0);
    });

    it('falls back to explicit targetGitBranch on GitHub error, and throws on pure sweep', async () => {
      const makeFailingGhFetch = () =>
        jest.fn(async (url: string, init?: { method?: string }) => {
          const method = init?.method ?? 'GET';
          if (method === 'GET' && url.includes('/projects/proj-1/branches')) {
            return makeResponse({
              body: {
                branches: [
                  { id: 'br-main', name: 'main', default: true },
                  { id: 'br-target', name: 'preview/feat/x', created_at: OLD_ISO },
                  { id: 'br-other', name: 'preview/feat/y', created_at: OLD_ISO },
                ],
                pagination: {},
              },
            });
          }
          if (url.includes('api.github.com')) {
            return makeResponse({ status: 500, body: 'github down' });
          }
          if (method === 'DELETE' && url.endsWith('/branches/br-target')) {
            return makeResponse({ status: 204, body: '' });
          }
          throw new Error(`Unexpected request: ${method} ${url}`);
        });

      const fallbackLogger = makeLogger();
      const fallbackResult = await runCleanup({
        neonApiKey: 'secret-key',
        neonProjectId: 'proj-1',
        repository: 'o/r',
        targetGitBranch: 'feat/x',
        nowMs: NOW_MS,
        fetchImpl: makeFailingGhFetch(),
        sleepImpl: noSleep,
        logger: fallbackLogger,
      });

      expect(fallbackResult.deleted.map((i: { branch: NeonBranch }) => i.branch.id)).toEqual([
        'br-target',
      ]);
      expect(fallbackLogger.warn).toHaveBeenCalledWith(
        expect.stringContaining('Falling back to explicit target')
      );

      await expect(
        runCleanup({
          neonApiKey: 'secret-key',
          neonProjectId: 'proj-1',
          repository: 'o/r',
          targetGitBranch: '',
          nowMs: NOW_MS,
          fetchImpl: makeFailingGhFetch(),
          sleepImpl: noSleep,
          logger: makeLogger(),
        })
      ).rejects.toThrow('GitHub API request failed');
    });
  });

  describe('cleanup-neon-branches workflow contract', () => {
    it('does not use pull_request_target and configures all triggers and script execution', () => {
      const workflowPath = path.resolve(
        __dirname,
        '../../.github/workflows/cleanup-neon-branches.yml'
      );
      const content = fs.readFileSync(workflowPath, 'utf8');
      const uncommentedContent = content
        .split('\n')
        .filter((line) => !line.trim().startsWith('#'))
        .join('\n');

      expect(uncommentedContent).not.toContain('pull_request_target');
      expect(uncommentedContent).not.toContain('neondatabase/delete-branch-action');
      expect(uncommentedContent).toContain('pull_request:');
      expect(uncommentedContent).toContain('delete:');
      expect(uncommentedContent).toContain('schedule:');
      expect(uncommentedContent).toContain('workflow_dispatch:');
      expect(uncommentedContent).toContain('node scripts/cleanup-neon-branches.js');
    });
  });
});
