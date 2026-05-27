'use client';

import { useState, useEffect, useMemo } from 'react';
import { Player, DraftConfig, CurrentTurn, DraftPick, Strategy } from '../types';
import {
  POSITION_NAMES,
  ROSTER_REQUIREMENTS,
  TEAM_COLORS,
  isUserTurn,
  getNextTurn,
  getPickOrder,
  getNextPicks,
  getBestAvailablePlayer,
  calculateRosterCounts,
  canPlacePlayerInPosition,
  getFilteredPlayers,
  calculateWeightedScore
} from '../draftLogic';
import PlayerRanking from '../../components/PlayerRanking';
import { PlayerMatchingService } from '../services/playerMatchingService';
import { PlayerWeights } from '../types';

/* -------------------------------
   Display names for roster slots
-------------------------------- */
const ROSTER_DISPLAY_NAMES: Record<string, string> = {
  FB: 'Fullback',
  WG: 'Winger',
  C: 'Centre',
  FE: 'Five-Eighth',
  HB: 'Halfback',
  PR: 'Prop',
  HK: 'Hooker',
  SR: 'Second Row',
  LK: 'Lock',
  INT: 'Interchange',
  EMG: 'Emergency'
};

/* -------------------------------
   Small utilities
-------------------------------- */
const cx = (...cls: (string | false | undefined)[]) => cls.filter(Boolean).join(' ');

const toList = (txt?: string) =>
  (txt ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

const fromList = (arr?: string[]) => (Array.isArray(arr) ? arr.join(', ') : '');

const toggleArrItem = (arr: string[] | undefined, item: string) => {
  const set = new Set(arr ?? []);
  set.has(item) ? set.delete(item) : set.add(item);
  return Array.from(set);
};

// 提取 positions（用于“Position Priority”动态渲染）
function extractPositionsFromPlayer(p: any): string[] {
  if (!p || typeof p !== 'object') return [];
  const candidates: any[] = [
    p.position,
    p.positions,
    p.fantasy_position,
    p.fantasyPosition,
    p.pos,
    p.role,
  ].filter((x) => x != null);

  for (const c of candidates) {
    if (Array.isArray(c)) {
      return c.map((s) => String(s).trim()).filter(Boolean);
    }
    if (typeof c === 'string' && c.trim()) {
      return c
        .split(/[\/,&|;]+|\s*&\s*|\s*,\s*/g)
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return [];
}

// 提取 team（用于 Team Preferences）
function extractTeamFromPlayer(p: any): string | null {
  const team = p?.team ?? p?.club ?? p?.nrl_team ?? p?.NRLTeam ?? null;
  return team && String(team).trim() ? String(team).trim() : null;
}

/* -------------------------------
   Reusable UI tokens
-------------------------------- */
const TOKENS = {
  card: 'bg-white rounded-xl border border-gray-200 shadow-sm',
  section: 'bg-white rounded-2xl border border-gray-200 shadow-sm',
  title: 'text-lg font-semibold text-gray-900',
  sub: 'text-xs text-gray-500',
};

/* -------------------------------
   Chips for team preferences
-------------------------------- */
function Chip({
  label,
  active,
  onToggle,
}: {
  label: string;
  active: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={cx(
        'px-3 py-1 rounded-full text-sm border transition',
        active
          ? 'bg-blue-600 text-white border-blue-600'
          : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
      )}
    >
      {label}
    </button>
  );
}

/* -------------------------------
   Top banner showing whose turn
-------------------------------- */
function TurnBanner({
  isUser,
  round,
  pickingTeam,
  modeLabel,
}: { isUser: boolean; round: number; pickingTeam?: number; modeLabel: string }) {
  return (
    <div className="sticky top-0 z-20 mb-6">
      <div
        className={cx(
          'rounded-2xl border px-4 py-3',
          isUser ? 'bg-blue-50 border-blue-200' : 'bg-gray-50 border-gray-200'
        )}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-baseline gap-3">
            <h1 className="text-2xl font-bold text-gray-900">
              Round {round}: {isUser ? 'Your Turn' : `Team ${pickingTeam}'s Turn`}
            </h1>
            <span className="text-xs px-2 py-1 rounded-full bg-gray-200 text-gray-700">{modeLabel}</span>
          </div>
          <p className="text-sm text-gray-700">
            {isUser ? 'Drag a player to a roster slot to pick.' : 'Click a player to record opponent pick.'}
          </p>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------
   Roster Slot with progress bar
-------------------------------- */
function RosterSlot({
  pos,
  required,
  count,
  children,
}: {
  pos: string; required: number; count: number; children: React.ReactNode
}) {
  const full = count >= required;
  const some = !full && count > 0;
  return (
    <div
      className={cx(
        'p-3 rounded-xl border-2 border-dashed text-center transition-colors',
        full ? 'bg-green-50 border-green-300'
             : some ? 'bg-blue-50 border-blue-300'
                    : 'bg-white border-gray-300 hover:border-gray-400'
      )}
    >
      <div className="flex items-center justify-between mb-1">
        <div className="text-sm font-medium text-gray-900">{ROSTER_DISPLAY_NAMES[pos] || pos}</div>
        <div className={cx('text-xs', full ? 'text-green-700' : 'text-gray-500')}>{count}/{required}</div>
      </div>
      <div className="h-1.5 w-full bg-gray-200 rounded-full mb-2 overflow-hidden">
        <div
          className={cx('h-full', full ? 'bg-green-600' : 'bg-blue-600')}
          style={{ width: `${Math.min(100, (count / required) * 100)}%` }}
        />
      </div>
      {children}
    </div>
  );
}

/* -------------------------------
   Player card for list
   （清晰徽章：Team + Positions）
-------------------------------- */
function PlayerCard({
  player,
  matchingScore,
  draggable,
  highlighted,          // watchlist / preferred team
  deEmphasized,         // do-not-draft / avoided team
  onClick,
  onDragStart,
}: {
  player: Player;
  matchingScore: string;
  draggable: boolean;
  highlighted?: boolean;
  deEmphasized?: boolean;
  onClick?: () => void;
  onDragStart?: (e: React.DragEvent) => void;
}) {
  const posText = player.positions?.length
    ? player.positions.map(pos => POSITION_NAMES[pos as keyof typeof POSITION_NAMES]).join(', ')
    : 'Unknown';

  return (
    <div
      role="button"
      onClick={onClick}
      draggable={draggable}
      onDragStart={onDragStart}
      className={cx(
        TOKENS.card,
        'p-3 group transition transform',
        draggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
        highlighted && 'ring-1 ring-green-300 bg-green-50',
        deEmphasized && 'bg-red-50 ring-1 ring-red-300 opacity-60',
        'hover:shadow-md hover:-translate-y-[1px]'
      )}
    >
      <div className="flex items-start gap-3">
        {/* 抓手符号 */}
        <div className="mt-1 text-gray-400 select-none">⋮⋮</div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <div className="font-semibold text-gray-900 text-sm truncate">{player.name}</div>
            {highlighted && <span className="text-[10px] px-1.5 py-0.5 rounded bg-green-600 text-white">Watch</span>}
            {deEmphasized && <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-600 text-white">DND</span>}
          </div>

          {/* Team 与 Positions 用徽章清晰展示 */}
          <div className="mt-1 flex items-center gap-2 flex-wrap">
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-gray-200 text-gray-800">
              {player.team || 'Unknown Team'}
            </span>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">
              {posText}
            </span>
          </div>
        </div>
        <div className='flex gap-4'>
          <div className="text-right min-w-[52px]">
            <div className="text-[11px] text-gray-500">Pred. Avg</div>
            <div className="text-xl font-bold text-blue-700 leading-none">
              {player.projectedFantasyPoints.toFixed(1)}
            </div>
          </div>
          <div className="text-right min-w-[52px]">
            <div className="text-[11px] text-gray-500">Strategic Score</div>
            <div className="text-xl font-bold text-green-600 leading-none">
              {matchingScore}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------
   Storage keys
-------------------------------- */
const STORAGE_KEYS = {
  DRAFT_CONFIG: 'draftConfig',
  DRAFT_STRATEGY: 'draftStrategy',
} as const;

/* -------------------------------
   Main Component
-------------------------------- */
export default function DraftAssistant() {
  // State
  const [players, setPlayers] = useState<Player[]>([]);
  const [mySquad, setMySquad] = useState<Player[]>([]);
  const [rosterAssignments, setRosterAssignments] = useState<Record<string, Player[]>>({
    FB: [], WG: [], C: [], FE: [], HB: [], PR: [], HK: [], SR: [], LK: [], INT: [], EMG: []
  });
  const [draftedPlayers, setDraftedPlayers] = useState<DraftPick[]>([]);
  const [draftConfig, setDraftConfig] = useState<DraftConfig>({
    numTeams: 4,
    myPickNum: 1,
    draftType: 'Snake',
    draftMode: 'Live'
  });
  const [strategy, setStrategy] = useState<Strategy>({
    positionWeights: {},
    preferredTeams: [],
    avoidedTeams: [],
    watchlist: [],
    doNotDraft: [],
    riskTolerance: 40,
    tiebreakers: {
      preferConsistent: true,
      preferUpside: false,
      preferPreferredTeams: true,
    },
  });
  const [currentTurn, setCurrentTurn] = useState<CurrentTurn>({ round: 1, pick: 1 });
  const [isDraftStarted, setIsDraftStarted] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [positionFilter, setPositionFilter] = useState('All');
  const [matchingService] = useState(new PlayerMatchingService());
  const [isMatchingServiceInitialized, setIsMatchingServiceInitialized] = useState(false);
  const [userWeights, setUserWeights] = useState<PlayerWeights>(matchingService.getDefaultWeights());
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);

  // Storage key for user preferences
  const PLAYER_WEIGHTS_STORAGE_KEY = 'playerMatchingWeights';

  // Load saved player weights on mount
  useEffect(() => {
    const savedWeights = localStorage.getItem(PLAYER_WEIGHTS_STORAGE_KEY);
    if (savedWeights) {
      try {
        const parsedWeights = JSON.parse(savedWeights);
        setUserWeights(parsedWeights);
      } catch (error) {
        console.warn('Failed to load saved player weights:', error);
      }
    }
  }, []);

  // Handle weight changes and save to localStorage
  const handleWeightsChange = (newWeights: PlayerWeights) => {
    setUserWeights(newWeights);
    localStorage.setItem(PLAYER_WEIGHTS_STORAGE_KEY, JSON.stringify(newWeights));
    setLastSaved(new Date());
  };

  // Load saved settings and auto-start draft
  useEffect(() => {
    try {
      const savedConfig = localStorage.getItem(STORAGE_KEYS.DRAFT_CONFIG);
      if (savedConfig) {
        const config = JSON.parse(savedConfig);
        setDraftConfig(config);
        // Auto-start the draft when config is loaded
        setIsDraftStarted(true);
      }
    } catch { /* ignore */ }

    try {
      const savedStrategy = localStorage.getItem(STORAGE_KEYS.DRAFT_STRATEGY);
      if (savedStrategy) setStrategy(JSON.parse(savedStrategy));
    } catch { /* ignore */ }
  }, []);

  // Persist settings
  useEffect(() => {
    if (!isLoading) {
      try { localStorage.setItem(STORAGE_KEYS.DRAFT_CONFIG, JSON.stringify(draftConfig)); } catch {}
    }
  }, [draftConfig, isLoading]);

  useEffect(() => {
    if (!isLoading) {
      try { localStorage.setItem(STORAGE_KEYS.DRAFT_STRATEGY, JSON.stringify(strategy)); } catch {}
    }
  }, [strategy, isLoading]);

  // Fetch players
  useEffect(() => {
    const fetchPlayers = async () => {
      try {
        const response = await fetch('/api/players');
        const data = await response.json();
        const playersWithPickStatus = data.map((player: Player) => ({
          ...player,
          isPicked: false
        }));
        setPlayers(playersWithPickStatus);
      } catch (error) {
        console.error('Failed to fetch players:', error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchPlayers();
  }, []);

  // Initialize matching service
  useEffect(() => {
    const initializeMatchingService = async () => {
      await matchingService.initialize();
      setIsMatchingServiceInitialized(true);
    };
    initializeMatchingService();
  }, [matchingService]);

  // Auto-pick simulation for opponents (only in Mock mode)
  useEffect(() => {
    if (!isDraftStarted || isLoading || draftConfig.draftMode !== 'Mock') return;

    const simulateOpponentPick = () => {
      if (isUserTurn(draftConfig, currentTurn)) return;

      const availablePlayers = players.filter(p => !p.isPicked);
      const bestPlayer = getBestAvailablePlayer(availablePlayers, strategy.positionWeights);

      if (bestPlayer) {
        setPlayers(prev => prev.map(p =>
          p.id === bestPlayer.id ? { ...p, isPicked: true } : p
        ));

        const pickOrder = Math.floor(Math.random() * draftConfig.numTeams) + 1;
        const draftPick: DraftPick = {
          round: currentTurn.round,
          pick: currentTurn.pick,
          player: bestPlayer,
          team: `Team ${pickOrder}`
        };
        setDraftedPlayers(prev => [...prev, draftPick]);
        setCurrentTurn(getNextTurn(draftConfig, currentTurn));
      }
    };

    const timer = setTimeout(simulateOpponentPick, 1000);
    return () => clearTimeout(timer);
  }, [isDraftStarted, currentTurn, players, draftConfig, isLoading, strategy.positionWeights]);

  // Handle opponent pick (Live mode)
  const handleDraftPick = (player: Player) => {
    const isUserPick = isUserTurn(draftConfig, currentTurn);
    if (!isUserPick && draftConfig.draftMode === 'Live') {
      setPlayers(prev => prev.map(p =>
        p.id === player.id ? { ...p, isPicked: true } : p
      ));
      const pickOrder = getPickOrder(draftConfig, currentTurn);
      const draftPick: DraftPick = {
        round: currentTurn.round,
        pick: currentTurn.pick,
        player,
        team: `Team ${pickOrder}`
      };
      setDraftedPlayers(prev => [...prev, draftPick]);
      setCurrentTurn(getNextTurn(draftConfig, currentTurn));
      return;
    }
    if (isUserPick) {
      alert('Please drag and drop players onto roster positions to make your pick.');
      return;
    }
  };

  // Handle dropping a player to roster slot
  const handleDropPlayer = (player: Player, rosterPosition: string) => {
    if (!isUserTurn(draftConfig, currentTurn)) return;

    if (!canPlacePlayerInPosition(player, rosterPosition, mySquad, rosterAssignments)) {
      alert(`Cannot place ${player.name} in ${ROSTER_DISPLAY_NAMES[rosterPosition] || rosterPosition} position.`);
      return;
    }

    setPlayers(prev => prev.map(p =>
      p.id === player.id ? { ...p, isPicked: true } : p
    ));
    setMySquad(prev => [...prev, player]);

    setRosterAssignments(prev => ({
      ...prev,
      [rosterPosition]: [...(prev[rosterPosition] || []), player]
    }));

    const draftPick: DraftPick = {
      round: currentTurn.round,
      pick: currentTurn.pick,
      player,
      team: 'Your Team'
    };
    setDraftedPlayers(prev => [...prev, draftPick]);
    setCurrentTurn(getNextTurn(draftConfig, currentTurn));
  };

  const handleResetStrategy = () => {
    setStrategy({
      positionWeights: {},
      preferredTeams: [],
      avoidedTeams: [],
      watchlist: [],
      doNotDraft: [],
      riskTolerance: 40,
      tiebreakers: {
        preferConsistent: true,
        preferUpside: false,
        preferPreferredTeams: true,
      },
    });
  };

  // Filter, sort
  const filteredPlayers = useMemo(() => {
    const rawFiltered = getFilteredPlayers(players, positionFilter);
    return rawFiltered.sort((a, b) => {
      const scoreA = calculateWeightedScore(a, strategy.positionWeights);
      const scoreB = calculateWeightedScore(b, strategy.positionWeights);
      return scoreB - scoreA;
    });
  }, [players, positionFilter, strategy.positionWeights]);

  // Unique positions/teams for controls
  const positions = useMemo(() => {
    const set = new Set<string>();
    for (const p of players) extractPositionsFromPlayer(p).forEach((pos) => set.add(pos));
    return Array.from(set).sort();
  }, [players]);

  const teams = useMemo(() => {
    const set = new Set<string>();
    for (const p of players) {
      const t = extractTeamFromPlayer(p);
      if (t) set.add(t);
    }
    return Array.from(set).sort();
  }, [players]);

  // Roster counts
  const myRosterCounts = useMemo(
    () => calculateRosterCounts(mySquad, rosterAssignments),
    [mySquad, rosterAssignments]
  );

  if (isLoading) {
    return (
      <main className="flex min-h-screen bg-gray-50 items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading players...</p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50">
      {/* Draft UI */}
      {isDraftStarted && (
        <div className="max-w-7xl mx-auto px-4 py-6">
          {/* Picking Next Queue：同宽芯片 + 同行 Round 胶囊 */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 mb-4">
            <h3 className="text-center font-semibold text-gray-900 mb-3">Picking Next</h3>
            <div className="bg-gray-50 rounded-xl p-3 relative">
              <div className="absolute inset-y-0 right-0 w-20 bg-gradient-to-l from-gray-50 to-transparent pointer-events-none" />
              <div className="flex items-center gap-3 overflow-x-auto pb-2">
                {getNextPicks(draftConfig, currentTurn, 20).map((pick, idx, arr) => {
                  const isCurrent = idx === 0;
                  const chipCls = cx(
                    'rounded-lg text-white text-sm font-medium text-center',
                    'flex items-center justify-center',
                    'w-[84px] h-9', // 同宽同高
                    isCurrent && 'ring-2 ring-gray-800/60',
                    TEAM_COLORS[pick.teamNumber] || 'bg-gray-500',
                    idx >= 12 && 'opacity-50'
                  );
                  const showRoundDivider = idx < arr.length - 1 && pick.round !== arr[idx + 1].round;

                  return (
                    <div key={`${pick.round}-${pick.pick}`} className="flex items-center">
                      <div className={chipCls}>
                        {pick.teamNumber === draftConfig.myPickNum ? 'You' : `Team ${pick.teamNumber}`}
                      </div>
                      {showRoundDivider && (
                        <span className="mx-3 px-2 py-0.5 text-xs rounded-full bg-gray-200 text-gray-700 whitespace-nowrap">
                          Round {arr[idx + 1].round}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Turn Banner */}
          <TurnBanner
            isUser={isUserTurn(draftConfig, currentTurn)}
            round={currentTurn.round}
            pickingTeam={getPickOrder(draftConfig, currentTurn)}
            modeLabel={draftConfig.draftMode === 'Live' ? 'Live Assistant' : 'Mock Draft'}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Draft Board */}
            <div className="lg:col-span-4">
              <div className={cx(TOKENS.section, 'p-4')}>
                <div className="flex justify-between items-center mb-4">
                  <h2 className={TOKENS.title}>Draft Board</h2>
                  <div className="px-3 py-1 bg-blue-100 text-blue-800 text-sm font-medium rounded">
                    Current: Round {currentTurn.round}
                  </div>
                </div>
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {[...draftedPlayers].reverse().map((pick, index) => (
                    <div key={draftedPlayers.length - 1 - index}>
                      {index > 0 && pick.round < [...draftedPlayers].reverse()[index - 1].round && (
                        <div className="my-2 text-center">
                          <span className="px-2 py-1 bg-gray-200 text-gray-700 text-xs font-medium rounded">
                            Round {pick.round}
                          </span>
                        </div>
                      )}
                      <div className="text-sm p-2 bg-gray-50 rounded">
                        <div className="font-medium text-gray-900">
                          Round {pick.round}, Pick {pick.pick} • {pick.team}
                        </div>
                        <div className="text-gray-700">{pick.player.name} ({pick.player.team})</div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-4 text-center text-sm text-gray-600">
                  Round {currentTurn.round}, Pick {currentTurn.pick}
                  {isUserTurn(draftConfig, currentTurn)
                    ? <span className="text-blue-600 font-medium"> • Your Turn</span>
                    : <span className="text-gray-500"> • Opponent's Turn</span>}
                </div>
              </div>
            </div>

            {/* Roster Grid */}
            <div className="lg:col-span-4">
              <div className={cx(TOKENS.section, 'p-4')}>
                <h2 className={cx(TOKENS.title, 'mb-4')}>My Roster</h2>
                <div className="grid grid-cols-2 gap-3">
                  {Object.entries(ROSTER_REQUIREMENTS).map(([pos, required]) => (
                    <div
                      key={pos}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (!isUserTurn(draftConfig, currentTurn)) return;
                        const playerData = e.dataTransfer.getData('application/json');
                        if (!playerData) return;
                        try {
                          const player = JSON.parse(playerData);
                          const canDrop = canPlacePlayerInPosition(player, pos, mySquad, rosterAssignments);
                          if (canDrop) {
                            e.currentTarget.classList.add('border-blue-400', 'bg-blue-50');
                            e.currentTarget.classList.remove('border-red-400', 'bg-red-50');
                          } else {
                            e.currentTarget.classList.add('border-red-400', 'bg-red-50');
                            e.currentTarget.classList.remove('border-blue-400', 'bg-blue-50');
                          }
                        } catch {}
                      }}
                      onDragLeave={(e) => {
                        e.preventDefault();
                        e.currentTarget.classList.remove('border-blue-400', 'border-red-400', 'bg-red-50', 'bg-blue-50');
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        e.currentTarget.classList.remove('border-blue-400', 'bg-blue-50', 'border-red-400', 'bg-red-50');
                        if (!isUserTurn(draftConfig, currentTurn)) return;
                        const playerData = e.dataTransfer.getData('application/json');
                        if (!playerData) return;
                        try {
                          const player = JSON.parse(playerData);
                          handleDropPlayer(player, pos);
                        } catch {}
                      }}
                    >
                      <RosterSlot
                        pos={pos}
                        required={required}
                        count={myRosterCounts[pos]}
                      >
                        {(rosterAssignments[pos] || [])
                          .slice(0, required)
                          .map((player) => (
                            <div key={player.id} className="mt-2 px-2 py-1 bg-white border rounded text-xs flex items-center justify-between">
                              <span className="font-medium text-gray-900 truncate">{player.name}</span>
                              <span className="text-gray-500">{player.team}</span>
                            </div>
                          ))}
                      </RosterSlot>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Player List */}
            <div className="lg:col-span-4">
              <div className="bg-white rounded-lg shadow p-4">
                {/* Player List Header */}
                <div className="mb-4">
                  <div className="flex justify-between items-center mb-4">
                    <h2 className="text-lg font-semibold text-gray-900">Available Players</h2>
                    <select
                      value={positionFilter}
                      onChange={(e) => setPositionFilter(e.target.value)}
                      className="px-3 py-1 border border-gray-300 rounded text-sm text-gray-900 bg-white"
                    >
                      <option value="All">All Positions</option>
                      <option value="HK">Hooker</option>
                      <option value="PR">Prop</option>
                      <option value="SR">Second Row</option>
                      <option value="LK">Lock</option>
                      <option value="HB">Halfback</option>
                      <option value="FE">Five-Eighth</option>
                      <option value="C">Centre</option>
                      <option value="WG">Winger</option>
                      <option value="FB">Fullback</option>
                    </select>
                  </div>
                  
                </div>

                {/* Player List */}
                <div className="space-y-2 max-h-[32rem] overflow-y-auto pr-1">
                  {filteredPlayers.map((p) => {
                    const isWatch = strategy.watchlist.includes(p.name);
                    const isDND = strategy.doNotDraft.includes(p.name);
                    const isPreferred = strategy.preferredTeams.includes(p.team);
                    const isAvoided = strategy.avoidedTeams.includes(p.team);

                    return (
                      <PlayerCard
                        key={p.id}
                        matchingScore={matchingService.calculateSimilarity(p, userWeights).toFixed(1)}
                        player={p}
                        draggable={isUserTurn(draftConfig, currentTurn)}
                        highlighted={isWatch || (!isWatch && !isDND && isPreferred)}
                        deEmphasized={isDND || (!isWatch && !isDND && isAvoided)}
                        onClick={() => handleDraftPick(p)}
                        onDragStart={(e) => {
                          if (!isUserTurn(draftConfig, currentTurn)) { e.preventDefault(); return; }
                          e.dataTransfer.setData('application/json', JSON.stringify(p));
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Advanced Filters Side Tab */}
      <div className={`fixed right-0 top-0 h-full w-1/2 max-w-2xl bg-white shadow-xl z-50 transform transition-all duration-300 ease-in-out ${
        showAdvancedFilters ? 'translate-x-0' : 'translate-x-full'
      }`}>
        <div className="flex flex-col h-full">
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-gray-200 bg-gray-50">
            <button
              onClick={() => setShowAdvancedFilters(false)}
              className="p-2 hover:bg-gray-200 rounded-lg transition-colors"
            >
              <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          
          {/* Content */}
          <div className="flex-1 overflow-y-auto p-4 space-y-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Draft Strategy</h3>
            {/* Player Ranking Section */}
            <div>
              <PlayerRanking 
                players={filteredPlayers} 
                onWeightsChange={handleWeightsChange}
                compact={false}
                initialWeights={userWeights}
              />
            </div>

            {/* Draft Strategy Section */}
            <div className="border-t border-gray-200 pt-6">              
              {/* Risk & Tiebreakers */}
              <div className="mb-6">
                <h4 className="text-md font-medium text-gray-900 mb-3">Risk Tolerance & Tiebreakers</h4>
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="flex items-center gap-2 text-sm text-gray-900">
                      <input
                        type="checkbox"
                        checked={strategy.tiebreakers.preferConsistent}
                        onChange={(e) => setStrategy((s) => ({ ...s, tiebreakers: { ...s.tiebreakers, preferConsistent: e.target.checked } }))}
                      />
                      Prefer consistent performers (lower variance)
                    </label>
                    <label className="flex items-center gap-2 text-sm text-gray-900">
                      <input
                        type="checkbox"
                        checked={strategy.tiebreakers.preferUpside}
                        onChange={(e) => setStrategy((s) => ({ ...s, tiebreakers: { ...s.tiebreakers, preferUpside: e.target.checked } }))}
                      />
                      Prefer upside potential
                    </label>
                    <label className="flex items-center gap-2 text-sm text-gray-900">
                      <input
                        type="checkbox"
                        checked={strategy.tiebreakers.preferPreferredTeams}
                        onChange={(e) => setStrategy((s) => ({ ...s, tiebreakers: { ...s.tiebreakers, preferPreferredTeams: e.target.checked } }))}
                      />
                      Tiebreak towards Preferred Teams
                    </label>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600 mb-2">
                      Risk Tolerance: <b>{strategy.riskTolerance}</b> (0 = Conservative, 100 = Aggressive)
                    </p>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={strategy.riskTolerance}
                      onChange={(e) => setStrategy((s) => ({ ...s, riskTolerance: Number(e.target.value) }))}
                      className="w-full"
                    />
                  </div>
                </div>
              </div>

              {/* Watchlist & Do-Not-Draft */}
              <div className="space-y-4 mb-6">
                <div>
                  <h4 className="text-md font-medium text-gray-900 mb-2">Watchlist</h4>
                  <textarea
                    className="w-full rounded-lg border border-gray-300 p-3 focus:outline-none focus:ring-2 focus:ring-blue-200 text-gray-900 text-sm"
                    rows={2}
                    placeholder="e.g. Nathan Cleary, Kalyn Ponga"
                    value={fromList(strategy.watchlist)}
                    onChange={(e) => setStrategy((s) => ({ ...s, watchlist: toList(e.target.value) }))}
                  />
                </div>
                <div>
                  <h4 className="text-md font-medium text-gray-900 mb-2">Do-Not-Draft</h4>
                  <textarea
                    className="w-full rounded-lg border border-gray-300 p-3 focus:outline-none focus:ring-2 focus:ring-blue-200 text-gray-900 text-sm"
                    rows={2}
                    placeholder="e.g. Injured Player A"
                    value={fromList(strategy.doNotDraft)}
                    onChange={(e) => setStrategy((s) => ({ ...s, doNotDraft: toList(e.target.value) }))}
                  />
                </div>
              </div>

              {/* Position Priority */}
              <div className="mb-6">
                <h4 className="text-md font-medium text-gray-900 mb-3">Position Priority</h4>
                <p className="text-xs text-gray-600 mb-3">Adjust how much to boost or penalize each position (−20% ~ +20%)</p>
                {positions.length === 0 ? (
                  <div className="text-gray-500 text-sm">No positions detected.</div>
                ) : (
                  <div className="space-y-3">
                    {positions.map((pos) => {
                      const val = strategy.positionWeights[pos] ?? 0;
                      return (
                        <div key={pos} className="rounded-lg border border-gray-100 p-3">
                          <div className="flex items-center justify-between mb-2">
                            <span className="font-medium text-gray-900 text-sm">{ROSTER_DISPLAY_NAMES[pos as keyof typeof ROSTER_DISPLAY_NAMES] || pos}</span>
                            <span className="text-xs text-gray-600">
                              {val > 0 ? `+${val}%` : `${val}%`}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={-20}
                            max={20}
                            step={1}
                            value={val}
                            onChange={(e) => setStrategy((s) => ({ ...s, positionWeights: { ...s.positionWeights, [pos]: Number(e.target.value) } }))}
                            className="w-full"
                          />
                          <div className="flex justify-between text-xs text-gray-500 mt-1">
                            <span>-20%</span><span>0%</span><span>+20%</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Team Preferences */}
              <div className="mb-6">
                <h4 className="text-md font-medium text-gray-900 mb-3">Team Preferences</h4>
                {teams.length === 0 ? (
                  <div className="text-gray-500 text-sm">No teams detected.</div>
                ) : (
                  <>
                    <div className="mb-3">
                      <h5 className="text-sm font-medium text-gray-700 mb-2">Preferred Teams</h5>
                      <div className="flex flex-wrap gap-2">
                        {teams.map((t) => (
                          <Chip
                            key={`pt-${t}`}
                            label={t}
                            active={strategy.preferredTeams.includes(t)}
                            onToggle={() => setStrategy((s) => ({ ...s, preferredTeams: toggleArrItem(s.preferredTeams, t) }))}
                          />
                        ))}
                      </div>
                    </div>
                    <div>
                      <h5 className="text-sm font-medium text-gray-700 mb-2">Avoided Teams</h5>
                      <div className="flex flex-wrap gap-2">
                        {teams.map((t) => (
                          <Chip
                            key={`at-${t}`}
                            label={t}
                            active={strategy.avoidedTeams.includes(t)}
                            onToggle={() => setStrategy((s) => ({ ...s, avoidedTeams: toggleArrItem(s.avoidedTeams, t) }))}
                          />
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
          
          {/* Footer */}
          <div className="p-4 border-t border-gray-200 bg-gray-50">
            <div className="text-xs text-gray-600 text-center">
              Changes are automatically saved
            </div>
          </div>
        </div>
        
        {/* Side Toggle Button - Only show when draft has started */}
        {isDraftStarted && (
          <button
            onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
            className={`absolute -left-12 top-1/2 transform -translate-y-1/2 w-12 h-42 text-white rounded-l-lg flex items-center justify-center transition-all duration-200 shadow-lg ${
              showAdvancedFilters 
                ? 'bg-gray-600 hover:bg-gray-700' 
                : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
          <div className="flex items-center space-x-2">
            {showAdvancedFilters ? (
              // Close icon (left arrow)
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            ) : (
              // Open icon (filter icon)
              <div className="flex flex-col items-center gap-2">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 100 4m0-4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 100 4m0-4v2m0-6V4" />
                </svg>
                <span 
                className="text-sm font-medium"
                style={{
                  writingMode: 'vertical-rl',
                  textOrientation: 'mixed'
                }}
              >
                Advanced Strategy
              </span>
            </div>
            )}
          </div>
        </button>
        )}
      </div>

      {/* Fallback when draft hasn't started */}
      {!isDraftStarted && (
        <div className="flex min-h-screen items-center justify-center">
          <div className="text-center">
            <p className="text-lg text-gray-600 mb-4">Please configure your draft settings on the dashboard</p>
            <button
              onClick={() => window.location.href = '/'}
              className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              Go to Dashboard
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
