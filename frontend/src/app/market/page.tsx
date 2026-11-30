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
import {
  api,
  formatUSD,
  type LandscapeData,
  type MarketOverview,
  type SkillTrendItem,
  type SkillTrendsResponse,
} from "@/lib/api";
import { useActiveProfile } from "@/context/ProfileContext";
import { Badge, BTN_SECONDARY, Card, MetricCard, PageHeader } from "@/components/ui";

// Restrained monochrome/blue/emerald palette for cluster dots (no loud neon)
const CLUSTER_COLORS = [
  "#2563eb", "#059669", "#1d4ed8", "#047857", "#3b82f6",
  "#10b981", "#60a5fa", "#34d399", "#475569", "#64748b",
  "#1e40af", "#065f46", "#94a3b8", "#334155", "#0f766e",
];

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
      <div className="max-w-6xl mx-auto py-16 text-center text-sm text-neutral-500">
        Loading job market analytics...
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <PageHeader
        moduleNum="02"
        title="Job Market Intelligence"
        subtitle="Live & 24-month historical Tech/CS market analytics, 2D UMAP + HDBSCAN role discovery, and 6-month Holt-Winters skill forecasts."
      />

      {overview && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            label="Jobs Analyzed"
            value={overview.kpis.total_jobs_analyzed.toLocaleString()}
            sub={`${overview.kpis.live_api_jobs} live API + 24m history`}
          />
          <MetricCard
            label="Median Tech Salary"
            value={formatUSD(overview.kpis.median_tech_salary_usd)}
            sub={`75th percentile: ${formatUSD(overview.kpis.p75_tech_salary_usd)}`}
            tone="secondary"
          />
          <MetricCard
            label="Role Archetypes"
            value={`${overview.kpis.discovered_clusters} Clusters`}
            sub={`UMAP + HDBSCAN · ${overview.kpis.remote_share_pct}% remote`}
            tone="primary"
          />
          <MetricCard
            label="Fastest Rising Skill"
            value={overview.kpis.fastest_growing_skill}
            sub={`+${overview.kpis.fastest_growing_yoy_pct}% YoY momentum`}
            tone="secondary"
          />
        </div>
      )}

      {/* 2D UMAP Landscape */}
      {landscape && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-neutral-900">
                2D UMAP + HDBSCAN Career Landscape ({landscape.points.length} Sampled Roles)
              </h2>
              <p className="text-xs text-neutral-500 mt-0.5">
                384-dim job embeddings projected into 2D space.
                {profile
                  ? ` Your profile (${profile.name}) is shown as the black star marker.`
                  : " Load a profile in Module 01 to plot your position."}
              </p>
            </div>
            {activeCluster !== null && (
              <button onClick={() => setActiveCluster(null)} className={BTN_SECONDARY}>
                Show All Clusters
              </button>
            )}
          </div>

          <div className="h-[360px] w-full rounded-lg bg-neutral-50 border border-neutral-200 p-2">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 16, right: 16, bottom: 16, left: 8 }}>
                <CartesianGrid stroke="#e5e7eb" strokeDasharray="3 3" />
                <XAxis type="number" dataKey="x" name="UMAP-1" tick={{ fill: "#6b7280", fontSize: 10 }} />
                <YAxis type="number" dataKey="y" name="UMAP-2" tick={{ fill: "#6b7280", fontSize: 10 }} />
                <ZAxis range={[22, 22]} />
                <Tooltip
                  cursor={{ strokeDasharray: "3 3" }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const p = payload[0].payload;
                    if (p.isUser) {
                      return (
                        <div className="rounded-lg border border-blue-600 bg-white p-2.5 text-xs shadow-md">
                          <p className="font-semibold text-blue-700">★ YOU ARE HERE ({p.title})</p>
                          <p className="text-neutral-600 mt-0.5">{p.role_family}</p>
                        </div>
                      );
                    }
                    return (
                      <div className="rounded-lg border border-neutral-200 bg-white p-2.5 text-xs shadow-md max-w-xs">
                        <p className="font-semibold text-neutral-900">{p.title}</p>
                        <p className="text-neutral-500">{p.company} · {p.seniority}</p>
                        <p className="text-emerald-700 font-mono font-semibold mt-1">{formatUSD(p.salary_mid)}</p>
                        <p className="text-[10px] text-neutral-500 mt-1">{p.cluster_label}</p>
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
                    fillOpacity={0.62}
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
                    fill="#111827"
                    shape="star"
                  />
                )}
              </ScatterChart>
            </ResponsiveContainer>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {landscape.clusters.map((c) => (
              <button
                key={c.cluster_id}
                onClick={() => setActiveCluster(activeCluster === c.cluster_id ? null : c.cluster_id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] border transition-colors cursor-pointer ${
                  activeCluster === c.cluster_id
                    ? "border-blue-600 bg-blue-50 text-blue-700 font-medium"
                    : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50"
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: CLUSTER_COLORS[c.cluster_id % CLUSTER_COLORS.length] }}
                />
                <span>{c.dominant_role_family}</span>
                <span className="font-mono text-neutral-400">({c.job_count})</span>
              </button>
            ))}
          </div>
        </Card>
      )}

      {/* Skill Demand Forecaster */}
      {trends && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
          <Card className="lg:col-span-2 flex flex-col max-h-[430px]">
            <h2 className="text-sm font-semibold text-neutral-900 mb-3">
              Skill Demand Momentum ({trends.skills.length})
            </h2>
            <div className="flex flex-wrap gap-1.5 mb-3">
              {["All", "Emerging", "Rising", "Stable", "Cooling"].map((m) => (
                <button
                  key={m}
                  onClick={() => setMomentumFilter(m)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium border cursor-pointer transition-colors ${
                    momentumFilter === m
                      ? "bg-blue-600 border-blue-600 text-white"
                      : "bg-white border-neutral-200 text-neutral-600 hover:bg-neutral-50"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="overflow-y-auto space-y-1.5 pr-1 flex-1">
              {filteredTrends.map((sk) => {
                const selected = selectedSkill?.skill === sk.skill;
                return (
                  <button
                    key={sk.skill}
                    onClick={() => setSelectedSkill(sk)}
                    className={`w-full rounded-lg border px-3 py-2 flex items-center justify-between text-left transition-colors cursor-pointer ${
                      selected
                        ? "border-blue-600 bg-blue-50/50"
                        : "border-neutral-200 bg-white hover:bg-neutral-50"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-neutral-900 truncate">{sk.skill}</p>
                      <p className="text-[10px] text-neutral-500">
                        {sk.current_share_pct}% → {sk.projected_6m_share_pct}% (6m)
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-xs font-mono font-semibold ${
                          sk.yoy_growth_pct >= 0 ? "text-emerald-700" : "text-neutral-500"
                        }`}
                      >
                        {sk.yoy_growth_pct >= 0 ? "+" : ""}
                        {sk.yoy_growth_pct}%
                      </span>
                      <Badge variant={sk.momentum === "Emerging" ? "secondary" : sk.momentum === "Rising" ? "primary" : "neutral"}>
                        {sk.momentum}
                      </Badge>
                    </div>
                  </button>
                );
              })}
            </div>
          </Card>

          <Card className="lg:col-span-3 flex flex-col justify-between">
            {selectedSkill && (
              <>
                <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-semibold text-neutral-900">
                        {selectedSkill.skill}
                      </h3>
                      <Badge variant={selectedSkill.momentum === "Emerging" ? "secondary" : "neutral"}>
                        {selectedSkill.momentum}
                      </Badge>
                    </div>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      24-month historical share (Blue) + 6-month Holt forecast with 95% CI (Emerald).
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-neutral-500">6m Projected Share</p>
                    <p className="text-lg font-mono font-semibold text-emerald-700">
                      {selectedSkill.projected_6m_share_pct}%
                    </p>
                  </div>
                </div>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={forecastSeries} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                      <XAxis dataKey="month" tick={{ fill: "#6b7280", fontSize: 10 }} minTickGap={24} />
                      <YAxis tick={{ fill: "#6b7280", fontSize: 11 }} tickFormatter={(v) => `${v}%`} />
                      <Tooltip
                        contentStyle={{ backgroundColor: "#ffffff", borderColor: "#d1d5db", borderRadius: "8px", fontSize: "12px", color: "#111827" }}
                      />
                      <Area type="monotone" dataKey="ci_band" fill="#059669" fillOpacity={0.12} stroke="none" name="95% CI" />
                      <Line type="monotone" dataKey="historical" stroke="#2563eb" strokeWidth={2} dot={false} name="Historical %" />
                      <Line type="monotone" dataKey="projected" stroke="#059669" strokeWidth={2.2} strokeDasharray="5 4" dot={{ r: 3 }} name="Forecast %" />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
                <p className="text-[11px] text-neutral-500 mt-2">
                  Backtest MAE: {String(trends.evaluation.holt_damped_mae_pp)}pp vs Naive {String(trends.evaluation.naive_baseline_mae_pp)}pp (+{String(trends.evaluation.mae_improvement_vs_naive_pct)}% improvement).
                </p>
              </>
            )}
          </Card>
        </div>
      )}

      {/* Salary Benchmarks & Top Paying Skills */}
      {overview && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card>
            <h3 className="text-sm font-semibold text-neutral-900 mb-4">
              Median Salary by Role Family (USD)
            </h3>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={overview.role_benchmarks.slice(0, 10)} layout="vertical" margin={{ top: 4, right: 20, left: 10, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" horizontal={false} />
                  <XAxis type="number" tick={{ fill: "#6b7280", fontSize: 10 }} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} />
                  <YAxis type="category" dataKey="role_family" width={150} tick={{ fill: "#374151", fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#ffffff", borderColor: "#d1d5db", borderRadius: "8px", fontSize: "12px", color: "#111827" }}
                    formatter={(v) => [formatUSD(Number(v)), "Median Salary"]}
                  />
                  <Bar dataKey="median_salary_usd" fill="#2563eb" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card>
            <h3 className="text-sm font-semibold text-neutral-900 mb-3">
              Highest-Paying Skills (Min 40 Postings)
            </h3>
            <div className="divide-y divide-neutral-100 max-h-72 overflow-y-auto pr-1">
              {overview.top_paying_skills.slice(0, 12).map((sk, idx) => (
                <div key={sk.skill} className="flex items-center justify-between py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-[11px] font-mono text-neutral-400 w-5">#{idx + 1}</span>
                    <span className="text-xs font-medium text-neutral-900 truncate">{sk.skill}</span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-[11px] text-neutral-500">{sk.job_count} jobs</span>
                    <span className="text-xs font-mono font-semibold text-emerald-700">
                      {formatUSD(sk.median_salary_usd)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
