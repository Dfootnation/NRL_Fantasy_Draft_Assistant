export type PlayerStats2025 = {
  tries: number;
  try_assists: number;
  line_breaks: number;
  goals: number;
  metres_gained: number;
  kick_metres: number;
  tackles: number;
  missed_tackles: number;
  tackle_breaks: number;
  errors: number;
  penalties_conceded: number;
  minutes: number;
};

export type PlayerWeights = {
  tries: number;
  try_assists: number;
  line_breaks: number;
  goals: number;
  metres_gained: number;
  kick_metres: number;
  tackles: number;
  missed_tackles: number;
  tackle_breaks: number;
  errors: number;
  penalties_conceded: number;
  minutes: number;
};

export type LeagueAverages2025 = PlayerStats2025;

export type Player = {
  id: number;
  name: string;
  team: string;
  position: string;
  positions?: string[];
  fantasyPoints: number;
  projectedFantasyPoints: number;
  isPicked: boolean;
  "2025"?: PlayerStats2025;
};

export type DraftConfig = {
  numTeams: number;
  myPickNum: number;
  draftType: 'Snake' | 'Linear';
  draftMode: 'Live' | 'Mock';
};

export type CurrentTurn = {
  round: number;
  pick: number;
};

export type DraftPick = {
  round: number;
  pick: number;
  player: Player;
  team: string;
};

export type RosterCounts = Record<string, number>;

export type Strategy = {
  positionWeights: Record<string, number>;   // -20 ~ +20（百分比）
  preferredTeams: string[];                  // 偏好球队
  avoidedTeams: string[];                    // 不要的球队
  watchlist: string[];                       // 关注榜
  doNotDraft: string[];                      // 禁选
  riskTolerance: number;                     // 0 保守 ~ 100 激进
  tiebreakers: {
    preferConsistent: boolean;               // 更稳（低方差）
    preferUpside: boolean;                   // 追上限
    preferPreferredTeams: boolean;           // 平分时偏向"偏好球队"
  };
}
