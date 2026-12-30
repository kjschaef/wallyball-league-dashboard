import path from 'path';
import type { WhiteboardGameScore, WhiteboardMatchRaw } from '../../../app/lib/whiteboard';

export const WHITEBOARD_ROSTER: string[] = [
  'Nate King',
  'Ben Tenzer',
  'Keith Schaefer',
  'Chris Hodnett',
  'Mark Cathy',
  'Vamsi Muktevi',
  'Seth Johnston',
  'Zach Collins',
  'Ambree',
  'Reily',
  'Austin',
];

export interface ExpectedLoggedMatch {
  teamOnePlayers: string[];
  teamTwoPlayers: string[];
  games: WhiteboardGameScore[];
  teamOneGamesWon: number;
  teamTwoGamesWon: number;
}

export interface WhiteboardFixture {
  id: string;
  filename: string;
  filePath: string;
  description: string;
  dimensions: { width: number; height: number };
  rawMatches: WhiteboardMatchRaw[];
  expectedPlayedCount: number;
  expectedUnplayedCount: number;
  expectedTotalGames: number;
  expectedLoggedMatches: ExpectedLoggedMatch[];
  expectedFuzzyPlayers: Array<{ raw: string; matched: string }>;
}

const FIXTURE_DIR = __dirname;

export const WHITEBOARD_FIXTURES: WhiteboardFixture[] = [
  {
    id: 'img-3881',
    filename: 'IMG_3881.jpg',
    filePath: path.join(FIXTURE_DIR, 'IMG_3881.jpg'),
    description: 'Slash-separated teams with leading bullet markers and printed flyers above',
    dimensions: { width: 1024, height: 767 },
    rawMatches: [
      {
        matchNumber: 1,
        teamOne: { players: ['Nate', 'Ben', 'Keith'] },
        teamTwo: { players: ['Hod', 'Mark', 'Vamsi'] },
        games: [
          { teamOneScore: 5, teamTwoScore: 11 },
          { teamOneScore: 11, teamTwoScore: 6 },
          { teamOneScore: 11, teamTwoScore: 7 },
        ],
        played: true,
      },
      {
        matchNumber: 2,
        teamOne: { players: ['Nate', 'Mark', 'Vamsi'] },
        teamTwo: { players: ['Hod', 'Ben', 'Keith'] },
        games: [
          { teamOneScore: 7, teamTwoScore: 11 },
          { teamOneScore: 9, teamTwoScore: 11 },
        ],
        played: true,
      },
      {
        matchNumber: 3,
        teamOne: { players: ['Nate', 'Mark', 'Keith'] },
        teamTwo: { players: ['Hod', 'Ben', 'Vamsi'] },
        games: [{ teamOneScore: 10, teamTwoScore: 12 }],
        played: true,
      },
    ],
    expectedPlayedCount: 3,
    expectedUnplayedCount: 0,
    expectedTotalGames: 6,
    expectedLoggedMatches: [
      {
        teamOnePlayers: ['Nate King', 'Ben Tenzer', 'Keith Schaefer'],
        teamTwoPlayers: ['Chris Hodnett', 'Mark Cathy', 'Vamsi Muktevi'],
        games: [
          { teamOneScore: 5, teamTwoScore: 11 },
          { teamOneScore: 11, teamTwoScore: 6 },
          { teamOneScore: 11, teamTwoScore: 7 },
        ],
        teamOneGamesWon: 2,
        teamTwoGamesWon: 1,
      },
      {
        teamOnePlayers: ['Nate King', 'Mark Cathy', 'Vamsi Muktevi'],
        teamTwoPlayers: ['Chris Hodnett', 'Ben Tenzer', 'Keith Schaefer'],
        games: [
          { teamOneScore: 7, teamTwoScore: 11 },
          { teamOneScore: 9, teamTwoScore: 11 },
        ],
        teamOneGamesWon: 0,
        teamTwoGamesWon: 2,
      },
      {
        teamOnePlayers: ['Nate King', 'Mark Cathy', 'Keith Schaefer'],
        teamTwoPlayers: ['Chris Hodnett', 'Ben Tenzer', 'Vamsi Muktevi'],
        games: [{ teamOneScore: 10, teamTwoScore: 12 }],
        teamOneGamesWon: 0,
        teamTwoGamesWon: 1,
      },
    ],
    expectedFuzzyPlayers: [{ raw: 'Hod', matched: 'Chris Hodnett' }],
  },
  {
    id: 'img-3921-2',
    filename: 'IMG_3921-2.jpg',
    filePath: path.join(FIXTURE_DIR, 'IMG_3921-2.jpg'),
    description: 'Comma-separated teams with vertical divider to an unplayed matchup and September poster above',
    dimensions: { width: 1024, height: 767 },
    rawMatches: [
      {
        matchNumber: 1,
        teamOne: { players: ['Nate', 'Vamsi', 'Seth'] },
        teamTwo: { players: ['Hod', 'Keith', 'Zach'] },
        games: [
          { teamOneScore: 11, teamTwoScore: 6 },
          { teamOneScore: 8, teamTwoScore: 11 },
          { teamOneScore: 10, teamTwoScore: 12 },
        ],
        played: true,
      },
      {
        matchNumber: 2,
        teamOne: { players: ['Nate', 'Keith', 'Zach'] },
        teamTwo: { players: ['Hod', 'Vamsi', 'Seth'] },
        games: [
          { teamOneScore: 11, teamTwoScore: 6 },
          { teamOneScore: 10, teamTwoScore: 12 },
          { teamOneScore: 10, teamTwoScore: 12 },
        ],
        played: true,
      },
      {
        matchNumber: 3,
        teamOne: { players: ['Nate', 'Keith', 'Seth'] },
        teamTwo: { players: ['Hod', 'Vamsi', 'Zach'] },
        games: [],
        played: false,
      },
    ],
    expectedPlayedCount: 2,
    expectedUnplayedCount: 1,
    expectedTotalGames: 6,
    expectedLoggedMatches: [
      {
        teamOnePlayers: ['Nate King', 'Vamsi Muktevi', 'Seth Johnston'],
        teamTwoPlayers: ['Chris Hodnett', 'Keith Schaefer', 'Zach Collins'],
        games: [
          { teamOneScore: 11, teamTwoScore: 6 },
          { teamOneScore: 8, teamTwoScore: 11 },
          { teamOneScore: 10, teamTwoScore: 12 },
        ],
        teamOneGamesWon: 1,
        teamTwoGamesWon: 2,
      },
      {
        teamOnePlayers: ['Nate King', 'Keith Schaefer', 'Zach Collins'],
        teamTwoPlayers: ['Chris Hodnett', 'Vamsi Muktevi', 'Seth Johnston'],
        games: [
          { teamOneScore: 11, teamTwoScore: 6 },
          { teamOneScore: 10, teamTwoScore: 12 },
          { teamOneScore: 10, teamTwoScore: 12 },
        ],
        teamOneGamesWon: 1,
        teamTwoGamesWon: 2,
      },
    ],
    expectedFuzzyPlayers: [{ raw: 'Hod', matched: 'Chris Hodnett' }],
  },
  {
    id: 'img-4262',
    filename: 'IMG_4262.jpg',
    filePath: path.join(FIXTURE_DIR, 'IMG_4262.jpg'),
    description: 'Low-res thumbnail with finger on right edge, 4-game match, 7-0 skunk, and Raily/Reily spelling variation',
    dimensions: { width: 255, height: 191 },
    rawMatches: [
      {
        matchNumber: 1,
        teamOne: { players: ['Hod', 'Keith', 'Ambree'] },
        teamTwo: { players: ['Raily', 'Zach', 'Austin'] },
        games: [
          { teamOneScore: 2, teamTwoScore: 11 },
          { teamOneScore: 11, teamTwoScore: 7 },
          { teamOneScore: 9, teamTwoScore: 11 },
          { teamOneScore: 5, teamTwoScore: 11 },
        ],
        played: true,
      },
      {
        matchNumber: 2,
        teamOne: { players: ['Hod', 'Zach', 'Austin'] },
        teamTwo: { players: ['Reily', 'Keith', 'Ambree'] },
        games: [
          { teamOneScore: 7, teamTwoScore: 0 },
          { teamOneScore: 11, teamTwoScore: 5 },
        ],
        played: true,
      },
      {
        matchNumber: 3,
        teamOne: { players: ['Hod', 'Zach', 'Ambree'] },
        teamTwo: { players: ['Reily', 'Keith', 'Austin'] },
        games: [{ teamOneScore: 8, teamTwoScore: 11 }],
        played: true,
      },
    ],
    expectedPlayedCount: 3,
    expectedUnplayedCount: 0,
    expectedTotalGames: 7,
    expectedLoggedMatches: [
      {
        teamOnePlayers: ['Chris Hodnett', 'Keith Schaefer', 'Ambree'],
        teamTwoPlayers: ['Reily', 'Zach Collins', 'Austin'],
        games: [
          { teamOneScore: 2, teamTwoScore: 11 },
          { teamOneScore: 11, teamTwoScore: 7 },
          { teamOneScore: 9, teamTwoScore: 11 },
          { teamOneScore: 5, teamTwoScore: 11 },
        ],
        teamOneGamesWon: 1,
        teamTwoGamesWon: 3,
      },
      {
        teamOnePlayers: ['Chris Hodnett', 'Zach Collins', 'Austin'],
        teamTwoPlayers: ['Reily', 'Keith Schaefer', 'Ambree'],
        games: [
          { teamOneScore: 7, teamTwoScore: 0 },
          { teamOneScore: 11, teamTwoScore: 5 },
        ],
        teamOneGamesWon: 2,
        teamTwoGamesWon: 0,
      },
      {
        teamOnePlayers: ['Chris Hodnett', 'Zach Collins', 'Ambree'],
        teamTwoPlayers: ['Reily', 'Keith Schaefer', 'Austin'],
        games: [{ teamOneScore: 8, teamTwoScore: 11 }],
        teamOneGamesWon: 0,
        teamTwoGamesWon: 1,
      },
    ],
    expectedFuzzyPlayers: [
      { raw: 'Hod', matched: 'Chris Hodnett' },
      { raw: 'Raily', matched: 'Reily' },
    ],
  },
  {
    id: 'img-4421',
    filename: 'IMG_4421.jpg',
    filePath: path.join(FIXTURE_DIR, 'IMG_4421.jpg'),
    description: 'Angled shot with foreground water bottle cap and messy Mark/9 handwriting',
    dimensions: { width: 1024, height: 767 },
    rawMatches: [
      {
        matchNumber: 1,
        teamOne: { players: ['Hod', 'Mark', 'Zach'] },
        teamTwo: { players: ['Keith', 'Austin', 'Seth'] },
        games: [
          { teamOneScore: 11, teamTwoScore: 5 },
          { teamOneScore: 10, teamTwoScore: 12 },
          { teamOneScore: 11, teamTwoScore: 9 },
        ],
        played: true,
      },
      {
        matchNumber: 2,
        teamOne: { players: ['Hod', 'Austin', 'Zach'] },
        teamTwo: { players: ['Keith', 'Mark', 'Seth'] },
        games: [
          { teamOneScore: 11, teamTwoScore: 9 },
          { teamOneScore: 11, teamTwoScore: 8 },
        ],
        played: true,
      },
      {
        matchNumber: 3,
        teamOne: { players: ['Hod', 'Keith', 'Austin'] },
        teamTwo: { players: ['Mark', 'Zach', 'Seth'] },
        games: [{ teamOneScore: 11, teamTwoScore: 8 }],
        played: true,
      },
    ],
    expectedPlayedCount: 3,
    expectedUnplayedCount: 0,
    expectedTotalGames: 6,
    expectedLoggedMatches: [
      {
        teamOnePlayers: ['Chris Hodnett', 'Mark Cathy', 'Zach Collins'],
        teamTwoPlayers: ['Keith Schaefer', 'Austin', 'Seth Johnston'],
        games: [
          { teamOneScore: 11, teamTwoScore: 5 },
          { teamOneScore: 10, teamTwoScore: 12 },
          { teamOneScore: 11, teamTwoScore: 9 },
        ],
        teamOneGamesWon: 2,
        teamTwoGamesWon: 1,
      },
      {
        teamOnePlayers: ['Chris Hodnett', 'Austin', 'Zach Collins'],
        teamTwoPlayers: ['Keith Schaefer', 'Mark Cathy', 'Seth Johnston'],
        games: [
          { teamOneScore: 11, teamTwoScore: 9 },
          { teamOneScore: 11, teamTwoScore: 8 },
        ],
        teamOneGamesWon: 2,
        teamTwoGamesWon: 0,
      },
      {
        teamOnePlayers: ['Chris Hodnett', 'Keith Schaefer', 'Austin'],
        teamTwoPlayers: ['Mark Cathy', 'Zach Collins', 'Seth Johnston'],
        games: [{ teamOneScore: 11, teamTwoScore: 8 }],
        teamOneGamesWon: 1,
        teamTwoGamesWon: 0,
      },
    ],
    expectedFuzzyPlayers: [{ raw: 'Hod', matched: 'Chris Hodnett' }],
  },
];

export function getWhiteboardFixture(id: string): WhiteboardFixture {
  const fixture = WHITEBOARD_FIXTURES.find((f) => f.id === id);
  if (!fixture) {
    throw new Error(`Unknown whiteboard fixture id: ${id}`);
  }
  return fixture;
}
