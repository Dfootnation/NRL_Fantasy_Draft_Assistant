"use client";
import { useEffect, useMemo, useState } from "react";
import Papa from "papaparse";

/** ===== Types ===== */
type RawRow = {
  rank?: number | string;
  playerId?: string | number;
  firstName?: string;
  lastName?: string;
  team?: string;
  predictedFantasyPointsPerGame?: number | string;
  actualFantasyPointsPerGame?: number | string;
  gamesPlayed?: number | string;
};

type Player = {
  Rank: number;
  FirstName: string;
  LastName: string;
  Team: string;
  GamesPlayed: number;
  ProjPPG: number;
  ActualPPG: number;
  DiffPPG: number;
};

const PAGE_SIZE = 20;
const HIGHLIGHT_TOP_N = 3;

/** ===== Component ===== */
export default function Rankings() {
  const [players, setPlayers] = useState<Player[]>([]);
  const [error, setError] = useState<string>("");

  // 搜索 & 排序 & 分页
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<keyof Player>("Rank");
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);

  // 载入 CSV
  useEffect(() => {
    const url = "/backtest_projections_2024.csv";
    Papa.parse<RawRow>(url, {
      download: true,
      header: true,
      dynamicTyping: true,
      skipEmptyLines: "greedy",
      complete: ({ data }) => {
        const toNum = (v: unknown) =>
          v === "" || v == null || Number.isNaN(Number(v)) ? 0 : Number(v);

        const rows: Player[] = (data as RawRow[]).map((r) => {
          const proj = toNum(r.predictedFantasyPointsPerGame);
          const actual = toNum(r.actualFantasyPointsPerGame);
          return {
            Rank: toNum(r.rank),
            FirstName: r.firstName ?? "",
            LastName: r.lastName ?? "",
            Team: r.team ?? "",
            GamesPlayed: toNum(r.gamesPlayed),
            ProjPPG: proj,
            ActualPPG: actual,
            DiffPPG: Number((actual - proj).toFixed(2)),
          };
        });

        setPlayers(rows.filter((r) => r.Rank > 0));
      },
      error: (err) => {
        console.error("CSV parse error:", err);
        setError("Failed to load CSV file");
      },
    });
  }, []);

  /** 计算：搜索 -> 排序 -> 标注TopN -> 分页 */
  const filtered = useMemo(() => {
    if (!search) return players;
    const s = search.toLowerCase();
    return players.filter(
      (p) =>
        p.FirstName.toLowerCase().includes(s) ||
        p.LastName.toLowerCase().includes(s) ||
        p.Team.toLowerCase().includes(s)
    );
  }, [players, search]);

  const sorted = useMemo(() => {
    const arr = [...filtered];
    arr.sort((a, b) => {
      const va = a[sortKey];
      const vb = b[sortKey];
      if (va < vb) return sortAsc ? -1 : 1;
      if (va > vb) return sortAsc ? 1 : -1;
      return 0;
    });
    return arr;
  }, [filtered, sortKey, sortAsc]);

  // TopN 依据：ProjPPG & DiffPPG（各自前3给徽章）
  const topByProj = useMemo(
    () => new Set(sorted.slice(0, HIGHLIGHT_TOP_N).map((p) => p.Rank)),
    [sorted]
  );
  const topByDiff = useMemo(() => {
    const byDiff = [...sorted].sort((a, b) => b.DiffPPG - a.DiffPPG);
    return new Set(byDiff.slice(0, HIGHLIGHT_TOP_N).map((p) => p.Rank));
  }, [sorted]);

  const totalPages = Math.ceil(sorted.length / PAGE_SIZE);
  const paged = useMemo(
    () => sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [sorted, page]
  );

  // 用于迷你条形图的比例
  const maxProj = useMemo(
    () => Math.max(1, ...sorted.map((p) => p.ProjPPG)),
    [sorted]
  );
  const maxActual = useMemo(
    () => Math.max(1, ...sorted.map((p) => p.ActualPPG)),
    [sorted]
  );
  const maxAbsDiff = useMemo(
    () => Math.max(1, ...sorted.map((p) => Math.abs(p.DiffPPG))),
    [sorted]
  );

  const fmt = (n: number) => (Number.isFinite(n) ? n.toFixed(2) : "-");

  const handleSort = (key: keyof Player) => {
    if (sortKey === key) {
      setSortAsc((v) => !v);
    } else {
      setSortKey(key);
      setSortAsc(true);
    }
    setPage(1);
  };

  return (
    <div className="min-h-screen w-full bg-slate-50">
      {/* Header */}
      <div className="sticky top-0 z-10 border-b bg-white/90 backdrop-blur">
        <div className="mx-auto max-w-7xl px-6 py-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h1 className="text-4xl font-extrabold tracking-tight text-slate-900">
                Player Rankings (2024)
              </h1>
            </div>

            {/* 搜索框 */}
            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder="Search by name or team..."
                className="w-72 rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-700 shadow-sm outline-none ring-0 focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>
          {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
        </div>
      </div>
      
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
                    ["Rank", "Rank"],
                    ["First Name", "FirstName"],
                    ["Last Name", "LastName"],
                    ["Team", "Team"],
                    ["Games", "GamesPlayed"],
                    ["Proj PPG", "ProjPPG"],
                    ["Actual PPG", "ActualPPG"],
                    ["Diff PPG", "DiffPPG"],
                  ].map(([label, key]) => (
                    <th
                      key={key}
                      className="cursor-pointer px-4 py-3 hover:bg-slate-800"
                      onClick={() => handleSort(key as keyof Player)}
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
                {paged.map((p) => {
                  const isProjTop = topByProj.has(p.Rank);
                  const isDiffTop = topByDiff.has(p.Rank);
                  return (
                    <tr
                      key={p.Rank}
                      className={`transition-colors hover:bg-slate-50 ${
                        isProjTop
                          ? "bg-gradient-to-r from-blue-50/70"
                          : isDiffTop
                          ? "bg-gradient-to-r from-emerald-50/70"
                          : ""
                      }`}
                    >
                      <td className="px-4 py-3 font-semibold text-slate-700">
                        {p.Rank}
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-900">
                            {p.FirstName}
                          </span>
                          {isProjTop && (
                            <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                              TOP {HIGHLIGHT_TOP_N} • Proj
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="text-slate-800">{p.LastName}</span>
                          {isDiffTop && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                              TOP {HIGHLIGHT_TOP_N} • Diff
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                          {p.Team}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-slate-700">{p.GamesPlayed}</td>

                      {/* Proj PPG + 迷你条形图 */}
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="h-2 w-28 rounded bg-slate-100">
                            <div
                              className="h-2 rounded bg-blue-500"
                              style={{
                                width: `${Math.min(
                                  100,
                                  (p.ProjPPG / maxProj) * 100
                                )}%`,
                              }}
                            />
                          </div>
                          <span className="tabular-nums text-slate-800">
                            {fmt(p.ProjPPG)}
                          </span>
                        </div>
                      </td>

                      {/* Actual PPG + 迷你条形图 */}
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="h-2 w-28 rounded bg-slate-100">
                            <div
                              className="h-2 rounded bg-violet-500"
                              style={{
                                width: `${Math.min(
                                  100,
                                  (p.ActualPPG / maxActual) * 100
                                )}%`,
                              }}
                            />
                          </div>
                          <span className="tabular-nums text-slate-800">
                            {fmt(p.ActualPPG)}
                          </span>
                        </div>
                      </td>

                      {/* Diff PPG + 正负色彩 */}
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="h-2 w-28 rounded bg-slate-100">
                            <div
                              className={`h-2 rounded ${
                                p.DiffPPG >= 0 ? "bg-emerald-500" : "bg-rose-500"
                              }`}
                              style={{
                                width: `${Math.min(
                                  100,
                                  (Math.abs(p.DiffPPG) / maxAbsDiff) * 100
                                )}%`,
                              }}
                            />
                          </div>
                          <span
                            className={`tabular-nums font-semibold ${
                              p.DiffPPG >= 0
                                ? "text-emerald-700"
                                : "text-rose-700"
                            }`}
                          >
                            {fmt(p.DiffPPG)}
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {paged.length === 0 && !error && (
                  <tr>
                    <td
                      className="px-4 py-10 text-center text-slate-500"
                      colSpan={8}
                    >
                      No data found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* 分页 */}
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
      </div>
    </div>
  );
}
