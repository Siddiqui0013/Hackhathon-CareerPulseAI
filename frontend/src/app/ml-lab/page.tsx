"use client";

import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CheckCircle2, Database, FlaskConical, Network, Search, TrendingUp } from "lucide-react";
import { api, formatUSD } from "@/lib/api";

interface MlLabPayload {
  report: {
    generated_at?: string;
    version?: string;
    salary_prediction?: {
      training_rows: number;
      feature_count: number;
      base_salary_usd: number;
      models: Record<
        string,
        {
          mae_usd: number;
          rmse_usd: number;
          r2: number;
          mape_pct: number;
          cv5_r2_mean: number;
          cv5_mae_usd_mean: number;
        }
      >;
      global_shap_importance: {
        feature: string;
        mean_abs_shap_usd: number;
      }[];
    };
    retrieval_ranking?: {
      embedding_model: string;
      embedding_dim: number;
      num_queries: number;
      corpus_size: number;
      methods: Record<
        string,
        { precision_at_10: number; mrr: number; ndcg_at_10: number }
      >;
    };
    market_clustering?: {
      selected_algorithm: string;
      num_clusters: number;
      metrics: {
        selected_silhouette: number;
        selected_davies_bouldin: number;
        hdbscan: {
          clusters: number;
          noise_pct: number;
          silhouette: number;
          davies_bouldin: number;
        };
        kmeans_sweep: Record<string, { silhouette: number; davies_bouldin: number }>;
      };
    };
    skill_forecasting?: {
      months_analyzed: number;
      skills_tracked: number;
      momentum_distribution: Record<string, number>;
      evaluation: {
        backtest_window: string;
        holt_damped_mae_pp: number;
        naive_baseline_mae_pp: number;
        mae_improvement_vs_naive_pct: number;
      };
    };
    skill_graph?: {
      num_nodes: number;
      num_cooccurrence_edges: number;
      num_prerequisite_edges: number;
      num_communities: number;
      modularity_score: number;
      top_pagerank_skills: string[];
      top_bridge_skills: string[];
    };
  };
  supabase_evaluations: {
    model_name: string;
    task_type: string;
    version: string;
    trained_at: string;
  }[];
}

export default function MlLabPage() {
  const [data, setData] = useState<MlLabPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getMlLabReport()
      .then((res) => setData(res as unknown as MlLabPayload))
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return (
      <div className="max-w-6xl mx-auto py-16 text-center text-sm text-slate-400">
        Loading quantitative ML evaluation benchmarks from Supabase...
      </div>
    );
  }

  const { report, supabase_evaluations } = data;
  const sal = report.salary_prediction;
  const ret = report.retrieval_ranking;
  const clu = report.market_clustering;
  const fc = report.skill_forecasting;
  const grp = report.skill_graph;

  const shapChart = (sal?.global_shap_importance || []).slice(0, 12);

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-mono text-sky-400">MODULE 06 · ACADEMIC BENCHMARKS</span>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            ML Evaluation Lab
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Reproducible quantitative evaluation across all 5 trained ML & NLP pipelines, persisted in Supabase <code className="text-sky-300">ml_evaluations</code>.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-mono px-3 py-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 text-sky-300">
          <Database className="h-3.5 w-3.5" />
          {supabase_evaluations.length} Models Synced in Supabase
        </span>
      </div>

      {/* 1. Salary Regression Model Comparison + Global SHAP */}
      {sal && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <FlaskConical className="h-4 w-4 text-indigo-400" />
                Supervised Salary Regression Comparison
              </h2>
              <span className="text-[11px] font-mono text-slate-400">
                n={sal.training_rows} · {sal.feature_count} features
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 text-left">
                    <th className="py-2 pr-3">Model</th>
                    <th className="py-2 px-2">Holdout R²</th>
                    <th className="py-2 px-2">5-Fold CV R²</th>
                    <th className="py-2 px-2">MAE</th>
                    <th className="py-2 pl-2">MAPE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 font-mono">
                  {Object.entries(sal.models).map(([name, m]) => {
                    const isWinner = name.includes("LightGBM");
                    return (
                      <tr key={name} className={isWinner ? "bg-indigo-500/10 text-white" : "text-slate-300"}>
                        <td className="py-2.5 pr-3 font-sans font-medium">
                          {name.replaceAll("_", " ")}
                          {isWinner && (
                            <span className="ml-2 text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                              PRIMARY
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-2 text-emerald-300 font-semibold">{m.r2}</td>
                        <td className="py-2.5 px-2">{m.cv5_r2_mean}</td>
                        <td className="py-2.5 px-2">{formatUSD(m.mae_usd)}</td>
                        <td className="py-2.5 pl-2">{m.mape_pct}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-slate-500">
              Trained on log-transformed salaries with companion LightGBM Quantile Regressors (α=0.15, 0.85) for calibrated prediction intervals.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
            <h2 className="text-sm font-semibold text-white mb-3">
              Global SHAP Feature Importance (Mean |USD Impact|)
            </h2>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={shapChart} layout="vertical" margin={{ top: 4, right: 20, left: 10, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
                  <XAxis type="number" tick={{ fill: "#94a3b8", fontSize: 10 }} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} />
                  <YAxis type="category" dataKey="feature" width={145} tick={{ fill: "#e2e8f0", fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", borderRadius: "8px", fontSize: "12px" }}
                    formatter={(v) => [formatUSD(Number(v)), "Mean |SHAP|"]}
                  />
                  <Bar dataKey="mean_abs_shap_usd" fill="#38bdf8" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* 2. Retrieval Benchmark + Unsupervised Clustering Sweep */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {ret && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <Search className="h-4 w-4 text-emerald-400" />
                Information Retrieval Benchmark ({ret.num_queries} Queries)
              </h2>
              <span className="text-[10px] font-mono text-slate-400">
                {ret.embedding_model} ({ret.embedding_dim}D)
              </span>
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 text-left">
                  <th className="py-2">Method</th>
                  <th className="py-2">Precision@10</th>
                  <th className="py-2">MRR</th>
                  <th className="py-2">NDCG@10</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono text-slate-200">
                {Object.entries(ret.methods).map(([name, m]) => (
                  <tr key={name}>
                    <td className="py-2.5 font-sans font-medium">{name.replaceAll("_", " ")}</td>
                    <td className="py-2.5 text-emerald-300">{m.precision_at_10.toFixed(4)}</td>
                    <td className="py-2.5 text-cyan-300">{m.mrr.toFixed(4)}</td>
                    <td className="py-2.5 text-indigo-300">{m.ndcg_at_10.toFixed(4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {clu && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">
                Unsupervised Clustering: HDBSCAN vs K-Means
              </h2>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300">
                Winner: {clu.selected_algorithm}
              </span>
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 text-left">
                  <th className="py-2">Algorithm</th>
                  <th className="py-2">Silhouette ↑</th>
                  <th className="py-2">Davies-Bouldin ↓</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono text-slate-200">
                <tr className="bg-emerald-500/10 text-white">
                  <td className="py-2 font-sans font-semibold">
                    HDBSCAN ({clu.metrics.hdbscan.clusters} clusters, {clu.metrics.hdbscan.noise_pct}% noise)
                  </td>
                  <td className="py-2 text-emerald-300 font-bold">{clu.metrics.hdbscan.silhouette}</td>
                  <td className="py-2 text-emerald-300">{clu.metrics.hdbscan.davies_bouldin}</td>
                </tr>
                {Object.entries(clu.metrics.kmeans_sweep || {}).map(([k, m]) => (
                  <tr key={k}>
                    <td className="py-2 font-sans text-slate-300">K-Means ({k})</td>
                    <td className="py-2">{m.silhouette}</td>
                    <td className="py-2">{m.davies_bouldin}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 3. Time-Series Forecasting & NetworkX Skill Graph Metrics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {fc && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-cyan-400" />
              Time-Series Skill Forecasting Backtest
            </h2>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3">
                <p className="text-[10px] text-slate-400">Holt Damped MAE</p>
                <p className="text-lg font-mono font-bold text-cyan-300 mt-1">
                  {fc.evaluation.holt_damped_mae_pp}pp
                </p>
              </div>
              <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3">
                <p className="text-[10px] text-slate-400">Naive Baseline</p>
                <p className="text-lg font-mono font-bold text-slate-300 mt-1">
                  {fc.evaluation.naive_baseline_mae_pp}pp
                </p>
              </div>
              <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3">
                <p className="text-[10px] text-slate-400">Error Reduction</p>
                <p className="text-lg font-mono font-bold text-emerald-400 mt-1">
                  +{fc.evaluation.mae_improvement_vs_naive_pct}%
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-400">
              Backtest window: <span className="font-mono text-slate-200">{fc.evaluation.backtest_window}</span> across{" "}
              <span className="font-mono text-slate-200">{fc.skills_tracked}</span> canonical tech skills.
            </p>
          </div>
        )}

        {grp && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Network className="h-4 w-4 text-amber-400" />
              NetworkX PMI Co-Occurrence Graph Topology
            </h2>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3">
                <p className="text-[10px] text-slate-400">Nodes / Edges</p>
                <p className="text-base font-mono font-bold text-white mt-1">
                  {grp.num_nodes} / {grp.num_cooccurrence_edges}
                </p>
              </div>
              <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3">
                <p className="text-[10px] text-slate-400">Communities</p>
                <p className="text-base font-mono font-bold text-amber-300 mt-1">
                  {grp.num_communities}
                </p>
              </div>
              <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3">
                <p className="text-[10px] text-slate-400">Modularity</p>
                <p className="text-base font-mono font-bold text-emerald-400 mt-1">
                  {grp.modularity_score}
                </p>
              </div>
            </div>
            <div className="text-xs space-y-1">
              <p className="text-slate-400">
                <span className="text-slate-200 font-medium">Top PageRank Hubs:</span>{" "}
                {grp.top_pagerank_skills.slice(0, 6).join(", ")}
              </p>
              <p className="text-slate-400">
                <span className="text-slate-200 font-medium">Top Betweenness Bridges:</span>{" "}
                {grp.top_bridge_skills.slice(0, 6).join(", ")}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Supabase Registry Table */}
      {supabase_evaluations.length > 0 && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            Live Supabase Model Evaluation Registry (`ml_evaluations`)
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5">
            {supabase_evaluations.map((ev) => (
              <div
                key={ev.model_name}
                className="rounded-xl border border-slate-800 bg-slate-950/70 p-3"
              >
                <p className="text-xs font-mono font-semibold text-sky-300 truncate">
                  {ev.model_name}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">{ev.task_type}</p>
                <p className="text-[10px] font-mono text-slate-500 mt-1">
                  {ev.version} · {ev.trained_at?.slice(0, 10)}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
