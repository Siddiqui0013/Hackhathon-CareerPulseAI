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
  FlaskConical,
  Map,
  RefreshCw,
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
import { Badge, BTN_PRIMARY, BTN_SECONDARY, Card, PageHeader } from "@/components/ui";

const MODULES = [
  {
    id: "01",
    href: "/profile",
    title: "Career Profile Intelligence",
    desc: "Resume skill extraction, ATS diagnostics, LightGBM salary range, and SHAP attribution.",
    tags: ["NLP", "LightGBM", "SHAP"],
    icon: UserCheck,
  },
  {
    id: "02",
    href: "/market",
    title: "Job Market Intelligence",
    desc: "Live & 24-month tech market analytics, UMAP clusters, and 6-month skill forecasts.",
    tags: ["UMAP", "HDBSCAN", "Holt-Winters"],
    icon: Compass,
  },
  {
    id: "03",
    href: "/matches",
    title: "Intelligent Job Matching",
    desc: "Hybrid pgvector HNSW + BM25 RRF retrieval with transparent 4-factor match scores.",
    tags: ["pgvector", "BM25", "IDF Overlap"],
    icon: Briefcase,
  },
  {
    id: "04",
    href: "/roadmap",
    title: "Skill Gap & Career Roadmap",
    desc: "NetworkX dependency pathways paired with live counterfactual What-If Skill ROI.",
    tags: ["NetworkX", "PageRank", "Counterfactual"],
    icon: Map,
  },
  {
    id: "05",
    href: "/advisor",
    title: "AI Career Advisor",
    desc: "Grounded RAG & tool-calling career coach powered by Groq with local Ollama fallback.",
    tags: ["RAG", "Tool Calling", "Groq / Ollama"],
    icon: Bot,
  },
  {
    id: "06",
    href: "/ml-lab",
    title: "ML Evaluation Lab",
    desc: "Quantitative benchmarks across regression, clustering, forecasting, and retrieval.",
    tags: ["R² / MAE", "Silhouette", "NDCG@10"],
    icon: FlaskConical,
  },
];

const QUICK_DEMOS = [
  { slug: "cs-grad", label: "CS Fresh Grad", desc: "Junior → Full-Stack" },
  { slug: "fullstack-mid", label: "Mid Full-Stack Dev", desc: "Mid → AI / LLM" },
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
    <div className="max-w-6xl mx-auto space-y-6">
      <PageHeader
        title="Understand your market value. Discover your opportunities."
        subtitle="Build a data-backed roadmap to your next career move—powered by 7 explainable AI/ML models, Supabase pgvector, and Groq."
        actions={
          <button onClick={loadStatus} className={BTN_SECONDARY}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        }
      />

      {/* Active Profile or Demo Strip */}
      <Card className="bg-white">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {profile ? (
            <>
              <div>
                <p className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">
                  Active Career Profile
                </p>
                <p className="text-base font-semibold text-neutral-900 mt-0.5">
                  {profile.name} · {profile.current_title} → {profile.target_role}
                </p>
                <p className="text-xs text-neutral-600 mt-0.5">
                  Estimated Value:{" "}
                  <span className="font-mono font-semibold text-emerald-700">
                    {formatUSD(profile.predicted_salary_mid)}/yr
                  </span>{" "}
                  · ATS:{" "}
                  <span className="font-mono font-semibold text-neutral-900">
                    {profile.ats_score}/100
                  </span>{" "}
                  · {profile.parsed_skills.length} skills
                </p>
              </div>
              <div className="flex gap-2">
                <Link href="/profile" className={BTN_PRIMARY}>
                  View SHAP Breakdown
                </Link>
                <Link href="/roadmap" className={BTN_SECONDARY}>
                  Open Roadmap
                </Link>
              </div>
            </>
          ) : (
            <>
              <div>
                <p className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">
                  Quick Start Demo
                </p>
                <p className="text-sm font-medium text-neutral-900 mt-0.5">
                  Load a demo persona or upload your resume to activate all 6 modules
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {QUICK_DEMOS.map((d) => (
                  <button
                    key={d.slug}
                    disabled={loadingDemo}
                    onClick={() => handleQuickDemo(d.slug)}
                    className="rounded-lg border border-neutral-300 bg-white hover:border-blue-600 hover:bg-blue-50/40 px-3 py-1.5 text-left transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <p className="text-xs font-semibold text-neutral-900">{d.label}</p>
                    <p className="text-[10px] text-neutral-500">{d.desc}</p>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </Card>

      {/* System Telemetry */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatusCard
          label="FastAPI Backend"
          ok={Boolean(health?.status === "ok")}
          value={health ? "Online" : loading ? "Checking..." : "Offline"}
          sub={
            health
              ? `${health.taxonomy.total_skills} canonical skills`
              : "Run uvicorn on :8000"
          }
        />
        <StatusCard
          label="Supabase pgvector"
          ok={Boolean(health?.database.connected && health?.database.pgvector_enabled)}
          value={health?.database.pgvector_enabled ? "Connected" : "Disconnected"}
          sub="HNSW 384-dim index"
        />
        <StatusCard
          label="LLM Router"
          ok={Boolean(health?.llm_router.primary_configured)}
          value={
            health?.llm_router.primary_configured
              ? `Groq (${health.llm_router.primary_model})`
              : "Not Configured"
          }
          sub={`Fallback: Ollama ${health?.llm_router.fallback_model ?? "qwen2.5:3b"}`}
        />
        <StatusCard
          label="Job Corpus"
          ok={Boolean(dataset?.corpus_ready)}
          value={
            dataset?.ingestion_summary?.total_jobs
              ? `${dataset.ingestion_summary.total_jobs.toLocaleString()} Jobs`
              : "Not Ready"
          }
          sub="15 HDBSCAN role clusters"
        />
      </div>

      {/* Platform Modules */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-neutral-900">Modules</h2>
          <span className="text-xs text-neutral-500">6 workspaces</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {MODULES.map((mod) => {
            const Icon = mod.icon;
            return (
              <Link
                key={mod.id}
                href={mod.href}
                className="group rounded-xl border border-neutral-200 bg-white hover:border-blue-500 transition-colors p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="h-8 w-8 rounded-lg bg-neutral-100 group-hover:bg-blue-50 flex items-center justify-center text-neutral-700 group-hover:text-blue-600 transition-colors">
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className="font-mono text-xs text-neutral-400">
                      {mod.id}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-neutral-900 group-hover:text-blue-700 transition-colors">
                    {mod.title}
                  </h3>
                  <p className="text-xs text-neutral-600 mt-1.5 leading-relaxed">
                    {mod.desc}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-neutral-100 flex items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {mod.tags.map((tag) => (
                      <Badge key={tag} variant="neutral">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                  <ArrowRight className="h-4 w-4 text-neutral-400 group-hover:text-blue-600 transition-colors shrink-0" />
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function StatusCard({
  label,
  value,
  sub,
  ok,
}: {
  label: string;
  value: string;
  sub: string;
  ok: boolean;
}) {
  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-4">
      <div className="flex items-center justify-between text-xs text-neutral-500">
        <span className="font-medium">{label}</span>
        {ok ? (
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
        ) : (
          <AlertCircle className="h-3.5 w-3.5 text-neutral-400" />
        )}
      </div>
      <p className="text-sm font-semibold text-neutral-900 mt-1.5 truncate">{value}</p>
      <p className="text-[11px] text-neutral-500 mt-0.5 truncate">{sub}</p>
    </div>
  );
}
