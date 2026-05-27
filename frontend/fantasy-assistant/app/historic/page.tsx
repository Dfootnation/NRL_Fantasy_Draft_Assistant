"use client";
import { useEffect, useMemo, useState } from "react";

/** ===== Types ===== */
type HistoricPlayer = {
  player_id: number;
  first_name: string;
  last_name: string;
  position: string;
  fantasy_position: string;
  fantasy_points: number;
  games_played: number;
  minutes: number;
  Tier: number;
  Positional_Tier: number;
};

const PAGE_SIZE = 20;
const HIGHLIGHT_TOP_N = 3;
const YEARS = Array.from({ length: 11 }, (_, i) => 2015 + i); // 2015-2025

/** ===== Component ===== */
export default function Historic() {
  const [players, setPlayers] = useState<HistoricPlayer[]>([]);
  const [error, setError] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);

  // Filters & sorting & pagination
  const [selectedYear, setSelectedYear] = useState<number>(2024);
  const [selectedPosition, setSelectedPosition] = useState<string>("All");
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<keyof HistoricPlayer>("fantasy_points");
  const [sortAsc, setSortAsc] = useState<boolean>(false);
  const [page, setPage] = useState<number>(1);

  // Load data when year or position changes
  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      setError("");

      try {
        const response = await fetch(`/api/historic?year=${selectedYear}`);

        if (!response.ok) {
          throw new Error(`Failed to fetch data: ${response.status}`);
        }

        const data = await response.json();
        setPlayers(data);
      } catch (err) {
        console.error("Error loading historic data:", err);
        setError(`Failed to load data for ${selectedYear}`);
        setPlayers([]);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [selectedYear]);

  // Get unique positions for filter dropdown
  const availablePositions = useMemo(() => {
    const positions = new Set(players.map(p => p.fantasy_position));
    return Array.from(positions).sort();
  }, [players]);

  /** Calculate: search -> position filter -> sort -> highlight top N -> paginate */
  const filtered = useMemo(() => {
    let filteredPlayers = players;

    // Filter by position
    if (selectedPosition !== "All") {
      filteredPlayers = filteredPlayers.filter(p => p.fantasy_position === selectedPosition);
    }

    // Filter by search
    if (search) {
      const s = search.toLowerCase();
      filteredPlayers = filteredPlayers.filter(
        (p) =>
          p.first_name.toLowerCase().includes(s) ||
          p.last_name.toLowerCase().includes(s) ||
          p.position.toLowerCase().includes(s) ||
          p.fantasy_position.toLowerCase().includes(s)
      );
    }

    return filteredPlayers;
  }, [players, selectedPosition, search]);

  const sorted = useMemo(() => {
    const arr = [...filtered];
    arr.sort((a, b) => {
      const va = a[sortKey];
      const vb = b[sortKey];

      // Handle numeric sorting
      if (typeof va === 'number' && typeof vb === 'number') {
        return sortAsc ? va - vb : vb - va;
      }

      // Handle string sorting
      if (typeof va === 'string' && typeof vb === 'string') {
        return sortAsc ? va.localeCompare(vb) : vb.localeCompare(va);
      }

      return 0;
    });
    return arr;
  }, [filtered, sortKey, sortAsc]);

  // Top N by fantasy points and tier
  const topByFantasyPoints = useMemo(
    () => new Set(sorted.slice(0, HIGHLIGHT_TOP_N).map((p) => p.player_id)),
    [sorted]
  );

  const topByTier = useMemo(() => {
    const byTier = [...sorted].sort((a, b) => a.Tier - b.Tier);
    return new Set(byTier.slice(0, HIGHLIGHT_TOP_N).map((p) => p.player_id));
  }, [sorted]);

  const totalPages = Math.ceil(sorted.length / PAGE_SIZE);
  const paged = useMemo(
    () => sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [sorted, page]
  );

  // Calculate max values for mini bar charts
  const maxFantasyPoints = useMemo(
    () => Math.max(1, ...sorted.map((p) => p.fantasy_points)),
    [sorted]
  );
  const maxGamesPlayed = useMemo(
    () => Math.max(1, ...sorted.map((p) => p.games_played)),
    [sorted]
  );
  const maxMinutes = useMemo(
    () => Math.max(1, ...sorted.map((p) => p.minutes)),
    [sorted]
  );

  const fmt = (n: number) => (Number.isFinite(n) ? n.toFixed(1) : "-");

  const handleSort = (key: keyof HistoricPlayer) => {
    if (sortKey === key) {
      setSortAsc((v) => !v);
    } else {
      setSortKey(key);
      setSortAsc(false); // Default to descending for most stats
    }
    setPage(1);
  };

  const getTierColor = (tier: number) => {
    switch (tier) {
      case 1: return "bg-green-100 text-green-800";
      case 2: return "bg-blue-100 text-blue-800";
      case 3: return "bg-yellow-100 text-yellow-800";
      case 4: return "bg-orange-100 text-orange-800";
      case 5: return "bg-red-100 text-red-800";
      default: return "bg-gray-100 text-gray-800";
    }
  };

  return (
    <div className="min-h-screen w-full bg-slate-50">
      {/* Header */}
      <div className="sticky top-0 z-10 border-b bg-white/90 backdrop-blur">
        <div className="mx-auto max-w-7xl px-6 py-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h1 className="text-4xl font-extrabold tracking-tight text-slate-900">
                Historical Player Stats ({selectedYear})
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Player performance data and tier rankings from {selectedYear}
              </p>
            </div>

            {/* Filters */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              {/* Year Selection */}
              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-slate-700">Year:</label>
                <select
                  value={selectedYear}
                  onChange={(e) => {
                    setSelectedYear(Number(e.target.value));
                    setPage(1);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-700 shadow-sm outline-none ring-0 focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
                >
                  {YEARS.map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
              </div>

              {/* Position Filter */}
              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-slate-700">Position:</label>
                <select
                  value={selectedPosition}
                  onChange={(e) => {
                    setSelectedPosition(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-700 shadow-sm outline-none ring-0 focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
                >
                  <option value="All">All Positions</option>
                  {availablePositions.map((pos) => (
                    <option key={pos} value={pos}>
                      {pos}
                    </option>
                  ))}
                </select>
              </div>

              {/* Search */}
              <input
                type="text"
                placeholder="Search by name or position..."
                className="w-72 rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-700 shadow-sm outline-none ring-0 focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>
        </div>
      </div>
      
      <div className="flex justify-center items-center">
        {loading && <p className="mt-2 text-sm text-blue-600">Loading data...</p>}
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      </div>

      {(!loading && !error) && (
      <div>
        {/* Legend */}
        <div className="text-xs text-slate-500 mx-auto max-w-7xl px-6 py-2 flex gap-2 justify-between">
            <span>Click table headers to sort</span>
            <div className="flex gap-2">
              <span>🔵 Blue badge = Top {HIGHLIGHT_TOP_N} Fantasy Points</span>
              <span>🟢 Green badge = Top {HIGHLIGHT_TOP_N} Overall Tier</span>
            </div>
        </div>

        {/* Table */}
        <div className="mx-auto max-w-7xl px-6">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="min-w-full">
                <thead className="bg-slate-900 text-left text-sm font-semibold text-white">
                  <tr>
                    {[
                      ["Player", "first_name"],
                      ["Position", "position"],
                      ["Fantasy Pos", "fantasy_position"],
                      ["Fantasy Pts", "fantasy_points"],
                      ["Games", "games_played"],
                      ["Minutes", "minutes"],
                      ["Tier", "Tier"],
                      ["Pos Tier", "Positional_Tier"],
                    ].map(([label, key]) => (
                      <th
                        key={key}
                        className="cursor-pointer px-4 py-3 hover:bg-slate-800"
                        onClick={() => handleSort(key as keyof HistoricPlayer)}
                      >
                        <div className="flex items-center gap-1">
                          <span>{label}</span>
                          {sortKey === key && (
                            <span className="text-xs opacity-80">
                              {sortAsc ? "▲" : "▼"}
                            </span>
                          )}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100 text-sm">
                  {paged.map((player) => {
                    const isFantasyTop = topByFantasyPoints.has(player.player_id);
                    const isTierTop = topByTier.has(player.player_id);

                    return (
                      <tr
                        key={player.player_id}
                        className={`transition-colors hover:bg-slate-50 ${
                          isFantasyTop
                            ? "bg-gradient-to-r from-blue-50/70"
                            : isTierTop
                            ? "bg-gradient-to-r from-emerald-50/70"
                            : ""
                        }`}
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-slate-900">
                              {player.first_name} {player.last_name}
                            </span>
                            {isFantasyTop && (
                              <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                                TOP {HIGHLIGHT_TOP_N} • Fantasy
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                            {player.position}
                          </span>
                        </td>

                        <td className="px-4 py-3">
                          <span className="rounded-md bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">
                            {player.fantasy_position}
                          </span>
                        </td>

                        {/* Fantasy Points + Mini Bar Chart */}
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="h-2 w-28 rounded bg-slate-100">
                              <div
                                className="h-2 rounded bg-blue-500"
                                style={{
                                  width: `${Math.min(
                                    100,
                                    (player.fantasy_points / maxFantasyPoints) * 100
                                  )}%`,
                                }}
                              />
                            </div>
                            <span className="tabular-nums text-slate-800">
                              {fmt(player.fantasy_points)}
                            </span>
                          </div>
                        </td>

                        {/* Games Played + Mini Bar Chart */}
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="h-2 w-28 rounded bg-slate-100">
                              <div
                                className="h-2 rounded bg-green-500"
                                style={{
                                  width: `${Math.min(
                                    100,
                                    (player.games_played / maxGamesPlayed) * 100
                                  )}%`,
                                }}
                              />
                            </div>
                            <span className="tabular-nums text-slate-800">
                              {player.games_played}
                            </span>
                          </div>
                        </td>

                        {/* Minutes + Mini Bar Chart */}
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="h-2 w-28 rounded bg-slate-100">
                              <div
                                className="h-2 rounded bg-purple-500"
                                style={{
                                  width: `${Math.min(
                                    100,
                                    (player.minutes / maxMinutes) * 100
                                  )}%`,
                                }}
                              />
                            </div>
                            <span className="tabular-nums text-slate-800">
                              {fmt(player.minutes)}
                            </span>
                          </div>
                        </td>

                        {/* Overall Tier */}
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${getTierColor(player.Tier)}`}>
                              Tier {player.Tier}
                            </span>
                            {isTierTop && (
                              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                TOP {HIGHLIGHT_TOP_N}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Positional Tier */}
                        <td className="px-4 py-3">
                          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${getTierColor(player.Positional_Tier)}`}>
                            Tier {player.Positional_Tier}
                          </span>
                        </td>
                      </tr>
                    );
                  })}

                  {paged.length === 0 && !loading && !error && (
                    <tr>
                      <td
                        className="px-4 py-10 text-center text-slate-500"
                        colSpan={8}
                      >
                        No data found for the selected filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-between gap-3 border-t px-4 py-3">
              <div className="text-xs text-slate-500">
                {sorted.length > 0 && (
                  <>
                    Showing{" "}
                    <span className="font-semibold text-slate-700">
                      {(page - 1) * PAGE_SIZE + 1}
                    </span>{" "}
                    -{" "}
                    <span className="font-semibold text-slate-700">
                      {Math.min(page * PAGE_SIZE, sorted.length)}
                    </span>{" "}
                    of{" "}
                    <span className="font-semibold text-slate-700">
                      {sorted.length}
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2 text-sm">
                <button
                  disabled={page === 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-md border px-3 py-1.5 text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Prev
                </button>
                <span className="text-slate-600">
                  Page{" "}
                  <span className="font-semibold text-slate-800">{page}</span> /{" "}
                  <span className="font-semibold text-slate-800">
                    {Math.max(1, totalPages)}
                  </span>
                </span>
                <button
                  disabled={page === totalPages || totalPages === 0}
                  onClick={() =>
                    setPage((p) => Math.min(totalPages || 1, p + 1))
                  }
                  className="rounded-md border px-3 py-1.5 text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          </div>

          {/* No legend needed here since it's above the table */}
        </div>
      </div>
      )}
    </div>
  );
}
