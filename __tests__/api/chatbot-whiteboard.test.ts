import fs from 'fs';
import { NextRequest } from 'next/server';
import { POST as parsePOST } from '../../app/api/chatbot/whiteboard/route';
import { POST as logPOST } from '../../app/api/chatbot/whiteboard/log/route';
import { resetRateLimit } from '../../app/lib/rateLimit';
import type { WhiteboardMatch } from '../../app/lib/whiteboard';
import {
  WHITEBOARD_FIXTURES,
  WHITEBOARD_ROSTER,
  getWhiteboardFixture,
} from '../../tests/fixtures/whiteboard/fixtures';

const mockAnalyzeWhiteboardScores = jest.fn();
const mockSql = jest.fn();

jest.mock('@/app/lib/openai', () => ({
  analyzeWhiteboardScores: (...args: unknown[]) => mockAnalyzeWhiteboardScores(...args),
}));

jest.mock('@neondatabase/serverless', () => ({
  neon: () => (...args: unknown[]) => mockSql(...args),
}));

const mockImageFile = {
  size: 1024,
  arrayBuffer: async () => new Uint8Array([1, 2, 3, 4]).buffer,
} as unknown as File;

function loadFixtureFile(filename: string, filePath: string): { file: File; buffer: Buffer } {
  const buffer = fs.readFileSync(filePath);
  const file = {
    name: filename,
    type: 'image/jpeg',
    size: buffer.byteLength,
    arrayBuffer: async () => Uint8Array.from(buffer).buffer,
  } as unknown as File;
  return { file, buffer };
}

describe('Whiteboard API routes', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    resetRateLimit();
    process.env = { ...originalEnv, DATABASE_URL: 'postgres://test' };
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    process.env = originalEnv;
    jest.restoreAllMocks();
  });

  describe('POST /api/chatbot/whiteboard', () => {
    it('returns 400 when image is missing', async () => {
      const req = {
        headers: new Headers(),
        formData: async () => ({ get: () => null }),
      } as unknown as NextRequest;

      const res = await parsePOST(req);
      expect(res.status).toBe(400);
    });

    it('returns 413 when uploaded image exceeds 10 MB', async () => {
      const oversizedFile = {
        name: 'huge.jpg',
        type: 'image/jpeg',
        size: 10 * 1024 * 1024 + 1,
        arrayBuffer: async () => new ArrayBuffer(0),
      } as unknown as File;

      const req = {
        headers: new Headers(),
        formData: async () => ({
          get: (key: string) => (key === 'image' ? oversizedFile : null),
        }),
      } as unknown as NextRequest;

      const res = await parsePOST(req);
      expect(res.status).toBe(413);
      expect(mockAnalyzeWhiteboardScores).not.toHaveBeenCalled();
    });

    it('parses whiteboard image with roster context and returns normalized matches', async () => {
      mockSql.mockResolvedValueOnce([
        { name: 'Nate' },
        { name: 'Ben' },
        { name: 'Keith' },
        { name: 'Hal' },
        { name: 'Mark' },
        { name: 'Vamsi' },
      ]);

      mockAnalyzeWhiteboardScores.mockResolvedValueOnce({
        matches: [
          {
            matchNumber: 1,
            teamOne: { players: ['Nate', 'Ben', 'Keith'] },
            teamTwo: { players: ['Hal', 'Mark', 'Vamsi'] },
            games: [
              { teamOneScore: 5, teamTwoScore: 11 },
              { teamOneScore: 11, teamTwoScore: 6 },
              { teamOneScore: 11, teamTwoScore: 7 },
            ],
            played: true,
          },
        ],
      });

      const req = {
        headers: new Headers(),
        formData: async () => ({
          get: (key: string) => (key === 'image' ? mockImageFile : null),
        }),
      } as unknown as NextRequest;

      const res = await parsePOST(req);
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.type).toBe('whiteboard_results');
      expect(mockAnalyzeWhiteboardScores).toHaveBeenCalledWith(
        expect.any(Buffer),
        ['Nate', 'Ben', 'Keith', 'Hal', 'Mark', 'Vamsi']
      );
      expect(data.additionalData.matches).toHaveLength(1);
      expect(data.additionalData.matches[0].needsReview).toBe(false);
    });
  });

  describe('POST /api/chatbot/whiteboard/log', () => {
    it('logs confirmed matches and inserts per-game scores', async () => {
      mockSql
        .mockResolvedValueOnce([
          { id: 1, name: 'Nate' },
          { id: 2, name: 'Ben' },
          { id: 3, name: 'Keith' },
          { id: 4, name: 'Hal' },
          { id: 5, name: 'Mark' },
          { id: 6, name: 'Vamsi' },
        ])
        .mockResolvedValueOnce([{ id: 101 }])
        .mockResolvedValue([]);

      const req = {
        headers: new Headers(),
        json: async () => ({
          date: '2026-10-23',
          matches: [
            {
              teamOnePlayers: ['Nate', 'Ben', 'Keith'],
              teamTwoPlayers: ['Hal', 'Mark', 'Vamsi'],
              games: [
                { teamOneScore: 5, teamTwoScore: 11 },
                { teamOneScore: 11, teamTwoScore: 6 },
                { teamOneScore: 11, teamTwoScore: 7 },
              ],
            },
          ],
        }),
      } as unknown as NextRequest;

      const res = await logPOST(req);
      const data = await res.json();

      expect(res.status).toBe(201);
      expect(data.logged).toEqual([
        { id: 101, teamOneGamesWon: 2, teamTwoGamesWon: 1, gameCount: 3 },
      ]);
    });

    it('creates confirmed newPlayers and ignores inactive duplicates when resolving names', async () => {
      mockSql
        .mockResolvedValueOnce([
          { id: 1, name: 'Nate King', is_active: null, deleted_at: null },
          { id: 2, name: 'Ben Tenzer', is_active: null, deleted_at: null },
          { id: 18, name: 'Ben H.', is_active: false, deleted_at: null },
          { id: 3, name: 'Keith Schaefer', is_active: null, deleted_at: null },
          { id: 5, name: 'Mark Cathy', is_active: null, deleted_at: null },
          { id: 6, name: 'Vamsi Muktevi', is_active: null, deleted_at: null },
        ])
        .mockResolvedValueOnce([
          { id: 77, name: 'Hal', is_active: true, deleted_at: null },
        ])
        .mockResolvedValueOnce([{ id: 102 }])
        .mockResolvedValue([]);

      const req = {
        headers: new Headers(),
        json: async () => ({
          date: '2026-10-23',
          newPlayers: ['Hal'],
          matches: [
            {
              teamOnePlayers: ['Nate', 'Ben', 'Keith'],
              teamTwoPlayers: ['Hal', 'Mark', 'Vamsi'],
              games: [{ teamOneScore: 11, teamTwoScore: 7 }],
            },
          ],
        }),
      } as unknown as NextRequest;

      const res = await logPOST(req);
      const data = await res.json();

      expect(res.status).toBe(201);
      expect(data.logged).toEqual([
        { id: 102, teamOneGamesWon: 1, teamTwoGamesWon: 0, gameCount: 1 },
      ]);
    });
  });

  describe('real whiteboard photo parse -> log round-trip', () => {
    const rosterRows = WHITEBOARD_ROSTER.map((name, idx) => ({
      id: idx + 1,
      name,
      is_active: true,
      deleted_at: null,
    }));

    test.each(WHITEBOARD_FIXTURES)(
      '$filename round-trips through parse and log endpoints with exact DB write counts',
      async (fixture) => {
        const { file, buffer } = loadFixtureFile(fixture.filename, fixture.filePath);

        mockSql.mockResolvedValueOnce(WHITEBOARD_ROSTER.map((name) => ({ name })));
        mockAnalyzeWhiteboardScores.mockResolvedValueOnce({ matches: fixture.rawMatches });

        const parseReq = {
          headers: new Headers(),
          formData: async () => ({
            get: (key: string) => (key === 'image' ? file : null),
          }),
        } as unknown as NextRequest;

        const parseRes = await parsePOST(parseReq);
        const parseData = await parseRes.json();

        expect(parseRes.status).toBe(200);
        expect(parseData.type).toBe('whiteboard_results');

        const receivedBuf = mockAnalyzeWhiteboardScores.mock.calls[0][0] as Buffer;
        expect(Buffer.isBuffer(receivedBuf)).toBe(true);
        expect(receivedBuf.byteLength).toBe(buffer.byteLength);
        expect(receivedBuf[0]).toBe(0xff);
        expect(receivedBuf[1]).toBe(0xd8);
        expect(mockAnalyzeWhiteboardScores.mock.calls[0][1]).toEqual(WHITEBOARD_ROSTER);

        const parsedMatches = parseData.additionalData.matches as WhiteboardMatch[];
        const playedMatches = parsedMatches.filter((m) => m.played);
        const unplayedMatches = parsedMatches.filter((m) => !m.played);
        expect(playedMatches).toHaveLength(fixture.expectedPlayedCount);
        expect(unplayedMatches).toHaveLength(fixture.expectedUnplayedCount);
        expect(parsedMatches.some((m) => m.needsReview)).toBe(true);

        // Log only played matches using resolved canonical names
        mockSql.mockReset();
        let nextMatchId = 500;
        mockSql.mockImplementation((strings: TemplateStringsArray) => {
          const query = strings.join(' ');
          if (query.includes('FROM players')) {
            return Promise.resolve(rosterRows);
          }
          if (query.includes('INSERT INTO matches')) {
            nextMatchId += 1;
            return Promise.resolve([{ id: nextMatchId }]);
          }
          return Promise.resolve([]);
        });

        const logReq = {
          headers: new Headers(),
          json: async () => ({
            date: '2026-10-23',
            matches: playedMatches.map((m) => ({
              teamOnePlayers: m.teamOne.players.map((p) => p.matched ?? p.raw),
              teamTwoPlayers: m.teamTwo.players.map((p) => p.matched ?? p.raw),
              games: m.games,
            })),
          }),
        } as unknown as NextRequest;

        const logRes = await logPOST(logReq);
        const logData = await logRes.json();

        expect(logRes.status).toBe(201);
        expect(logData.logged).toEqual(
          fixture.expectedLoggedMatches.map((m, idx) => ({
            id: 501 + idx,
            teamOneGamesWon: m.teamOneGamesWon,
            teamTwoGamesWon: m.teamTwoGamesWon,
            gameCount: m.games.length,
          }))
        );
        expect(mockSql).toHaveBeenCalledTimes(
          1 + fixture.expectedPlayedCount + fixture.expectedTotalGames
        );
      }
    );

    it('rejects unplayed Match 3 from IMG_3921-2.jpg if posted directly to /log', async () => {
      const fixture = getWhiteboardFixture('img-3921-2');
      const unplayed = fixture.rawMatches[2];

      const req = {
        headers: new Headers(),
        json: async () => ({
          date: '2026-10-23',
          matches: [
            {
              teamOnePlayers: unplayed.teamOne.players,
              teamTwoPlayers: unplayed.teamTwo.players,
              games: unplayed.games,
            },
          ],
        }),
      } as unknown as NextRequest;

      const res = await logPOST(req);
      expect(res.status).toBe(400);
      expect(mockSql).not.toHaveBeenCalled();
    });

    it('rejects IMG_4262.jpg without Austin on roster and succeeds when Austin is in newPlayers', async () => {
      const fixture = getWhiteboardFixture('img-4262');
      const partialRows = rosterRows.filter((p) => p.name !== 'Austin');
      const matchesPayload = fixture.expectedLoggedMatches.map((m) => ({
        teamOnePlayers: m.teamOnePlayers,
        teamTwoPlayers: m.teamTwoPlayers,
        games: m.games,
      }));

      mockSql.mockResolvedValueOnce(partialRows);
      const failReq = {
        headers: new Headers(),
        json: async () => ({ date: '2026-10-23', matches: matchesPayload }),
      } as unknown as NextRequest;
      const failRes = await logPOST(failReq);
      const failData = await failRes.json();
      expect(failRes.status).toBe(400);
      expect(failData.error).toContain('Austin');

      mockSql.mockReset();
      let nextMatchId = 800;
      mockSql.mockImplementation((strings: TemplateStringsArray) => {
        const query = strings.join(' ');
        if (query.includes('FROM players')) {
          return Promise.resolve([...partialRows]);
        }
        if (query.includes('INSERT INTO players')) {
          return Promise.resolve([{ id: 99, name: 'Austin', is_active: true, deleted_at: null }]);
        }
        if (query.includes('INSERT INTO matches')) {
          nextMatchId += 1;
          return Promise.resolve([{ id: nextMatchId }]);
        }
        return Promise.resolve([]);
      });

      const okReq = {
        headers: new Headers(),
        json: async () => ({
          date: '2026-10-23',
          newPlayers: ['Austin'],
          matches: matchesPayload,
        }),
      } as unknown as NextRequest;
      const okRes = await logPOST(okReq);
      const okData = await okRes.json();

      expect(okRes.status).toBe(201);
      expect(okData.logged).toHaveLength(3);
      expect(mockSql).toHaveBeenCalledTimes(1 + 1 + 3 + 7);
    });

    it('keeps active DB roster without merging inactive client playerNames and resolves Hod to Chris Hodnett', async () => {
      mockSql.mockResolvedValueOnce([
        { name: 'Chris Hodnett' },
        { name: 'Nate King' },
        { name: 'Mark Cathy' },
      ]);
      mockAnalyzeWhiteboardScores.mockResolvedValueOnce({
        matches: [
          {
            matchNumber: 1,
            teamOne: { players: ['Hod', 'Nate'] },
            teamTwo: { players: ['Mark'] },
            games: [{ teamOneScore: 11, teamTwoScore: 7 }],
            played: true,
          },
        ],
      });

      const parseReq = {
        headers: new Headers(),
        formData: async () => ({
          get: (key: string) => {
            if (key === 'image') return mockImageFile;
            if (key === 'playerNames') {
              return JSON.stringify(['Chris Hodnett', 'Rod Smith', 'Ben H.']);
            }
            return null;
          },
        }),
      } as unknown as NextRequest;

      const parseRes = await parsePOST(parseReq);
      const parseData = await parseRes.json();

      expect(parseRes.status).toBe(200);
      expect(mockAnalyzeWhiteboardScores).toHaveBeenCalledWith(expect.any(Buffer), [
        'Chris Hodnett',
        'Nate King',
        'Mark Cathy',
      ]);
      expect(parseData.additionalData.matches[0].teamOne.players[0]).toEqual({
        raw: 'Hod',
        matched: 'Chris Hodnett',
        confidence: 'fuzzy',
        candidates: [],
      });

      mockSql.mockReset();
      mockSql
        .mockResolvedValueOnce([
          { id: 54, name: 'Chris Hodnett', is_active: true, deleted_at: null },
          { id: 1, name: 'Nate King', is_active: true, deleted_at: null },
          { id: 5, name: 'Mark Cathy', is_active: true, deleted_at: null },
          { id: 99, name: 'Rod Smith', is_active: false, deleted_at: null },
        ])
        .mockResolvedValueOnce([{ id: 901 }])
        .mockResolvedValue([]);

      const logReq = {
        headers: new Headers(),
        json: async () => ({
          date: '2026-10-23',
          matches: [
            {
              teamOnePlayers: ['Hod', 'Nate'],
              teamTwoPlayers: ['Mark'],
              games: [{ teamOneScore: 11, teamTwoScore: 7 }],
            },
          ],
        }),
      } as unknown as NextRequest;

      const logRes = await logPOST(logReq);
      const logData = await logRes.json();

      expect(logRes.status).toBe(201);
      expect(logData.logged).toEqual([
        { id: 901, teamOneGamesWon: 1, teamTwoGamesWon: 0, gameCount: 1 },
      ]);
    });
  });
});
