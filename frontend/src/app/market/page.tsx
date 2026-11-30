"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import { Compass, Flame, Layers, TrendingDown, TrendingUp } from "lucide-react";
import {
  api,
  formatUSD,
  type LandscapeData,
  type MarketOverview,
  type SkillTrendItem,
  type SkillTrendsResponse,
} from "@/lib/api";
import { useActiveProfile } from "@/context/ProfileContext";

const CLUSTER_COLORS = [
  "#6366f1", "#06b6d4", "#10b981", "#f59e0b", "#ec4899",
  "#8b5cf6", "#14b8a6", "#f97316", "#3b82f6", "#84cc16",
  "#ef4444", "#a855f7", "#22d3ee", "#eab308", "#fb7185",
];

const MOMENTUM_STYLES: Record<string, string> = {
  Emerging: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  Rising: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
  Stable: "bg-slate-700/60 text-slate-300 border-slate-600",
  Cooling: "bg-rose-500/15 text-rose-300 border-rose-500/30",
};

export default function MarketPage() {
  const { profile } = useActiveProfile();
  const [overview, setOverview] = useState<MarketOverview | null>(null);
  const [landscape, setLandscape] = useState<LandscapeData | null>(null);
  const [trends, setTrends] = useState<SkillTrendsResponse | null>(null);

  const [momentumFilter, setMomentumFilter] = useState("All");
  const [selectedSkill, setSelectedSkill] = useState<SkillTrendItem | null>(null);
  const [activeCluster, setActiveCluster] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.getMarketOverview(),
      api.getLandscape(),
      api.getSkillTrends({ limit: 80 }),
    ])
      .then(([ov, land, tr]) => {
        setOverview(ov);
        setLandscape(land);
        setTrends(tr);
        if (tr.skills.length > 0) setSelectedSkill(tr.skills[0]);
      })
      .finally(() => setLoading(false));
  }, []);

  const filteredTrends = useMemo(() => {
    if (!trends) return [];
    if (momentumFilter === "All") return trends.skills;
    return trends.skills.filter((s) => s.momentum === momentumFilter);
  }, [trends, momentumFilter]);

  // Group scatter points by cluster_id for multi-colored Recharts ScatterChart
  const clusterGroups = useMemo(() => {
    if (!landscape) return [];
    const map = new Map<number, typeof landscape.points>();
    for (const pt of landscape.points) {
      if (activeCluster !== null && pt.cluster_id !== activeCluster) continue;
      if (!map.has(pt.cluster_id)) map.set(pt.cluster_id, []);
      map.get(pt.cluster_id)!.push(pt);
    }
    return Array.from(map.entries()).map(([cid, pts]) => ({
      cluster_id: cid,
      label:
        landscape.clusters.find((c) => c.cluster_id === cid)?.dominant_role_family ||
        `Cluster ${cid}`,
      color: CLUSTER_COLORS[cid % CLUSTER_COLORS.length],
      points: pts,
    }));
  }, [landscape, activeCluster]);

  // Combine history + forecast series for selected skill
  const forecastSeries = useMemo(() => {
    if (!selectedSkill) return [];
    const hist = selectedSkill.history.map((h) => ({
      month: h.month,
      historical: h.share_pct,
      projected: null as number | null,
      ci_band: null as [number, number] | null,
    }));
    const lastHist = selectedSkill.history[selectedSkill.history.length - 1];
    const fc = selectedSkill.forecast.map((f) => ({
      month: f.month,
      historical: null as number | null,
      projected: f.share_pct,
      ci_band: [f.ci_low, f.ci_high] as [number, number],
    }));
    if (lastHist && fc.length > 0) {
      hist[hist.length - 1].projected = lastHist.share_pct;
    }
    return [...hist, ...fc];
  }, [selectedSkill]);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto py-16 text-center text-sm text-slate-400">
        Loading 4,542 tech job postings, UMAP clusters, and Holt-Winters forecasts...
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <span className="text-xs font-mono text-cyan-400">MODULE 02</span>
        <h1 className="text-2xl font-bold text-white tracking-tight">
          Job Market Intelligence
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Live & 24-month historical Tech/CS market analytics, 2D UMAP + HDBSCAN role discovery, and 6-month Holt-Winters skill demand forecasting.
        </p>
      </div>

      {/* Market KPI Strip */}
      {overview && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiBox
            label="Jobs Analyzed"
            value={overview.kpis.total_jobs_analyzed.toLocaleString()}
            sub={`${overview.kpis.live_api_jobs} live API + 24m historical`}
            icon={<Compass className="h-4 w-4 text-cyan-400" />}
          />
          <KpiBox
            label="Median Tech Salary"
            value={formatUSD(overview.kpis.median_tech_salary_usd)}
            sub={`75th percentile: ${formatUSD(overview.kpis.p75_tech_salary_usd)}`}
            icon={<TrendingUp className="h-4 w-4 text-emerald-400" />}
          />
          <KpiBox
            label="Discovered Role Clusters"
            value={`${overview.kpis.discovered_clusters} Archetypes`}
            sub={`UMAP + HDBSCAN · ${overview.kpis.remote_share_pct}% Remote`}
            icon={<Layers className="h-4 w-4 text-indigo-400" />}
          />
          <KpiBox
            label="Fastest Rising Skill"
            value={overview.kpis.fastest_growing_skill}
            sub={`+${overview.kpis.fastest_growing_yoy_pct}% YoY momentum`}
            icon={<Flame className="h-4 w-4 text-amber-400" />}
          />
        </div>
      )}

      {/* 2D UMAP Career Landscape Map */}
      {landscape && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-white">
                2D UMAP + HDBSCAN Career Landscape ({landscape.points.length} Sampled Roles)
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                384-dim FastEmbed job vectors projected into 2D semantic space and auto-labeled via c-TF-IDF.
                {profile
                  ? ` Your profile (${profile.name}) is plotted as the glowing gold marker.`
                  : " Load a profile in Module 01 to see 'You Are Here' on the map."}
              </p>
            </div>
            {activeCluster !== null && (
              <button
                onClick={() => setActiveCluster(null)}
                className="text-xs rounded-lg border border-slate-700 bg-slate-800 px-3 py-1 text-slate-200 hover:bg-slate-700 cursor-pointer"
              >
                Show All 15 Clusters
              </button>
            )}
          </div>

          <div className="h-[380px] w-full rounded-xl bg-slate-950/70 border border-slate-800/80 p-2">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 16, right: 16, bottom: 16, left: 8 }}>
                <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
                <XAxis type="number" dataKey="x" name="UMAP-1" tick={{ fill: "#64748b", fontSize: 10 }} />
                <YAxis type="number" dataKey="y" name="UMAP-2" tick={{ fill: "#64748b", fontSize: 10 }} />
                <ZAxis range={[22, 22]} />
                <Tooltip
                  cursor={{ strokeDasharray: "3 3" }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const p = payload[0].payload;
                    if (p.isUser) {
                      return (
                        <div className="rounded-lg border border-amber-400/60 bg-slate-950 p-2.5 text-xs shadow-xl">
                          <p className="font-bold text-amber-300">★ YOU ARE HERE ({p.title})</p>
                          <p className="text-slate-300 mt-0.5">{p.role_family}</p>
                        </div>
                      );
                    }
                    return (
                      <div className="rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-xs shadow-xl max-w-xs">
                        <p className="font-semibold text-white">{p.title}</p>
                        <p className="text-slate-400">{p.company} · {p.seniority}</p>
                        <p className="text-cyan-300 font-mono mt-1">{formatUSD(p.salary_mid)}</p>
                        <p className="text-[10px] text-indigo-300 mt-1">{p.cluster_label}</p>
                      </div>
                    );
                  }}
                />
                {clusterGroups.map((g) => (
                  <Scatter
                    key={g.cluster_id}
                    name={g.label}
                    data={g.points}
                    fill={g.color}
                    fillOpacity={0.68}
                  />
                ))}
                {profile && (
                  <Scatter
                    name="You Are Here"
                    data={[
                      {
                        x: profile.umap_x,
                        y: profile.umap_y,
                        title: profile.name,
                        role_family: `${profile.current_title} (${formatUSD(profile.predicted_salary_mid)})`,
                        isUser: true,
                      },
                    ]}
                    fill="#fbbf24"
                    shape="star"
                  />
                )}
              </ScatterChart>
            </ResponsiveContainer>
          </div>

          {/* Clickable Cluster Legend Chips */}
          <div className="flex flex-wrap gap-1.5">
            {landscape.clusters.map((c) => (
              <button
                key={c.cluster_id}
                onClick={() =>
                  setActiveCluster(activeCluster === c.cluster_id ? null : c.cluster_id)
                }
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] border transition-all cursor-pointer ${
                  activeCluster === c.cluster_id
                    ? "border-white bg-slate-800 text-white"
                    : "border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-600"
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: CLUSTER_COLORS[c.cluster_id % CLUSTER_COLORS.length] }}
                />
                <span>{c.dominant_role_family}</span>
                <span className="font-mono text-slate-500">({c.job_count})</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Holt-Winters Skill Demand Forecaster */}
      {trends && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
          <div className="lg:col-span-2 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 flex flex-col max-h-[430px]">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-white">
                Skill Demand Momentum ({trends.skills.length})
              </h2>
            </div>
            <div className="flex flex-wrap gap-1.5 mb-3">
              {["All", "Emerging", "Rising", "Stable", "Cooling"].map((m) => (
                <button
                  key={m}
                  onClick={() => setMomentumFilter(m)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium border cursor-pointer transition-colors ${
                    momentumFilter === m
                      ? "bg-indigo-500/20 border-indigo-500/50 text-indigo-200"
                      : "bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="overflow-y-auto space-y-1.5 pr-1 flex-1">
              {filteredTrends.map((sk) => (
                <button
                  key={sk.skill}
                  onClick={() => setSelectedSkill(sk)}
                  className={`w-full rounded-lg border px-3 py-2 flex items-center justify-between text-left transition-colors cursor-pointer ${
                    selectedSkill?.skill === sk.skill
                      ? "border-cyan-500/60 bg-cyan-500/10"
                      : "border-slate-800/80 bg-slate-950/50 hover:border-slate-700"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-white truncate">{sk.skill}</p>
                    <p className="text-[10px] text-slate-500">
                      Share: {sk.current_share_pct}% → {sk.projected_6m_share_pct}% (6m)
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-xs font-mono font-semibold flex items-center gap-0.5 ${
                        sk.yoy_growth_pct >= 0 ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {sk.yoy_growth_pct >= 0 ? (
                        <TrendingUp className="h-3 w-3" />
                      ) : (
                        <TrendingDown className="h-3 w-3" />
                      )}
                      {sk.yoy_growth_pct >= 0 ? "+" : ""}
                      {sk.yoy_growth_pct}%
                    </span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded border ${
                        MOMENTUM_STYLES[sk.momentum] || ""
                      }`}
                    >
                      {sk.momentum}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 flex flex-col justify-between">
            {selectedSkill && (
              <>
                <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-white">
                        {selectedSkill.skill}
                      </h3>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded border ${
                          MOMENTUM_STYLES[selectedSkill.momentum] || ""
                        }`}
                      >
                        {selectedSkill.momentum}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      24-month observed posting share (%) + 6-month Holt Damped Exponential Smoothing forecast with 95% confidence band.
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-400">Projected 6m Share</p>
                    <p className="text-lg font-mono font-bold text-cyan-300">
                      {selectedSkill.projected_6m_share_pct}%
                    </p>
                  </div>
                </div>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={forecastSeries} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="month" tick={{ fill: "#94a3b8", fontSize: 10 }} minTickGap={24} />
                      <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} tickFormatter={(v) => `${v}%`} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#0f172a",
                          borderColor: "#334155",
                          borderRadius: "8px",
                          fontSize: "12px",
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="ci_band"
                        fill="#06b6d4"
                        fillOpacity={0.18}
                        stroke="none"
                        name="95% CI"
                      />
                      <Line
                        type="monotone"
                        dataKey="historical"
                        stroke="#818cf8"
                        strokeWidth={2.2}
                        dot={false}
                        name="Historical Share %"
                      />
                      <Line
                        type="monotone"
                        dataKey="projected"
                        stroke="#22d3ee"
                        strokeWidth={2.5}
                        strokeDasharray="6 4"
                        dot={{ r: 3 }}
                        name="Holt 6m Forecast %"
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
                <p className="text-[11px] text-slate-500 mt-2">
                  Backtest validation: Holt Damped MAE = {String(trends.evaluation.holt_damped_mae_pp)}pp vs Naive {String(trends.evaluation.naive_baseline_mae_pp)}pp ({String(trends.evaluation.mae_improvement_vs_naive_pct)}% error reduction).
                </p>
              </>
            )}
          </div>
        </div>
      )}

      {/* Role Family Salary Benchmarks + Top Paying Skills */}
      {overview && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
            <h3 className="text-sm font-semibold text-white mb-4">
              Median Salary by Tech Role Family (USD)
            </h3>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={overview.role_benchmarks.slice(0, 10)}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fill: "#94a3b8", fontSize: 10 }}
                    tickFormatter={(v) => `$${Math.round(v / 1000)}k`}
                  />
                  <YAxis
                    type="category"
                    dataKey="role_family"
                    width={150}
                    tick={{ fill: "#e2e8f0", fontSize: 11 }}
                  />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", borderRadius: "8px", fontSize: "12px" }}
                    formatter={(v) => [formatUSD(Number(v)), "Median Salary"]}
                  />
                  <Bar dataKey="median_salary_usd" fill="#6366f1" radius={[0, 5, 5, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
            <h3 className="text-sm font-semibold text-white mb-3">
              Highest-Paying Canonical Skills (Min 40 Postings)
            </h3>
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {overview.top_paying_skills.slice(0, 12).map((sk, idx) => (
                <div
                  key={sk.skill}
                  className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-slate-950/60 px-3 py-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-[11px] font-mono text-slate-500 w-5">
                      #{idx + 1}
                    </span>
                    <span className="text-xs font-medium text-white truncate">
                      {sk.skill}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-[11px] text-slate-500">
                      {sk.job_count} jobs
                    </span>
                    <span className="text-xs font-mono font-semibold text-emerald-300">
                      {formatUSD(sk.median_salary_usd)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function KpiBox({
  label,
  value,
  sub,
  icon,
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>{label}</span>
        {icon}
      </div>
      <p className="text-lg font-bold text-white mt-1.5 truncate">{value}</p>
      <p className="text-[11px] text-slate-500 mt-0.5 truncate">{sub}</p>
    </div>
  );
}
