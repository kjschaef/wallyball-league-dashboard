import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getDatabase } from '../../../../db/config';
import { players, matches, weeklySignups, weeklyUnavailable } from '../../../../db/schema';
import { eq, and, isNull } from 'drizzle-orm';
import { normalizePhoneNumber } from '../../../lib/twilio';

async function checkIsAdmin(): Promise<boolean> {
  try {
    const cookieStore = await cookies();
    return cookieStore?.get('admin_token')?.value === 'true';
  } catch {
    return false;
  }
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  const db = getDatabase();
  const resolvedParams = await params;
  const playerId = parseInt(resolvedParams.id);

  if (isNaN(playerId)) {
    return NextResponse.json(
      { error: 'Invalid player ID' },
      { status: 400 }
    );
  }

  try {
    // Fetch the specific player
    const player = await db.select().from(players).where(and(eq(players.id, playerId), isNull(players.deletedAt))).limit(1);
    
    if (player.length === 0) {
      return NextResponse.json(
        { error: 'Player not found' },
        { status: 404 }
      );
    }

    // Fetch all matches to find this player's matches
    const allMatches = await db.select().from(matches);
    
    // Find matches where this player participated
    const playerMatches = allMatches.filter(match => 
      match.teamOnePlayerOneId === playerId ||
      match.teamOnePlayerTwoId === playerId ||
      match.teamOnePlayerThreeId === playerId ||
      match.teamTwoPlayerOneId === playerId ||
      match.teamTwoPlayerTwoId === playerId ||
      match.teamTwoPlayerThreeId === playerId
    );
    
    // Process matches to determine wins/losses for this player
    const processedMatches = playerMatches.map(match => {
      const isTeamOne = match.teamOnePlayerOneId === playerId || 
                       match.teamOnePlayerTwoId === playerId || 
                       match.teamOnePlayerThreeId === playerId;
      
      const won = isTeamOne 
        ? match.teamOneGamesWon > match.teamTwoGamesWon
        : match.teamTwoGamesWon > match.teamOneGamesWon;
      
      return {
        id: match.id,
        date: match.date?.toISOString() || new Date().toISOString(),
        won,
        isTeamOne,
        teamOneGamesWon: match.teamOneGamesWon,
        teamTwoGamesWon: match.teamTwoGamesWon
      };
    });
    
    // Calculate statistics
    const won = processedMatches.filter(match => match.won).length;
    const lost = processedMatches.filter(match => !match.won).length;
    const totalGames = processedMatches.reduce((total, match) => 
      total + match.teamOneGamesWon + match.teamTwoGamesWon, 0
    );
    const totalMatchTime = processedMatches.length * 40; // Estimate 40 minutes per match
    
    const isAdmin = await checkIsAdmin();
    const playerWithStats = {
      id: player[0].id,
      name: player[0].name,
      startYear: player[0].startYear,
      phoneNumber: isAdmin ? (player[0].phoneNumber ?? null) : null,
      smsOptIn: Boolean(player[0].smsOptIn),
      createdAt: player[0].createdAt?.toISOString() || null,
      matches: processedMatches,
      stats: {
        won,
        lost,
        totalGames,
        totalMatchTime
      }
    };

    return NextResponse.json(playerWithStats);
  } catch (error) {
    console.error('Error fetching player:', error);
    return NextResponse.json(
      { error: 'Failed to fetch player' },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  const db = getDatabase();
  const resolvedParams = await params;
  const playerId = parseInt(resolvedParams.id);
  const cookieStore = await cookies();
  const isAdmin = cookieStore.get('admin_token')?.value === 'true';

  if (!isAdmin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  
  if (isNaN(playerId)) {
    return NextResponse.json(
      { error: 'Invalid player ID' },
      { status: 400 }
    );
  }

  try {
    const body = await request.json();
    
    // Validation
    if (body.name && body.name.trim() === '') {
      return NextResponse.json(
        { error: 'Player name cannot be empty' },
        { status: 400 }
      );
    }

    // Check if player exists and is active
    const existingPlayer = await db.select().from(players).where(and(eq(players.id, playerId), isNull(players.deletedAt))).limit(1);
    
    if (existingPlayer.length === 0) {
      return NextResponse.json(
        { error: 'Player not found' },
        { status: 404 }
      );
    }

    // Update player in database
    const updatedPlayer = await db
      .update(players)
      .set({
        name: body.name?.trim() || existingPlayer[0].name,
        startYear: body.startYear !== undefined ? body.startYear : existingPlayer[0].startYear,
        phoneNumber: body.phoneNumber !== undefined ? normalizePhoneNumber(body.phoneNumber) : existingPlayer[0].phoneNumber,
        smsOptIn: body.smsOptIn !== undefined ? Boolean(body.smsOptIn) : existingPlayer[0].smsOptIn,
      })
      .where(and(eq(players.id, playerId), isNull(players.deletedAt)))
      .returning();

    return NextResponse.json(updatedPlayer[0]);
  } catch (error) {
    console.error('Error updating player:', error);
    return NextResponse.json(
      { error: 'Failed to update player' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  const db = getDatabase();
  const resolvedParams = await params;
  const playerId = parseInt(resolvedParams.id);
  const cookieStore = await cookies();
  const isAdmin = cookieStore.get('admin_token')?.value === 'true';

  if (!isAdmin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (isNaN(playerId)) {
    return NextResponse.json(
      { error: 'Invalid player ID' },
      { status: 400 }
    );
  }

  try {
    // Check if player exists and is active
    const existingPlayer = await db.select().from(players).where(and(eq(players.id, playerId), isNull(players.deletedAt))).limit(1);
    
    if (existingPlayer.length === 0) {
      return NextResponse.json(
        { error: 'Player not found' },
        { status: 404 }
      );
    }

    // Soft delete the player
    await db.update(players).set({ deletedAt: new Date() }).where(eq(players.id, playerId));

    // Clean up signups and availability entries for this player
    try {
      await db.delete(weeklySignups).where(eq(weeklySignups.playerId, playerId));
      await db.delete(weeklyUnavailable).where(eq(weeklyUnavailable.playerId, playerId));
    } catch {
      // Non-blocking
    }

    // Return 204 No Content as per API documentation
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error('Error deleting player:', error);
    return NextResponse.json(
      { error: 'Failed to delete player' },
      { status: 500 }
    );
  }
}
