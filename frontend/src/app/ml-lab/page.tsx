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
import { api, formatUSD } from "@/lib/api";
import { Badge, Card, PageHeader } from "@/components/ui";

interface MlLabPayload {
  report: {
    salary_prediction?: {
      training_rows: number;
      feature_count: number;
      models: Record<
        string,
        {
          mae_usd: number;
          r2: number;
          mape_pct: number;
          cv5_r2_mean: number;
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
      methods: Record<string, { precision_at_10: number; mrr: number; ndcg_at_10: number }>;
    };
    market_clustering?: {
      selected_algorithm: string;
      metrics: {
        hdbscan: { clusters: number; noise_pct: number; silhouette: number; davies_bouldin: number };
        kmeans_sweep: Record<string, { silhouette: number; davies_bouldin: number }>;
      };
    };
    skill_forecasting?: {
      skills_tracked: number;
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
      <div className="max-w-6xl mx-auto py-16 text-center text-sm text-neutral-500">
        Loading ML evaluation benchmarks...
      </div>
    );
  }

  const { report, supabase_evaluations } = data;
  const sal = report.salary_prediction;
  const ret = report.retrieval_ranking;
  const clu = report.market_clustering;
  const fc = report.skill_forecasting;
  const grp = report.skill_graph;

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <PageHeader
        moduleNum="06"
        title="ML Evaluation Lab"
        subtitle="Reproducible quantitative benchmarks across all 5 trained ML & NLP pipelines, synced to Supabase ml_evaluations."
        actions={<Badge variant="secondary">{supabase_evaluations.length} Models Synced</Badge>}
      />

      {sal && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-neutral-900">
                Salary Regression Comparison
              </h2>
              <span className="text-[11px] font-mono text-neutral-500">
                n={sal.training_rows} · {sal.feature_count} features
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-neutral-200 text-neutral-500 text-left">
                    <th className="py-2 pr-3 font-medium">Model</th>
                    <th className="py-2 px-2 font-medium">Holdout R²</th>
                    <th className="py-2 px-2 font-medium">5-Fold CV</th>
                    <th className="py-2 px-2 font-medium">MAE</th>
                    <th className="py-2 pl-2 font-medium">MAPE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 font-mono">
                  {Object.entries(sal.models).map(([name, m]) => {
                    const isWinner = name.includes("LightGBM");
                    return (
                      <tr key={name} className={isWinner ? "bg-blue-50/50 text-neutral-900" : "text-neutral-700"}>
                        <td className="py-2.5 pr-3 font-sans font-medium">
                          {name.replaceAll("_", " ")}
                          {isWinner && <span className="ml-2"><Badge variant="secondary">Primary</Badge></span>}
                        </td>
                        <td className="py-2.5 px-2 text-emerald-700 font-semibold">{m.r2}</td>
                        <td className="py-2.5 px-2">{m.cv5_r2_mean}</td>
                        <td className="py-2.5 px-2">{formatUSD(m.mae_usd)}</td>
                        <td className="py-2.5 pl-2">{m.mape_pct}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          <Card>
            <h2 className="text-sm font-semibold text-neutral-900 mb-3">
              Global SHAP Feature Importance (Mean |USD|)
            </h2>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={(sal.global_shap_importance || []).slice(0, 12)} layout="vertical" margin={{ top: 4, right: 20, left: 10, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" horizontal={false} />
                  <XAxis type="number" tick={{ fill: "#6b7280", fontSize: 10 }} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} />
                  <YAxis type="category" dataKey="feature" width={145} tick={{ fill: "#374151", fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#ffffff", borderColor: "#d1d5db", borderRadius: "8px", fontSize: "12px", color: "#111827" }}
                    formatter={(v) => [formatUSD(Number(v)), "Mean |SHAP|"]}
                  />
                  <Bar dataKey="mean_abs_shap_usd" fill="#2563eb" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {ret && (
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-neutral-900">
                Retrieval Benchmark ({ret.num_queries} Queries)
              </h2>
              <span className="text-[10px] font-mono text-neutral-500">
                {ret.embedding_model} ({ret.embedding_dim}D)
              </span>
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-neutral-200 text-neutral-500 text-left">
                  <th className="py-2 font-medium">Method</th>
                  <th className="py-2 font-medium">Precision@10</th>
                  <th className="py-2 font-medium">MRR</th>
                  <th className="py-2 font-medium">NDCG@10</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 font-mono text-neutral-800">
                {Object.entries(ret.methods).map(([name, m]) => (
                  <tr key={name}>
                    <td className="py-2.5 font-sans font-medium">{name.replaceAll("_", " ")}</td>
                    <td className="py-2.5 text-emerald-700 font-semibold">{m.precision_at_10.toFixed(4)}</td>
                    <td className="py-2.5 text-blue-700 font-semibold">{m.mrr.toFixed(4)}</td>
                    <td className="py-2.5">{m.ndcg_at_10.toFixed(4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}

        {clu && (
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-neutral-900">
                Clustering: HDBSCAN vs K-Means
              </h2>
              <Badge variant="secondary">Winner: {clu.selected_algorithm}</Badge>
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-neutral-200 text-neutral-500 text-left">
                  <th className="py-2 font-medium">Algorithm</th>
                  <th className="py-2 font-medium">Silhouette ↑</th>
                  <th className="py-2 font-medium">Davies-Bouldin ↓</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 font-mono text-neutral-700">
                <tr className="bg-emerald-50/60 text-neutral-900">
                  <td className="py-2 font-sans font-semibold">
                    HDBSCAN ({clu.metrics.hdbscan.clusters} clusters, {clu.metrics.hdbscan.noise_pct}% noise)
                  </td>
                  <td className="py-2 text-emerald-700 font-bold">{clu.metrics.hdbscan.silhouette}</td>
                  <td className="py-2 text-emerald-700 font-semibold">{clu.metrics.hdbscan.davies_bouldin}</td>
                </tr>
                {Object.entries(clu.metrics.kmeans_sweep || {}).map(([k, m]) => (
                  <tr key={k}>
                    <td className="py-2 font-sans">K-Means ({k})</td>
                    <td className="py-2">{m.silhouette}</td>
                    <td className="py-2">{m.davies_bouldin}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {fc && (
          <Card className="space-y-3">
            <h2 className="text-sm font-semibold text-neutral-900">
              Time-Series Forecasting Backtest
            </h2>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-lg bg-neutral-50 border border-neutral-200 p-3">
                <p className="text-[10px] text-neutral-500">Holt Damped MAE</p>
                <p className="text-lg font-mono font-semibold text-blue-600 mt-1">
                  {fc.evaluation.holt_damped_mae_pp}pp
                </p>
              </div>
              <div className="rounded-lg bg-neutral-50 border border-neutral-200 p-3">
                <p className="text-[10px] text-neutral-500">Naive Baseline</p>
                <p className="text-lg font-mono font-semibold text-neutral-700 mt-1">
                  {fc.evaluation.naive_baseline_mae_pp}pp
                </p>
              </div>
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3">
                <p className="text-[10px] text-emerald-700">Error Reduction</p>
                <p className="text-lg font-mono font-semibold text-emerald-700 mt-1">
                  +{fc.evaluation.mae_improvement_vs_naive_pct}%
                </p>
              </div>
            </div>
            <p className="text-xs text-neutral-600">
              {fc.evaluation.backtest_window} across {fc.skills_tracked} canonical skills.
            </p>
          </Card>
        )}

        {grp && (
          <Card className="space-y-3">
            <h2 className="text-sm font-semibold text-neutral-900">
              NetworkX PMI Skill Graph Topology
            </h2>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-lg bg-neutral-50 border border-neutral-200 p-3">
                <p className="text-[10px] text-neutral-500">Nodes / Edges</p>
                <p className="text-base font-mono font-semibold text-neutral-900 mt-1">
                  {grp.num_nodes} / {grp.num_cooccurrence_edges}
                </p>
              </div>
              <div className="rounded-lg bg-neutral-50 border border-neutral-200 p-3">
                <p className="text-[10px] text-neutral-500">Communities</p>
                <p className="text-base font-mono font-semibold text-blue-600 mt-1">
                  {grp.num_communities}
                </p>
              </div>
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3">
                <p className="text-[10px] text-emerald-700">Modularity</p>
                <p className="text-base font-mono font-semibold text-emerald-700 mt-1">
                  {grp.modularity_score}
                </p>
              </div>
            </div>
            <div className="text-xs space-y-1 text-neutral-600">
              <p>
                <span className="font-medium text-neutral-900">PageRank Hubs:</span>{" "}
                {grp.top_pagerank_skills.slice(0, 6).join(", ")}
              </p>
              <p>
                <span className="font-medium text-neutral-900">Bridge Skills:</span>{" "}
                {grp.top_bridge_skills.slice(0, 6).join(", ")}
              </p>
            </div>
          </Card>
        )}
      </div>

      {supabase_evaluations.length > 0 && (
        <Card>
          <h2 className="text-sm font-semibold text-neutral-900 mb-3">
            Supabase Model Registry (ml_evaluations)
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5">
            {supabase_evaluations.map((ev) => (
              <div key={ev.model_name} className="rounded-lg border border-neutral-200 bg-neutral-50 p-3">
                <p className="text-xs font-mono font-semibold text-neutral-900 truncate">
                  {ev.model_name}
                </p>
                <p className="text-[11px] text-neutral-600 mt-0.5">{ev.task_type}</p>
                <p className="text-[10px] font-mono text-neutral-500 mt-1">
                  {ev.version} · {ev.trained_at?.slice(0, 10)}
                </p>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
