'use client';

import { useEffect, useState } from 'react';

type Player = {
  id: number;
  name: string;
  team: string;
  position?: string;
  positions?: string[];
  projectedFantasyPoints: number;
  fantasyPoints: number;
};

const fmt = (n: number) => (Number.isFinite(n) ? n.toFixed(2) : '-');

export default function TopPlayersTable() {
  const [players, setPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchPlayers = async () => {
      try {
        setLoading(true);
        const response = await fetch('/api/players');
        if (!response.ok) {
          throw new Error('Failed to fetch players');
        }
        const data = await response.json();
        // Get top 10 players
        setPlayers(data.slice(0, 10));
      } catch (err) {
        setError('Failed to load top players');
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    fetchPlayers();
  }, []);

  const getPosition = (player: Player): string => {
    if (player.position) return player.position;
    if (player.positions && player.positions.length > 0) {
      return player.positions.join(', ');
    }
    return 'N/A';
  };

  // Calculate max values for mini bar charts
  const maxProj = Math.max(1, ...players.map((p) => p.projectedFantasyPoints));
  const maxActual = Math.max(1, ...players.map((p) => p.fantasyPoints));

  if (loading) {
    return (
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="px-6 py-4 flex items-center justify-center">
          <div className="text-sm text-slate-500">Loading...</div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="px-6 py-4">
          <h3 className="text-lg font-semibold text-slate-900 mb-2">
            Top 10 Players
          </h3>
          <div className="text-sm text-red-600">{error}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="min-w-full">
          <thead className="bg-slate-900 text-left text-sm font-semibold text-white">
            <tr>
              <th className="px-4 py-3">Rank</th>
              <th className="px-4 py-3">Player</th>
              <th className="px-4 py-3">Team</th>
              <th className="px-4 py-3">Position</th>
              <th className="px-4 py-3">Proj PPG</th>
              <th className="px-4 py-3">Actual PPG</th>
              <th className="px-4 py-3">Diff</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 text-sm">
            {players.map((player, index) => {
              const diff = player.fantasyPoints - player.projectedFantasyPoints;
              const maxAbsDiff = Math.max(1, ...players.map((p) => Math.abs(p.fantasyPoints - p.projectedFantasyPoints)));

              return (
                <tr
                  key={player.id}
                  className="transition-colors hover:bg-slate-50"
                >
                  <td className="px-4 py-3 font-semibold text-slate-700">
                    {index + 1}
                  </td>

                  <td className="px-4 py-3">
                    <span className="font-medium text-slate-900">
                      {player.name}
                    </span>
                  </td>

                  <td className="px-4 py-3">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                      {player.team}
                    </span>
                  </td>

                  <td className="px-4 py-3">
                    <span className="text-slate-700">{getPosition(player)}</span>
                  </td>

                  {/* Proj PPG + mini bar chart */}
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="h-2 w-28 rounded bg-slate-100">
                        <div
                          className="h-2 rounded bg-blue-500"
                          style={{
                            width: `${Math.min(
                              100,
                              (player.projectedFantasyPoints / maxProj) * 100
                            )}%`,
                          }}
                        />
                      </div>
                      <span className="tabular-nums text-slate-800">
                        {fmt(player.projectedFantasyPoints)}
                      </span>
                    </div>
                  </td>

                  {/* Actual PPG + mini bar chart */}
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="h-2 w-28 rounded bg-slate-100">
                        <div
                          className="h-2 rounded bg-violet-500"
                          style={{
                            width: `${Math.min(
                              100,
                              (player.fantasyPoints / maxActual) * 100
                            )}%`,
                          }}
                        />
                      </div>
                      <span className="tabular-nums text-slate-800">
                        {fmt(player.fantasyPoints)}
                      </span>
                    </div>
                  </td>

                  {/* Diff PPG + color coding */}
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="h-2 w-28 rounded bg-slate-100">
                        <div
                          className={`h-2 rounded ${
                            diff >= 0 ? 'bg-emerald-500' : 'bg-rose-500'
                          }`}
                          style={{
                            width: `${Math.min(
                              100,
                              (Math.abs(diff) / maxAbsDiff) * 100
                            )}%`,
                          }}
                        />
                      </div>
                      <span
                        className={`tabular-nums font-semibold ${
                          diff >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {fmt(diff)}
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}

            {players.length === 0 && !error && (
              <tr>
                <td
                  className="px-4 py-10 text-center text-slate-500"
                  colSpan={7}
                >
                  No data found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

