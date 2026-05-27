import { Player, DraftConfig, CurrentTurn, DraftPick } from './types';

// Unified position abbreviations (from Python code)
export const POSITION_NAMES = {
  'FB': 'Fullback',
  'WG': 'Winger',
  'C': 'Centre',
  'FE': 'Five-Eighth',
  'HB': 'Halfback',
  'PR': 'Prop',
  'HK': 'Hooker',
  'SR': 'Second Row',
  'LK': 'Lock'
} as const;

// Roster requirements using unified abbreviations
export const ROSTER_REQUIREMENTS = {
  FB: 1,
  WG: 2,
  C: 2,
  FE: 1,
  HB: 1,
  PR: 2,
  HK: 1,
  SR: 2,
  LK: 1,
  INT: 4,
  EMG: 4
};

// Team colors for visual identification (max 16 teams) - darker, less saturated
export const TEAM_COLORS: Record<number, string> = {
  1: 'bg-blue-700',
  2: 'bg-red-700',
  3: 'bg-green-700',
  4: 'bg-yellow-700',
  5: 'bg-purple-700',
  6: 'bg-pink-700',
  7: 'bg-indigo-700',
  8: 'bg-orange-700',
  9: 'bg-teal-700',
  10: 'bg-cyan-700',
  11: 'bg-lime-700',
  12: 'bg-emerald-700',
  13: 'bg-violet-700',
  14: 'bg-fuchsia-700',
  15: 'bg-rose-700',
  16: 'bg-sky-700'
};

// Calculate pick order for current turn
export function getPickOrder(config: DraftConfig, currentTurn: CurrentTurn): number {
  const { numTeams, draftType } = config;
  const { round } = currentTurn;

  if (draftType === 'Linear') {
    return currentTurn.pick;
  }

  // Snake draft: reverse order on even rounds
  if (round % 2 === 1) {
    // Odd rounds: 1, 2, 3, 4...
    return currentTurn.pick;
  } else {
    // Even rounds: 4, 3, 2, 1...
    return numTeams - currentTurn.pick + 1;
  }
}

// Check if it's user's turn
export function isUserTurn(config: DraftConfig, currentTurn: CurrentTurn): boolean {
  const pickOrder = getPickOrder(config, currentTurn);
  return pickOrder === config.myPickNum;
}

// Get next turn
export function getNextTurn(config: DraftConfig, currentTurn: CurrentTurn): CurrentTurn {
  const { numTeams } = config;
  const { round, pick } = currentTurn;

  if (pick < numTeams) {
    return { round, pick: pick + 1 };
  } else {
    return { round: round + 1, pick: 1 };
  }
}

// Calculate weighted score for a player based on position weights
export function calculateWeightedScore(player: Player, positionWeights: Record<string, number>): number {
  if (!player.positions || player.positions.length === 0) {
    return player.projectedFantasyPoints;
  }

  // For players with multiple positions, use the best (highest) weight
  const positionWeightsArr = player.positions
    .map(pos => positionWeights[pos] ?? 0) // Default to 0% if not set
    .filter(weight => !isNaN(weight));

  if (positionWeightsArr.length === 0) {
    return player.projectedFantasyPoints;
  }

  const bestWeight = Math.max(...positionWeightsArr); // Use the highest weight
  const weightMultiplier = 1 + (bestWeight / 100); // Convert percentage to multiplier

  return player.projectedFantasyPoints * weightMultiplier;
}

// Find best available player for opponent pick (using position weights)
export function getBestAvailablePlayer(availablePlayers: Player[], positionWeights: Record<string, number> = {}): Player | null {
  if (availablePlayers.length === 0) return null;

  return availablePlayers.reduce((best, current) => {
    const bestScore = calculateWeightedScore(best, positionWeights);
    const currentScore = calculateWeightedScore(current, positionWeights);
    return currentScore > bestScore ? current : best;
  });
}

// Calculate roster counts for a team
export function calculateRosterCounts(players: Player[], rosterAssignments?: Record<string, Player[]>): Record<string, number> {
  const counts = {
    FB: 0,
    WG: 0,
    C: 0,
    FE: 0,
    HB: 0,
    PR: 0,
    HK: 0,
    SR: 0,
    LK: 0,
    INT: 0,
    EMG: 0
  };

  // If roster assignments are provided, use them for accurate counting
  if (rosterAssignments) {
    Object.entries(rosterAssignments).forEach(([position, playersInPosition]) => {
      if (counts.hasOwnProperty(position)) {
        counts[position as keyof typeof counts] = playersInPosition.length;
      }
    });
  } else {
    // Fallback to old logic for backward compatibility
    players.forEach(player => {
      if (player.positions && player.positions.length > 0) {
        const position = player.positions[0];
        if (counts.hasOwnProperty(position)) {
          counts[position as keyof typeof counts]++;
        }
      }
    });
  }

  return counts;
}

// Check if a player can be placed in a specific roster position
export function canPlacePlayerInPosition(player: Player, rosterPosition: string, currentSquad: Player[], rosterAssignments?: Record<string, Player[]>): boolean {
  const counts = calculateRosterCounts(currentSquad, rosterAssignments);

  // Any player can go into interchange or emergency
  if (rosterPosition === 'INT') {
    return counts.INT < ROSTER_REQUIREMENTS.INT;
  }
  if (rosterPosition === 'EMG') {
    return counts.EMG < ROSTER_REQUIREMENTS.EMG;
  }

  // For specific positions, check if player has that position
  if (player.positions && player.positions.includes(rosterPosition)) {
    const currentCount = counts[rosterPosition as keyof typeof counts] || 0;
    const maxAllowed = ROSTER_REQUIREMENTS[rosterPosition as keyof typeof ROSTER_REQUIREMENTS] || 0;
    return currentCount < maxAllowed;
  }

  return false;
}

// Get all valid roster positions for a player
export function getValidPositionsForPlayer(player: Player): string[] {
  if (!player.positions) return ['INT', 'EMG'];

  const validPositions = [...player.positions]; // All their specific positions

  // Any player can also go into interchange or emergency
  validPositions.push('INT', 'EMG');

  return [...new Set(validPositions)]; // Remove duplicates
}

// Get available players filtered by position
export function getFilteredPlayers(players: Player[], positionFilter: string): Player[] {
  if (positionFilter === 'All') {
    return players.filter(p => !p.isPicked);
  }

  return players.filter(p => {
    if (p.isPicked) return false;
    if (!p.positions) return false;

    // Check if any of the player's positions match the filter
    return p.positions.includes(positionFilter);
  });
}

// Get the next N picks in the draft order
export function getNextPicks(config: DraftConfig, currentTurn: CurrentTurn, count: number = 6): Array<{round: number, pick: number, teamNumber: number}> {
  const picks = [];
  let turn = { ...currentTurn };

  for (let i = 0; i < count; i++) {
    const teamNumber = getPickOrder(config, turn);
    picks.push({
      round: turn.round,
      pick: turn.pick,
      teamNumber
    });
    turn = getNextTurn(config, turn);
  }

  return picks;
}
