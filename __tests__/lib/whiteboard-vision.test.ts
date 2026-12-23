/** @jest-environment node */
import fs from 'fs';
import sharp from 'sharp';
import {
  prepareVisionJpegBuffer,
  analyzeWhiteboardScores,
  findVisionScoreAnomalies,
} from '@/app/lib/whiteboardVision';
import {
  WHITEBOARD_FIXTURES,
  WHITEBOARD_ROSTER,
  getWhiteboardFixture,
} from '../../tests/fixtures/whiteboard/fixtures';

const mockCreateChatCompletion = jest.fn();

jest.mock('@/app/lib/modelClient', () => ({
  createChatCompletion: (...args: unknown[]) => mockCreateChatCompletion(...args),
}));

interface CompletionRequestArg {
  reasoning_effort?: string;
  max_completion_tokens?: number;
  response_format?: { type: string };
  messages: Array<{
    role: string;
    content:
      | string
      | Array<{
          type: string;
          text?: string;
          image_url?: { url: string; detail: string };
        }>;
  }>;
}

describe('app/lib/whiteboardVision', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('prepareVisionJpegBuffer', () => {
    test.each(WHITEBOARD_FIXTURES)(
      '$filename decodes cleanly and outputs expected JPEG dimensions',
      async (fixture) => {
        expect(fs.existsSync(fixture.filePath)).toBe(true);
        const input = fs.readFileSync(fixture.filePath);
        expect(input[0]).toBe(0xff);
        expect(input[1]).toBe(0xd8);

        const output = await prepareVisionJpegBuffer(input);
        const meta = await sharp(output).metadata();

        const longestEdge = Math.max(fixture.dimensions.width, fixture.dimensions.height);
        const expectedWidth = longestEdge < 768 ? fixture.dimensions.width * 2 : fixture.dimensions.width;
        const expectedHeight = longestEdge < 768 ? fixture.dimensions.height * 2 : fixture.dimensions.height;

        expect(meta.format).toBe('jpeg');
        expect(meta.width).toBe(expectedWidth);
        expect(meta.height).toBe(expectedHeight);
        expect(meta.width).toBeLessThanOrEqual(2048);
        expect(meta.height).toBeLessThanOrEqual(2048);
      }
    );

    it('falls back to original buffer when input bytes are not a valid image', async () => {
      const invalid = Buffer.from('not-a-valid-image-payload');
      const output = await prepareVisionJpegBuffer(invalid);
      expect(output).toEqual(invalid);
    });
  });

  describe('findVisionScoreAnomalies', () => {
    it('flags ties, invalid scores, and empty games on played matches only', () => {
      expect(
        findVisionScoreAnomalies([
          {
            matchNumber: 1,
            played: true,
            games: [
              { teamOneScore: 11, teamTwoScore: 5 },
              { teamOneScore: 10, teamTwoScore: 10 },
            ],
          },
          { matchNumber: 2, played: true, games: [] },
          { matchNumber: 3, played: false, games: [] },
          { matchNumber: 4, played: true, games: [{ teamOneScore: -1, teamTwoScore: 11 }] },
        ])
      ).toEqual([
        'Match 1 game 2 is tied (10-10)',
        'Match 2 is marked played but has no game scores',
        'Match 4 game 1 has invalid score (-1-11)',
      ]);
    });
  });

  describe('analyzeWhiteboardScores', () => {
    test.each(WHITEBOARD_FIXTURES)(
      '$filename sends valid high-detail JPEG data URL, reasoning_effort, and roster prompt and parses JSON response',
      async (fixture) => {
        const input = fs.readFileSync(fixture.filePath);
        mockCreateChatCompletion.mockResolvedValueOnce({
          choices: [
            {
              message: {
                content: JSON.stringify({ matches: fixture.rawMatches }),
              },
            },
          ],
        });

        const result = await analyzeWhiteboardScores(input, WHITEBOARD_ROSTER);
        expect(result).toEqual({ matches: fixture.rawMatches });
        expect(mockCreateChatCompletion).toHaveBeenCalledTimes(1);

        const request = mockCreateChatCompletion.mock.calls[0][0] as CompletionRequestArg;
        expect(request.response_format).toEqual({ type: 'json_object' });
        expect(request.reasoning_effort).toBe('medium');
        expect(request.max_completion_tokens).toBe(8000);
        expect(request.messages[0].role).toBe('system');
        expect(typeof request.messages[0].content).toBe('string');

        const userContent = request.messages[1].content;
        expect(Array.isArray(userContent)).toBe(true);
        if (!Array.isArray(userContent)) return;

        const textPart = userContent.find((part) => part.type === 'text');
        const imagePart = userContent.find((part) => part.type === 'image_url');

        expect(textPart?.text).toBeDefined();
        expect(textPart?.text).not.toContain('"Hal"');
        expect(textPart?.text).toContain('•');
        expect(textPart?.text).toMatch(/vertical dividing line/i);
        expect(textPart?.text).toMatch(/multiple columns/i);
        expect(textPart?.text).toMatch(/7-0 skunk/i);
        expect(textPart?.text).toMatch(/rotations of the same 6 players/i);
        for (const playerName of WHITEBOARD_ROSTER) {
          expect(textPart?.text).toContain(playerName);
        }

        expect(imagePart?.image_url?.detail).toBe('high');
        const dataUrl = imagePart?.image_url?.url ?? '';
        expect(dataUrl.startsWith('data:image/jpeg;base64,')).toBe(true);

        const decoded = Buffer.from(dataUrl.replace('data:image/jpeg;base64,', ''), 'base64');
        expect(decoded[0]).toBe(0xff);
        expect(decoded[1]).toBe(0xd8);
      }
    );

    it('retries once to self-correct a tied score on IMG_4421.jpg', async () => {
      const fixture = getWhiteboardFixture('img-4421');
      const input = fs.readFileSync(fixture.filePath);
      const tiedMatches = fixture.rawMatches.map((m, idx) =>
        idx === 0
          ? {
              ...m,
              games: [m.games[0], { teamOneScore: 10, teamTwoScore: 10 }, m.games[2]],
            }
          : m
      );

      mockCreateChatCompletion
        .mockResolvedValueOnce({
          choices: [{ message: { content: JSON.stringify({ matches: tiedMatches }) } }],
        })
        .mockResolvedValueOnce({
          choices: [{ message: { content: JSON.stringify({ matches: fixture.rawMatches }) } }],
        });

      const result = await analyzeWhiteboardScores(input, WHITEBOARD_ROSTER);
      expect(mockCreateChatCompletion).toHaveBeenCalledTimes(2);
      expect(result).toEqual({ matches: fixture.rawMatches });

      const retryReq = mockCreateChatCompletion.mock.calls[1][0] as CompletionRequestArg;
      const correctionMsg = retryReq.messages[3];
      expect(correctionMsg.role).toBe('user');
      expect(String(correctionMsg.content)).toContain('Match 1 game 2 is tied (10-10)');
    });

    it('falls back to initial parsed result when anomaly retry fails or returns invalid JSON', async () => {
      const fixture = getWhiteboardFixture('img-4421');
      const input = fs.readFileSync(fixture.filePath);
      const tiedMatches = fixture.rawMatches.map((m, idx) =>
        idx === 0
          ? {
              ...m,
              games: [m.games[0], { teamOneScore: 10, teamTwoScore: 10 }, m.games[2]],
            }
          : m
      );

      mockCreateChatCompletion
        .mockResolvedValueOnce({
          choices: [{ message: { content: JSON.stringify({ matches: tiedMatches }) } }],
        })
        .mockResolvedValueOnce({
          choices: [{ message: { content: '{bad-retry-json' } }],
        });

      const result = await analyzeWhiteboardScores(input, WHITEBOARD_ROSTER);
      expect(mockCreateChatCompletion).toHaveBeenCalledTimes(2);
      expect(result).toEqual({ matches: tiedMatches });
    });

    it('returns an error object when the vision model returns malformed JSON', async () => {
      const fixture = WHITEBOARD_FIXTURES[0];
      const input = fs.readFileSync(fixture.filePath);
      mockCreateChatCompletion.mockResolvedValueOnce({
        choices: [{ message: { content: '{not-valid-json' } }],
      });

      const result = await analyzeWhiteboardScores(input, WHITEBOARD_ROSTER);
      expect(result).toEqual({ error: 'Could not parse whiteboard scores from the image.' });
    });

    it('returns an error object when the vision client throws', async () => {
      const fixture = WHITEBOARD_FIXTURES[0];
      const input = fs.readFileSync(fixture.filePath);
      mockCreateChatCompletion.mockRejectedValueOnce(new Error('OpenAI unavailable'));

      const result = await analyzeWhiteboardScores(input, WHITEBOARD_ROSTER);
      expect(result).toEqual({
        error: "I'm having trouble reading that whiteboard photo right now. Please try again.",
      });
    });
  });
});
