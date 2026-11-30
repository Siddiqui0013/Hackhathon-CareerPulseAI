"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Bot,
  Briefcase,
  CheckCircle2,
  Compass,
  Database,
  FlaskConical,
  Map,
  RefreshCw,
  Server,
  Sparkles,
  UserCheck,
} from "lucide-react";
import {
  fetchDatasetStatus,
  fetchHealth,
  formatUSD,
  type DatasetStatusResponse,
  type HealthResponse,
} from "@/lib/api";
import { useActiveProfile } from "@/context/ProfileContext";

const MODULES = [
  {
    id: "01",
    href: "/profile",
    title: "Career Profile Intelligence",
    desc: "Upload your resume for canonical skill extraction, ATS diagnostics, LightGBM market salary range, and SHAP feature attribution.",
    tags: ["NLP Skill Extraction", "LightGBM", "SHAP XAI"],
    icon: UserCheck,
    accent: "from-indigo-500/20 to-violet-500/10 border-indigo-500/30",
  },
  {
    id: "02",
    href: "/market",
    title: "Job Market Intelligence",
    desc: "Explore live & 24-month tech market analytics, emerging vs. cooling skill forecasts, and a 2D UMAP Career Landscape map.",
    tags: ["UMAP + HDBSCAN", "c-TF-IDF", "Holt-Winters"],
    icon: Compass,
    accent: "from-cyan-500/20 to-blue-500/10 border-cyan-500/30",
  },
  {
    id: "03",
    href: "/matches",
    title: "Intelligent Job Matching",
    desc: "Hybrid pgvector dense search + BM25 RRF with transparent 4-factor match scores and missing-skill badges.",
    tags: ["pgvector HNSW", "BM25 + RRF", "IDF Overlap"],
    icon: Briefcase,
    accent: "from-emerald-500/20 to-teal-500/10 border-emerald-500/30",
  },
  {
    id: "04",
    href: "/roadmap",
    title: "Skill Gap & Career Roadmap",
    desc: "Graph-based learning pathways with prerequisite sequencing and counterfactual 'What-If' Skill ROI salary simulations.",
    tags: ["NetworkX PMI Graph", "PageRank", "Counterfactual ROI"],
    icon: Map,
    accent: "from-amber-500/20 to-orange-500/10 border-amber-500/30",
  },
  {
    id: "05",
    href: "/advisor",
    title: "AI Career Advisor",
    desc: "RAG + tool-calling career coach grounded in your real profile, SHAP values, and live market jobs via Groq + Ollama fallback.",
    tags: ["RAG + Tools", "Groq GPT-OSS", "Ollama Fallback"],
    icon: Bot,
    accent: "from-fuchsia-500/20 to-pink-500/10 border-fuchsia-500/30",
  },
  {
    id: "06",
    href: "/ml-lab",
    title: "ML Evaluation Lab",
    desc: "Quantitative benchmarks comparing Ridge, Random Forest & LightGBM, clustering silhouette scores, and retrieval NDCG@10.",
    tags: ["MAE / RMSE / R²", "Silhouette", "NDCG@10"],
    icon: FlaskConical,
    accent: "from-sky-500/20 to-indigo-500/10 border-sky-500/30",
  },
];

const QUICK_DEMOS = [
  { slug: "cs-grad", label: "CS Fresh Grad", desc: "Junior → Full-Stack" },
  { slug: "fullstack-mid", label: "Mid Full-Stack Dev", desc: "Mid → AI / LLM Engineer" },
  { slug: "analyst-to-ml", label: "Data Analyst", desc: "Mid → ML Engineer" },
];

export default function HomePage() {
  const router = useRouter();
  const { profile, loadingDemo, loadDemoPersona } = useActiveProfile();
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [dataset, setDataset] = useState<DatasetStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadStatus = async () => {
    setLoading(true);
    const [h, d] = await Promise.all([fetchHealth(), fetchDatasetStatus()]);
    setHealth(h);
    setDataset(d);
    setLoading(false);
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const handleQuickDemo = async (slug: string) => {
    const p = await loadDemoPersona(slug);
    if (p) router.push("/profile");
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      {/* Hero Banner */}
      <section className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-6 md:p-8 backdrop-blur">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              All 7 AI/ML Pipelines Live · Tech, CS & Data Market
            </div>
            <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-white">
              Understand your market value. Discover your opportunities.
            </h1>
            <p className="text-slate-400 text-sm md:text-base leading-relaxed">
              Build a data-backed roadmap to your next career move—powered by
              LightGBM + SHAP salary attribution, UMAP + HDBSCAN role discovery,
              Supabase pgvector hybrid search, Holt-Winters forecasting, and a
              tool-calling AI Career Advisor.
            </p>
          </div>
          <button
            onClick={loadStatus}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh Telemetry
          </button>
        </div>

        {/* One-Click Demo Launcher or Active Profile Banner */}
        <div className="mt-6 rounded-xl border border-indigo-500/25 bg-indigo-950/25 p-4 flex flex-wrap items-center justify-between gap-4">
          {profile ? (
            <>
              <div>
                <p className="text-xs font-mono uppercase tracking-wider text-indigo-300">
                  Active Career Profile Loaded
                </p>
                <p className="text-sm font-semibold text-white mt-0.5">
                  {profile.name} · {profile.current_title} → {profile.target_role}
                </p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Market Value: <span className="text-cyan-300 font-mono font-semibold">{formatUSD(profile.predicted_salary_mid)}</span> · ATS Score: <span className="text-emerald-300 font-mono">{profile.ats_score}/100</span> · {profile.parsed_skills.length} skills extracted
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href="/profile"
                  className="rounded-lg bg-indigo-500 hover:bg-indigo-400 px-3.5 py-2 text-xs font-semibold text-white transition-colors"
                >
                  Inspect SHAP Breakdown
                </Link>
                <Link
                  href="/roadmap"
                  className="rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors"
                >
                  Open Roadmap & ROI
                </Link>
              </div>
            </>
          ) : (
            <>
              <div>
                <p className="text-xs font-mono uppercase tracking-wider text-indigo-300">
                  Instant Demo Mode (Or Upload Your Own PDF/DOCX)
                </p>
                <p className="text-xs text-slate-300 mt-0.5">
                  Load a realistic candidate persona to light up SHAP salary attribution, UMAP placement, pgvector job matches, and counterfactual Skill ROI across all modules:
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {QUICK_DEMOS.map((d) => (
                  <button
                    key={d.slug}
                    disabled={loadingDemo}
                    onClick={() => handleQuickDemo(d.slug)}
                    className="rounded-lg border border-indigo-500/35 bg-indigo-500/15 hover:bg-indigo-500/25 px-3 py-1.5 text-left transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <p className="text-xs font-semibold text-white">{d.label}</p>
                    <p className="text-[10px] text-indigo-300">{d.desc}</p>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Live System Telemetry Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
          <StatusCard
            icon={<Server className="h-4 w-4" />}
            label="FastAPI Backend"
            ok={Boolean(health?.status === "ok")}
            value={health ? "Online (v0.3.0)" : loading ? "Checking..." : "Offline"}
            sub={
              health
                ? `${health.taxonomy.total_skills} canonical tech skills loaded`
                : "Start uvicorn on :8000"
            }
          />
          <StatusCard
            icon={<Database className="h-4 w-4" />}
            label="Supabase pgvector"
            ok={Boolean(health?.database.connected && health?.database.pgvector_enabled)}
            value={
              health?.database.connected
                ? health.database.pgvector_enabled
                  ? "Connected + pgvector"
                  : "Connected (no vector)"
                : "Disconnected"
            }
            sub="PostgreSQL HNSW 384-dim index"
          />
          <StatusCard
            icon={<Bot className="h-4 w-4" />}
            label="LLM Router"
            ok={Boolean(
              health?.llm_router.primary_configured ||
                health?.llm_router.fallback_reachable
            )}
            value={
              health?.llm_router.primary_configured
                ? `Groq (${health.llm_router.primary_model})`
                : health?.llm_router.fallback_reachable
                ? "Local Ollama Active"
                : "Not Configured"
            }
            sub={`Fallback: Ollama ${health?.llm_router.fallback_model ?? "qwen2.5:3b"}`}
          />
          <StatusCard
            icon={<Compass className="h-4 w-4" />}
            label="Job Market Corpus"
            ok={Boolean(dataset?.corpus_ready)}
            value={
              dataset?.ingestion_summary?.total_jobs
                ? `${dataset.ingestion_summary.total_jobs.toLocaleString()} Jobs`
                : "Not Ingested"
            }
            sub={
              dataset?.ingestion_summary?.avg_skills_per_job
                ? `Avg ${dataset.ingestion_summary.avg_skills_per_job} skills · 15 clusters`
                : "Run ML pipeline"
            }
          />
        </div>
      </section>

      {/* Core 6 Modules Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Platform Modules</h2>
          <span className="text-xs text-slate-400">
            6 workspaces · 7 distinct AI/ML techniques
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {MODULES.map((mod) => {
            const Icon = mod.icon;
            return (
              <Link
                key={mod.id}
                href={mod.href}
                className={`group rounded-2xl border bg-gradient-to-br ${mod.accent} p-5 transition-all hover:-translate-y-0.5 hover:shadow-xl hover:shadow-indigo-950/40 flex flex-col justify-between`}
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="h-9 w-9 rounded-lg bg-slate-950/70 border border-slate-700/60 flex items-center justify-center text-white">
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className="font-mono text-xs text-slate-400">
                      {mod.id}
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-white group-hover:text-indigo-200 transition-colors">
                    {mod.title}
                  </h3>
                  <p className="text-xs text-slate-300/80 mt-2 leading-relaxed">
                    {mod.desc}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {mod.tags.map((tag) => (
                      <span
                        key={tag}
                        className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-950/60 text-slate-300 border border-white/10"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function StatusCard({
  icon,
  label,
  value,
  sub,
  ok,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub: string;
  ok: boolean;
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
      <div className="flex items-center justify-between text-slate-400 text-xs">
        <span className="flex items-center gap-1.5">
          {icon}
          {label}
        </span>
        {ok ? (
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
        ) : (
          <AlertCircle className="h-4 w-4 text-amber-400" />
        )}
      </div>
      <p className="text-sm font-semibold text-white mt-2 truncate">{value}</p>
      <p className="text-[11px] text-slate-500 mt-0.5 truncate">{sub}</p>
    </div>
  );
}
