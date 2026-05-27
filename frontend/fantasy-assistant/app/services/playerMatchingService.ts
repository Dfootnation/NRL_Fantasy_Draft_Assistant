import { Player, PlayerWeights, LeagueAverages2025, PlayerStats2025 } from "../types";

export class PlayerMatchingService {
  private leagueAverages: LeagueAverages2025 | null = null;

  async initialize(): Promise<void> {
    try {
      const response = await fetch('/api/league-averages');
      if (response.ok) {
        const data = await response.json();
        this.leagueAverages = data.leagueAverages;
      } else {
        console.error('Failed to fetch league averages');
      }
    } catch (error) {
      console.error('Error initializing PlayerMatchingService:', error);
    }
  }

  calculateSimilarity(
    player: Player,
    userWeights: PlayerWeights
  ): number {
    if (!player['2025'] || !this.leagueAverages) {
      return 0;
    }

    // Normalize player stats based on league averages
    const normalizedStats = this.normalizePlayerStats(player['2025']);
    
    // Calculate weighted similarity score
    let totalScore = 0;
    let totalWeight = 0;
    
    const statKeys: (keyof PlayerStats2025)[] = [
      'tries', 'try_assists', 'line_breaks', 'goals', 'metres_gained',
      'kick_metres', 'tackles', 'missed_tackles', 'tackle_breaks',
      'errors', 'penalties_conceded', 'minutes'
    ];

    statKeys.forEach(stat => {
      const weight = userWeights[stat];
      if (weight > 0) {
        totalScore += normalizedStats[stat] * weight;
        totalWeight += weight;
      }
    });

    // Return similarity score (0-100)
    return totalWeight > 0 ? (totalScore / totalWeight) * 100 : 0;
  }

  private normalizePlayerStats(playerStats: PlayerStats2025): PlayerStats2025 {
    if (!this.leagueAverages) {
      return playerStats;
    }

    const normalized: PlayerStats2025 = {} as PlayerStats2025;
    
    const statKeys: (keyof PlayerStats2025)[] = [
      'tries', 'try_assists', 'line_breaks', 'goals', 'metres_gained',
      'kick_metres', 'tackles', 'missed_tackles', 'tackle_breaks',
      'errors', 'penalties_conceded', 'minutes'
    ];

    statKeys.forEach(stat => {
      const playerValue = playerStats[stat];
      const leagueAverage = this.leagueAverages![stat];
      
      // Calculate how much above/below average the player is
      // Positive values indicate above average, negative below average
      if (leagueAverage > 0) {
        normalized[stat] = (playerValue - leagueAverage) / leagueAverage;
      } else {
        normalized[stat] = 0;
      }
    });

    return normalized;
  }

  // Helper method to get default weights (all equal)
  getDefaultWeights(): PlayerWeights {
    return {
      tries: 1,
      try_assists: 1,
      line_breaks: 1,
      goals: 1,
      metres_gained: 1,
      kick_metres: 1,
      tackles: 1,
      missed_tackles: -1, // Negative weight for missed tackles (lower is better)
      tackle_breaks: 1,
      errors: -1, // Negative weight for errors (lower is better)
      penalties_conceded: -1, // Negative weight for penalties (lower is better)
      minutes: 1,
    };
  }

  // Helper method to create custom weights
  createCustomWeights(overrides: Partial<PlayerWeights>): PlayerWeights {
    const defaultWeights = this.getDefaultWeights();
    return { ...defaultWeights, ...overrides };
  }

  // Method to rank players based on user preferences
  rankPlayers(players: Player[], userWeights: PlayerWeights): Player[] {
    return players
      .map(player => ({
        player,
        score: this.calculateSimilarity(player, userWeights)
      }))
      .sort((a, b) => b.score - a.score)
      .map(item => item.player);
  }
}