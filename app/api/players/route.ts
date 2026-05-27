import { NextResponse } from 'next/server';
import playersData from './players.json';

export async function GET() {
  const sortedPlayers = playersData.sort((a, b) => b.projectedFantasyPoints - a.projectedFantasyPoints);
  return NextResponse.json(sortedPlayers);
}
