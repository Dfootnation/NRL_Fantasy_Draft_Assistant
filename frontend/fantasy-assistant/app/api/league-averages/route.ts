import { NextResponse } from 'next/server';
import { LeagueAverages2025, Player } from '../../types';
import playersData from '../players/players.json';

export async function GET() {
  try {
    // Calculate league averages for all 2025 statistics
    const leagueAverages: LeagueAverages2025 = {
      tries: 0,
      try_assists: 0,
      line_breaks: 0,
      goals: 0,
      metres_gained: 0,
      kick_metres: 0,
      tackles: 0,
      missed_tackles: 0,
      tackle_breaks: 0,
      errors: 0,
      penalties_conceded: 0,
      minutes: 0,
    };

    // Filter players that have 2025 data
    const playersWith2025Data = (playersData as Player[]).filter((player: Player) => player['2025']);
    
    if (playersWith2025Data.length === 0) {
      return NextResponse.json({ error: 'No 2025 data available' }, { status: 404 });
    }

    // Calculate averages for each field
    const fieldNames: (keyof LeagueAverages2025)[] = [
      'tries', 'try_assists', 'line_breaks', 'goals', 'metres_gained',
      'kick_metres', 'tackles', 'missed_tackles', 'tackle_breaks',
      'errors', 'penalties_conceded', 'minutes'
    ];

    fieldNames.forEach(field => {
      const sum = playersWith2025Data.reduce((acc: number, player: Player) => {
        return acc + (player['2025']?.[field] || 0);
      }, 0);
      leagueAverages[field] = sum / playersWith2025Data.length;
    });

    return NextResponse.json({
      leagueAverages,
      totalPlayers: playersWith2025Data.length,
      message: 'League averages calculated successfully'
    });

  } catch (error) {
    console.error('Error calculating league averages:', error);
    return NextResponse.json(
      { error: 'Failed to calculate league averages' },
      { status: 500 }
    );
  }
}
