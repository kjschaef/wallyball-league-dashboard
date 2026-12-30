import sharp from 'sharp';
import { createChatCompletion } from './modelClient';
import { whiteboardAnalysisSystemPrompt } from './prompts';

/**
 * Normalize an uploaded whiteboard image into a clean, auto-oriented JPEG
 * buffer so OpenAI vision receives a guaranteed valid `image/jpeg` payload
 * regardless of source format. Low-resolution thumbnails (< 768px on the
 * longest edge) are gently upscaled 2x with Lanczos3 (capped at 1024px) and
 * encoded at high quality with 4:4:4 chroma subsampling (no sharpening, which
 * introduces halos on faint digits). Larger images are capped at 2048px
 * without enlargement. Falls back to the raw buffer if `sharp` cannot decode.
 */
export async function prepareVisionJpegBuffer(imageBuffer: Buffer): Promise<Buffer> {
  try {
    const meta = await sharp(imageBuffer).metadata();
    const longestEdge = Math.max(meta.width ?? 0, meta.height ?? 0);

    if (longestEdge > 0 && longestEdge < 768) {
      const target = Math.min(1024, longestEdge * 2);
      return await sharp(imageBuffer)
        .rotate()
        .resize({ width: target, height: target, fit: 'inside', kernel: sharp.kernel.lanczos3 })
        .jpeg({ quality: 95, chromaSubsampling: '4:4:4' })
        .toBuffer();
    }

    return await sharp(imageBuffer)
      .rotate()
      .resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 90 })
      .toBuffer();
  } catch {
    return imageBuffer;
  }
}

/**
 * Inspect raw vision matches for impossible score readings on played matches
 * (missing games, negative/non-integer scores, or ties). Used to trigger a
 * single targeted self-correction pass against the photo.
 */
export function findVisionScoreAnomalies(matches: unknown): string[] {
  if (!Array.isArray(matches)) return [];
  const anomalies: string[] = [];

  matches.forEach((rawMatch, idx) => {
    if (!rawMatch || typeof rawMatch !== 'object') return;
    const match = rawMatch as Record<string, unknown>;
    if (match.played !== true) return;

    const matchNum = typeof match.matchNumber === 'number' ? match.matchNumber : idx + 1;
    const label = `Match ${matchNum}`;
    const games = match.games;

    if (!Array.isArray(games) || games.length === 0) {
      anomalies.push(`${label} is marked played but has no game scores`);
      return;
    }

    games.forEach((rawGame, gi) => {
      const game = rawGame && typeof rawGame === 'object' ? (rawGame as Record<string, unknown>) : {};
      const one = game.teamOneScore;
      const two = game.teamTwoScore;
      if (
        typeof one !== 'number' ||
        typeof two !== 'number' ||
        !Number.isInteger(one) ||
        !Number.isInteger(two) ||
        one < 0 ||
        two < 0
      ) {
        anomalies.push(`${label} game ${gi + 1} has invalid score (${String(one)}-${String(two)})`);
      } else if (one === two) {
        anomalies.push(`${label} game ${gi + 1} is tied (${one}-${two})`);
      }
    });
  });

  return anomalies;
}

/**
 * Whiteboard photo parsing for the NEW board format.
 *
 * This is intentionally separate from the legacy initials + tally-marks
 * prompts (findPlayersInImage / analyzeMatchesWithConfirmedPlayers). The
 * boards players actually photograph now list full first names with
 * per-game numeric scores, and the circled score marks that game's winner.
 * Pointing the old prompts at this format misreads it, so this function
 * has its own prompt tuned to what is on the board.
 *
 * The model returns raw readings only. Roster matching, flagging, and
 * validation all happen in app/lib/whiteboard.ts, and nothing is logged
 * until the user confirms the parsed matches in the chat UI.
 */
export async function analyzeWhiteboardScores(imageBuffer: Buffer, rosterNames?: string[]): Promise<any> {
  try {
    const normalizedBuffer = await prepareVisionJpegBuffer(imageBuffer);
    const rosterContext =
      rosterNames && rosterNames.length > 0
        ? `\nKNOWN LEAGUE ROSTER (use as a handwriting spelling reference only — never force an unrelated name onto what is written, and transcribe unknown players as written):\n${rosterNames.join(', ')}\n`
        : '';

    const promptText = `Analyze the attached photo of a whiteboard with wallyball match results.

THE BOARD FORMAT (read this carefully — it is NOT initials and tally marks):
- Each match is TWO lines of handwritten player names (typically teams of 3),
  separated by "/" or ",". Example: "Alex / Sam / Jordan" or "Alex, Jordan, Casey".
- Ignore leading dots/bullets (•), checkmarks, or arrows drawn in front of a
  team line — they mark serve/side and are NOT part of a player's name. Never
  include • or leading/trailing punctuation in transcribed names.
- Matches are separated by horizontal lines drawn across the board. Boards may
  also use a VERTICAL dividing line creating multiple columns (for example, an
  unplayed upcoming matchup written on the right side). Read all columns
  left-to-right, top-to-bottom.
- To the right of each team line are that team's per-game scores,
  comma-separated. Example: "5, 11, 11". Matches can have 1, 2, 3, 4, or more
  games — include every game and do not truncate or drop games.
- A CIRCLED number is the winning score of that game. The circle marks the
  winner — it is not decoration.
- Pair scores by position: the 1st score on team one's line vs the 1st score
  on team two's line is game 1, the 2nd vs the 2nd is game 2, and so on.
- Standard games are played to 11 (win by 2), so scores like 12 vs 10 are
  common — look closely if a smudged 10 opposite a circled 12 looks like 11.
- A circled 7 opposite 0 is a valid 7-0 skunk/shutout win — never "correct" 7
  to 11.
- A team pairing with NO scores next to it has NOT been played yet. Report
  it with played: false and games: [] — NEVER invent scores for it.
- Ignore printed flyers, posters, member-of-the-month lists, schedules, headers
  taped above the board, fingers, or foreground objects (like water bottles).
  Only read the handwriting on the whiteboard itself.
- Cross-check player names across matches on the same board: matches on one
  whiteboard are typically rotations of the same 6 players (or same small
  group). If a blurry name in a later match looks ambiguous, check which player
  from the earlier matches on the board is missing from the other 5 slots before
  picking an unrelated roster player who does not appear anywhere else on the
  board.
- Player names may be first names, last names, or short nicknames/prefixes
  of a player's first name or last name (such as a 3-letter prefix of a surname). Transcribe them as written; use
  the known league roster as a spelling/abbreviation reference when handwriting
  clearly matches a roster player, and transcribe unknown players verbatim
  without forcing an unrelated name.
${rosterContext}
Return in this JSON format:
{
  "matches": [
    {
      "matchNumber": 1,
      "teamOne": { "players": ["Alex", "Sam", "Jordan"] },
      "teamTwo": { "players": ["Chris", "Pat", "Taylor"] },
      "games": [
        { "teamOneScore": 5, "teamTwoScore": 11 },
        { "teamOneScore": 11, "teamTwoScore": 6 },
        { "teamOneScore": 11, "teamTwoScore": 7 }
      ],
      "played": true
    },
    {
      "matchNumber": 2,
      "teamOne": { "players": ["Alex", "Jordan", "Casey"] },
      "teamTwo": { "players": ["Chris", "Taylor", "Morgan"] },
      "games": [],
      "played": false
    }
  ]
}

VALIDATION CHECKLIST (re-read the photo until all of these hold):
- Every game has exactly one winner (the two scores differ). If a pair
  looks tied, you misread a digit — look again.
- In every pair, the circled score is the larger score. If it is not,
  you misread the pair — look again.
- Verify each digit carefully against the same writer's other digits on the
  board (for example, compare 5 vs 8, 7 vs 8 vs 9, and circled 12 vs 10).
- Verify the set of 6 players is consistent across rotations on the board
  unless a different player is unmistakably written.
- Keep valid 7-0 skunk games as 7 and 0, and double-check 12-10 overtime pairs.
- played: false entries always have games: [].
- Player names contain no leading bullets (•) or stray separator punctuation.
- Do not drop a match or game because it is in a second column or hard to read:
  include it with your best reading and let the user correct it — but never
  invent a score for a team pairing that has no scores at all.`;

    const visionModel = process.env.OPENAI_VISION_MODEL || 'gpt-5.4';
    const explicitEffort = process.env.OPENAI_VISION_REASONING_EFFORT;
    const reasoningEffort = explicitEffort
      ? explicitEffort
      : /^(gpt-5|o1|o3|o4)/i.test(visionModel)
        ? 'medium'
        : undefined;

    const systemMessage = {
      role: 'system' as const,
      content: whiteboardAnalysisSystemPrompt(),
    };
    const userMessage = {
      role: 'user' as const,
      content: [
        { type: 'text' as const, text: promptText },
        {
          type: 'image_url' as const,
          image_url: {
            url: `data:image/jpeg;base64,${normalizedBuffer.toString('base64')}`,
            detail: 'high' as const,
          },
        },
      ],
    };
    const requestOptions = {
      model: visionModel,
      max_completion_tokens: 8000,
      response_format: { type: 'json_object' as const },
      ...(reasoningEffort ? { reasoning_effort: reasoningEffort } : {}),
    };

    const response = await createChatCompletion({
      ...requestOptions,
      messages: [systemMessage, userMessage],
    });

    const content = response.choices[0].message.content;
    if (!content) {
      return { error: 'Could not extract whiteboard scores from the image.' };
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(content) as Record<string, unknown>;
    } catch (parseError) {
      console.error('JSON Parse Error in analyzeWhiteboardScores:', parseError);
      return { error: 'Could not parse whiteboard scores from the image.' };
    }

    const anomalies = findVisionScoreAnomalies(parsed?.matches);
    if (anomalies.length > 0) {
      try {
        const retryResponse = await createChatCompletion({
          ...requestOptions,
          messages: [
            systemMessage,
            userMessage,
            { role: 'assistant' as const, content },
            {
              role: 'user' as const,
              content: `Re-inspect the whiteboard photo carefully and correct these impossible score readings:\n- ${anomalies.join('\n- ')}\nRemember: the circled number is strictly greater than the opponent's score, and in win-by-2 games a circled 12 opposite 10 can look smudged. Return the full corrected JSON object only.`,
            },
          ],
        });
        const retryContent = retryResponse.choices[0]?.message?.content;
        if (retryContent) {
          const retryParsed = JSON.parse(retryContent) as Record<string, unknown>;
          if (Array.isArray(retryParsed?.matches)) {
            return retryParsed;
          }
        }
      } catch (retryError) {
        console.error('Retry failed in analyzeWhiteboardScores:', retryError);
      }
    }

    return parsed;
  } catch (error) {
    console.error('Error analyzing whiteboard scores:', error);
    return { error: "I'm having trouble reading that whiteboard photo right now. Please try again." };
  }
}
