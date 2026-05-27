"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

/** ===== Types ===== */
type Player = {
  name: string;
  team?: string;
  position?: string;
  [k: string]: any; // 允许未知字段（兼容多数据源）
};

type Strategy = {
  positionWeights: Record<string, number>;   // -20 ~ +20（百分比）
  preferredTeams: string[];                  // 偏好球队
  avoidedTeams: string[];                    // 不要的球队
  watchlist: string[];                       // 关注榜
  doNotDraft: string[];                      // 禁选
  rosterNeeds: Record<string, number>;       // 各位置仍需人数
  riskTolerance: number;                     // 0 保守 ~ 100 激进
  tiebreakers: {
    preferConsistent: boolean;               // 更稳（低方差）
    preferUpside: boolean;                   // 追上限
    preferPreferredTeams: boolean;           // 平分时偏向“偏好球队”
  };
  updatedAt: string;
};

const STORAGE_KEY = "draftStrategy";

/** ===== 工具函数（防止 undefined 报错） ===== */
const toList = (txt?: string) =>
  (txt ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

const fromList = (arr?: string[]) => (Array.isArray(arr) ? arr.join(", ") : "");

const toggleArrItem = (arr: string[] | undefined, item: string) => {
  const set = new Set(arr ?? []);
  set.has(item) ? set.delete(item) : set.add(item);
  return Array.from(set);
};

/** ===== 位置/球队提取（更健壮） ===== */
const DEFAULT_POSITIONS = ["HOK", "MID", "EDG", "HLF", "CTR", "WFB"];

// 从球员对象中尽量提取“位置”字符串数组
function extractPositionsFromPlayer(p: any): string[] {
  if (!p || typeof p !== "object") return [];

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
    if (typeof c === "string" && c.trim()) {
      // 兼容 "HOK, MID" / "HOK/MID" / "HOK & MID"
      return c
        .split(/[\/,&|;]+|\s*&\s*|\s*,\s*/g)
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return [];
}

// 从球员对象中尽量提取“球队”
function extractTeamFromPlayer(p: any): string | null {
  const team = p?.team ?? p?.club ?? p?.nrl_team ?? p?.NRLTeam ?? null;
  return team && String(team).trim() ? String(team).trim() : null;
}

/** ===== 规范化/补全策略对象（兼容旧 localStorage） ===== */
function normalizeStrategy(raw: any, positions: string[] = []): Strategy {
  const defaultPosWeights = Object.fromEntries(positions.map((p) => [p, 0]));
  const defaultRosterNeeds = Object.fromEntries(positions.map((p) => [p, 0]));
  return {
    positionWeights:
      typeof raw?.positionWeights === "object" && raw?.positionWeights !== null
        ? raw.positionWeights
        : defaultPosWeights,
    preferredTeams: Array.isArray(raw?.preferredTeams) ? raw.preferredTeams : [],
    avoidedTeams: Array.isArray(raw?.avoidedTeams) ? raw.avoidedTeams : [],
    watchlist: Array.isArray(raw?.watchlist) ? raw.watchlist : [],
    doNotDraft: Array.isArray(raw?.doNotDraft) ? raw.doNotDraft : [],
    rosterNeeds:
      typeof raw?.rosterNeeds === "object" && raw?.rosterNeeds !== null
        ? raw.rosterNeeds
        : defaultRosterNeeds,
    riskTolerance:
      typeof raw?.riskTolerance === "number" ? raw.riskTolerance : 40,
    tiebreakers: {
      preferConsistent:
        typeof raw?.tiebreakers?.preferConsistent === "boolean"
          ? raw.tiebreakers.preferConsistent
          : true,
      preferUpside:
        typeof raw?.tiebreakers?.preferUpside === "boolean"
          ? raw.tiebreakers.preferUpside
          : false,
      preferPreferredTeams:
        typeof raw?.tiebreakers?.preferPreferredTeams === "boolean"
          ? raw.tiebreakers.preferPreferredTeams
          : true,
    },
    updatedAt:
      typeof raw?.updatedAt === "string"
        ? raw.updatedAt
        : new Date().toISOString(),
  };
}

/** ===== Chip 组件（缺失会报错） ===== */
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
      className={[
        "px-3 py-1 rounded-full text-sm border transition",
        active
          ? "bg-blue-600 text-white border-blue-600"
          : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50",
      ].join(" ")}
    >
      {label}
    </button>
  );
}

/** ===== 页面 ===== */
export default function DraftStrategyPage() {
  const [players, setPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  // 初始化：从 localStorage 读取并规范化
  const [strategy, setStrategy] = useState<Strategy>(() => {
    try {
      const raw = typeof window !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
      if (raw) return normalizeStrategy(JSON.parse(raw));
    } catch {}
    return normalizeStrategy({});
  });

  /** 拉数据，推导 positions / teams / player names */
  useEffect(() => {
    let ignore = false;
    (async () => {
      try {
        setLoading(true);
        const res = await fetch("/api/players");
        const data = (await res.json()) as Player[];
        if (!ignore) setPlayers(Array.isArray(data) ? data : []);
      } catch {
        if (!ignore) setPlayers([]);
      } finally {
        if (!ignore) setLoading(false);
      }
    })();
    return () => {
      ignore = true;
    };
  }, []);

  const positions = useMemo(() => {
    const set = new Set<string>();
    for (const p of players) {
      const posArr = extractPositionsFromPlayer(p);
      posArr.forEach((pos) => set.add(pos));
    }
    // 完全解析不到则兜底
    return set.size ? Array.from(set).sort() : DEFAULT_POSITIONS;
  }, [players]);

  const teams = useMemo(() => {
    const set = new Set<string>();
    for (const p of players) {
      const t = extractTeamFromPlayer(p);
      if (t) set.add(t);
    }
    return Array.from(set).sort();
  }, [players]);

  const playerNames = useMemo(() => {
    const s = new Set<string>();
    for (const p of players) if (p.name?.trim()) s.add(p.name.trim());
    return Array.from(s).sort();
  }, [players]);

  // positions 出来后再二次规范化（补齐新键）
  useEffect(() => {
    if (!positions.length) return;
    setStrategy((prev) => normalizeStrategy(prev, positions));
  }, [positions]);

  /** 事件 */
  const handleSave = () => {
    setSaving(true);
    try {
      const payload: Strategy = { ...strategy, updatedAt: new Date().toISOString() };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      setMsg("Saved! Draft Assistant will use this strategy.");
      setTimeout(() => setMsg(null), 3000);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setStrategy(
      normalizeStrategy(
        {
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
        },
        positions
      )
    );
  };

  /** UI */
  return (
    <div className="min-h-screen bg-gray-50">
      {/* 顶栏 */}
      <header className="bg-blue-800 text-white">
        <div className="mx-auto max-w-6xl px-6 py-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-wide">NRL Fantasy AI Assistant</h1>
            <p className="text-sm opacity-90">Draft Strategy / Preferences</p>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/dashboard" className="underline text-white/90 hover:text-white">
              Dashboard
            </Link>
            <Link href="/draft-assistant">
              <button className="rounded-lg bg-white text-blue-800 px-4 py-2 font-medium hover:bg-blue-50">
                Go to Draft Assistant
              </button>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-10">
        <h2 className="text-3xl font-extrabold text-gray-900 mb-6">Draft Strategy</h2>
        {msg && (
          <div className="mb-6 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-green-700">
            {msg}
          </div>
        )}

        {/* 两列布局：左配置右保存 */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-8">
          {/* 左列 */}
          <div className="space-y-8">
            {/* Watchlist / Do-Not-Draft */}
            <section className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">
                Watchlist & Do-Not-Draft
              </h3>
              <p className="text-sm text-gray-600 mb-6">
                Type names (comma-separated) or paste from a list. Draft Assistant will
                prioritize watchlist and skip do-not-draft automatically.
              </p>
              <div className="grid gap-6 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Watchlist (comma-separated)
                  </label>
                  <textarea
                    className="w-full rounded-lg border border-gray-300 p-3 focus:outline-none focus:ring-2 focus:ring-blue-200"
                    rows={4}
                    placeholder="e.g. Nathan Cleary, Kalyn Ponga"
                    value={fromList(strategy.watchlist)} 
                    onChange={(e) =>
                      setStrategy((s) => ({ ...s, watchlist: toList(e.target.value) }))
                    }
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Do-Not-Draft (comma-separated)
                  </label>
                  <textarea
                    className="w-full rounded-lg border border-gray-300 p-3 focus:outline-none focus:ring-2 focus:ring-blue-200"
                    rows={4}
                    placeholder="e.g. Injured Player A"
                    value={fromList(strategy.doNotDraft)} 
                    onChange={(e) =>
                      setStrategy((s) => ({ ...s, doNotDraft: toList(e.target.value) }))
                    }
                  />
                </div>
              </div>
              {/* datalist 可选：浏览器原生联想 */}
              <datalist id="playerNames">
                {playerNames.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            </section>

            {/* Position Priority */}
            <section className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Position Priority</h3>
              <p className="text-sm text-gray-600 mb-6">
                Adjust how much to boost or penalize each position. (−20% ~ +20%)
              </p>
              {positions.length === 0 ? (
                <div className="text-gray-500 text-sm">No positions detected.</div>
              ) : (
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {positions.map((pos) => {
                    const val = strategy.positionWeights[pos] ?? 0;
                    return (
                      <div key={pos} className="rounded-lg border border-gray-100 p-4">
                        <div className="flex items-center justify-between mb-2">
                          <span className="font-medium">{pos}</span>
                          <span className="text-sm text-gray-600">
                            {val > 0 ? `+${val}%` : `${val}%`}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-20}
                          max={20}
                          step={1}
                          value={val}
                          onChange={(e) =>
                            setStrategy((s) => ({
                              ...s,
                              positionWeights: {
                                ...s.positionWeights,
                                [pos]: Number(e.target.value),
                              },
                            }))
                          }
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
            </section>

            {/* Team Preferences */}
            <section className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Team Preferences</h3>
              {teams.length === 0 ? (
                <div className="text-gray-500 text-sm">No teams detected.</div>
              ) : (
                <>
                  <p className="text-sm text-gray-600 mb-3">Preferred Teams</p>
                  <div className="flex flex-wrap gap-2 mb-6">
                    {teams.map((t) => (
                      <Chip
                        key={`pt-${t}`}
                        label={t}
                        active={strategy.preferredTeams.includes(t)}
                        onToggle={() =>
                          setStrategy((s) => ({
                            ...s,
                            preferredTeams: toggleArrItem(s.preferredTeams, t),
                          }))
                        }
                      />
                    ))}
                  </div>

                  <p className="text-sm text-gray-600 mb-3">Avoided Teams</p>
                  <div className="flex flex-wrap gap-2">
                    {teams.map((t) => (
                      <Chip
                        key={`at-${t}`}
                        label={t}
                        active={strategy.avoidedTeams.includes(t)}
                        onToggle={() =>
                          setStrategy((s) => ({
                            ...s,
                            avoidedTeams: toggleArrItem(s.avoidedTeams, t),
                          }))
                        }
                      />
                    ))}
                  </div>
                </>
              )}
            </section>

            {/* Roster Needs */}
            <section className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Roster Needs</h3>
              <p className="text-sm text-gray-600 mb-6">
                Tell the assistant how many more players you still need for each position.
              </p>
              {positions.length === 0 ? (
                <div className="text-gray-500 text-sm">No positions detected.</div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {positions.map((pos) => (
                    <label
                      key={`need-${pos}`}
                      className="flex items-center justify-between rounded-lg border border-gray-100 p-3"
                    >
                      <span className="text-sm">{pos}</span>
                      <input
                        type="number"
                        min={0}
                        className="w-20 rounded-md border border-gray-300 px-2 py-1 text-right"
                        value={strategy.rosterNeeds[pos] ?? 0}
                        onChange={(e) =>
                          setStrategy((s) => ({
                            ...s,
                            rosterNeeds: {
                              ...s.rosterNeeds,
                              [pos]: Math.max(0, Number(e.target.value)),
                            },
                          }))
                        }
                      />
                    </label>
                  ))}
                </div>
              )}
            </section>

            {/* Tie-breakers & Risk */}
            <section className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">
                Tie-breakers & Risk
              </h3>
              <div className="grid gap-6 lg:grid-cols-2">
                <div className="space-y-3">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={strategy.tiebreakers.preferConsistent}
                      onChange={(e) =>
                        setStrategy((s) => ({
                          ...s,
                          tiebreakers: {
                            ...s.tiebreakers,
                            preferConsistent: e.target.checked,
                          },
                        }))
                      }
                    />
                    Prefer consistent performers (lower variance)
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={strategy.tiebreakers.preferUpside}
                      onChange={(e) =>
                        setStrategy((s) => ({
                          ...s,
                          tiebreakers: {
                            ...s.tiebreakers,
                            preferUpside: e.target.checked,
                          },
                        }))
                      }
                    />
                    Prefer upside potential
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={strategy.tiebreakers.preferPreferredTeams}
                      onChange={(e) =>
                        setStrategy((s) => ({
                          ...s,
                          tiebreakers: {
                            ...s.tiebreakers,
                            preferPreferredTeams: e.target.checked,
                          },
                        }))
                      }
                    />
                    Tiebreak towards Preferred Teams
                  </label>
                </div>

                <div>
                  <p className="text-sm text-gray-600 mb-2">
                    Risk Tolerance: <b>{strategy.riskTolerance}</b>{" "}
                    (0 = Conservative, 100 = Aggressive)
                  </p>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={strategy.riskTolerance}
                    onChange={(e) =>
                      setStrategy((s) => ({
                        ...s,
                        riskTolerance: Number(e.target.value),
                      }))
                    }
                    className="w-full"
                  />
                </div>
              </div>
            </section>
          </div>

          {/* 右列：保存卡片 */}
          <aside className="h-fit rounded-xl border border-gray-200 bg-white p-6 shadow-sm sticky top-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Save Strategy</h3>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleReset}
                  className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm hover:bg-gray-50"
                >
                  Reset
                </button>
                <button
                  onClick={handleSave}
                  disabled={saving}
                  className="rounded-lg bg-blue-600 px-3 py-1.5 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-60"
                >
                  {saving ? "Saving…" : "Save"}
                </button>
              </div>
            </div>
            <p className="text-xs text-gray-500 mb-3">
              Stored under <code>{STORAGE_KEY}</code>. Draft Assistant can read this and bias
              projections / pick order.
            </p>
            <pre className="overflow-auto rounded-lg bg-gray-900 p-3 text-[11px] leading-4 text-gray-100 max-h-[320px]">
{JSON.stringify(strategy, null, 2)}
            </pre>
          </aside>
        </div>
      </main>

      <footer className="mt-12 border-t bg-white">
        <div className="mx-auto max-w-6xl px-6 py-6 text-center text-sm text-gray-500">
          © {new Date().toISOString().slice(0, 4)} NRL Fantasy AI
        </div>
      </footer>
    </div>
  );
}
