"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Briefcase,
  Building2,
  CheckCircle2,
  ExternalLink,
  Filter,
  MapPin,
  Search,
  Sparkles,
  AlertTriangle,
} from "lucide-react";
import { api, formatUSD, type JobMatchItem } from "@/lib/api";
import { useActiveProfile } from "@/context/ProfileContext";

const DEFAULT_FALLBACK_SKILLS = [
  "Python",
  "TypeScript",
  "React",
  "FastAPI",
  "PostgreSQL",
  "Docker",
];

export default function MatchesPage() {
  const { profile, loadDemoPersona, loadingDemo } = useActiveProfile();
  const [matches, setMatches] = useState<JobMatchItem[]>([]);
  const [engine, setEngine] = useState<string>("");
  const [totalScored, setTotalScored] = useState<number>(0);
  const [loading, setLoading] = useState(true);

  const [roles, setRoles] = useState<string[]>([]);
  const [remotePref, setRemotePref] = useState("Any");
  const [roleFilter, setRoleFilter] = useState("");
  const [minSalary, setMinSalary] = useState<number>(0);
  const [queryText, setQueryText] = useState("");

  useEffect(() => {
    api.listTargetRoles().then((r) => setRoles(r.roles.map((x) => x.role_family))).catch(() => { });
  }, []);

  const runSearch = useCallback(async () => {
    setLoading(true);
    try {
      const skills = profile?.parsed_skills?.length
        ? profile.parsed_skills
        : DEFAULT_FALLBACK_SKILLS;
      const res = await api.matchJobs({
        skills,
        target_role: profile?.target_role || "Full-Stack Engineering",
        seniority: profile?.seniority || "Mid",
        remote_preference: remotePref === "Any" ? undefined : remotePref,
        min_salary: minSalary > 0 ? minSalary : undefined,
        role_family_filter: roleFilter || undefined,
        query_text: queryText.trim(),
        limit: 18,
      });
      setMatches(res.matches);
      setEngine(res.retrieval_engine);
      setTotalScored(res.total_candidates_scored);
    } finally {
      setLoading(false);
    }
  }, [profile, remotePref, minSalary, roleFilter, queryText]);

  useEffect(() => {
    runSearch();
  }, [runSearch]);

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-mono text-emerald-400">MODULE 03</span>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Intelligent Job Matching
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Two-stage hybrid retrieval combining Supabase <code className="text-cyan-300">pgvector</code> HNSW cosine similarity + BM25 RRF + IDF-weighted canonical skill scoring.
          </p>
        </div>
        {engine && (
          <span className="text-[11px] font-mono px-3 py-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-300">
            Engine: {engine} · {totalScored} ranked
          </span>
        )}
      </div>

      {/* Active Profile Context Banner */}
      {!profile && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-amber-200">
            Showing sample matches for a default Python/TypeScript stack. Load a demo persona or upload your resume for personalized matching.
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => loadDemoPersona("fullstack-mid")}
              disabled={loadingDemo}
              className="rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 px-3 py-1.5 text-xs font-medium text-amber-100 cursor-pointer"
            >
              Load Mid Full-Stack Demo
            </button>
            <Link
              href="/profile"
              className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200"
            >
              Upload Resume
            </Link>
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
        <div className="md:col-span-2">
          <label className="text-[11px] text-slate-400 block mb-1">
            Keyword / Tech Focus
          </label>
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && runSearch()}
              placeholder="e.g., RAG, Kubernetes, Next.js..."
              className="w-full rounded-lg border border-slate-800 bg-slate-950 pl-8 pr-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="text-[11px] text-slate-400 block mb-1">Role Family</label>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
          >
            <option value="">All Role Families</option>
            {roles.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-[11px] text-slate-400 block mb-1">Work Mode</label>
          <select
            value={remotePref}
            onChange={(e) => setRemotePref(e.target.value)}
            className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
          >
            <option value="Any">Any Work Mode</option>
            <option value="Remote">Remote Only</option>
            <option value="Hybrid">Hybrid</option>
          </select>
        </div>

        <div className="flex gap-2 items-end">
          <div className="flex-1">
            <label className="text-[11px] text-slate-400 block mb-1">
              Min Salary: {minSalary > 0 ? formatUSD(minSalary) : "Any"}
            </label>
            <input
              type="range"
              min={0}
              max={200000}
              step={10000}
              value={minSalary}
              onChange={(e) => setMinSalary(Number(e.target.value))}
              className="w-full accent-emerald-400"
            />
          </div>
          <button
            onClick={runSearch}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-2 text-xs font-semibold text-slate-950 cursor-pointer shrink-0"
          >
            <Filter className="h-3.5 w-3.5" /> Match
          </button>
        </div>
      </div>

      {/* Matches Feed */}
      {loading ? (
        <div className="py-12 text-center text-sm text-slate-400">
          Querying Supabase pgvector HNSW + BM25 RRF...
        </div>
      ) : matches.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-10 text-center text-sm text-slate-400">
          No jobs matched your strict filters. Try lowering the minimum salary or clearing the role filter.
        </div>
      ) : (
        <div className="space-y-4">
          {matches.map((job) => (
            <div
              key={job.external_id}
              className="rounded-2xl border border-slate-800 bg-slate-900/60 hover:border-slate-700 transition-colors p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-white">{job.title}</h3>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                      {job.seniority}
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                      {job.remote_type}
                    </span>
                    {job.source !== "historical_tech_seed" && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                        LIVE API ({job.source.replace("_live", "")})
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Building2 className="h-3.5 w-3.5" /> {job.company}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" /> {job.location}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Briefcase className="h-3.5 w-3.5" /> {job.role_family}
                    </span>
                    {job.salary_mid && (
                      <span className="font-mono font-semibold text-cyan-300">
                        {formatUSD(job.salary_min)} – {formatUSD(job.salary_max)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Composite Match Badge */}
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <p className="text-[10px] font-mono uppercase text-slate-400">
                      Match Score
                    </p>
                    <p
                      className={`text-2xl font-mono font-bold ${job.match_score >= 80
                          ? "text-emerald-400"
                          : job.match_score >= 65
                            ? "text-cyan-300"
                            : "text-amber-300"
                        }`}
                    >
                      {job.match_score}%
                    </p>
                  </div>
                </div>
              </div>

              {/* Transparent 4-Factor Score Breakdown */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-950/60 rounded-xl p-3 border border-slate-800/80">
                <MiniBar label="Semantic (40%)" value={job.score_breakdown.semantic} color="bg-indigo-500" />
                <MiniBar label="Skill IDF (35%)" value={job.score_breakdown.skill_overlap} color="bg-emerald-500" />
                <MiniBar label="Seniority (15%)" value={job.score_breakdown.seniority_fit} color="bg-cyan-500" />
                <MiniBar label="Role Fit (10%)" value={job.score_breakdown.preference_fit} color="bg-violet-500" />
              </div>

              {/* Matched vs Missing Skills */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1.5 flex-1 min-w-[260px]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-medium text-emerald-400 inline-flex items-center gap-1 mr-1">
                      <CheckCircle2 className="h-3 w-3" /> Matched:
                    </span>
                    {job.matched_skills.slice(0, 7).map((s) => (
                      <span
                        key={s}
                        className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-200"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                  {job.missing_skills.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-medium text-amber-400 inline-flex items-center gap-1 mr-1">
                        <AlertTriangle className="h-3 w-3" /> Missing:
                      </span>
                      {job.missing_skills.slice(0, 6).map((s) => (
                        <span
                          key={s}
                          className="text-[11px] px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-200"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Link
                    href={`/roadmap?role=${encodeURIComponent(job.role_family)}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/35 bg-indigo-500/15 hover:bg-indigo-500/25 px-3 py-1.5 text-xs font-medium text-indigo-200 transition-colors"
                  >
                    <Sparkles className="h-3 w-3" /> Close Gap
                  </Link>
                  {job.url && !job.url.includes("example.com") && (
                    <a
                      href={job.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs text-slate-200"
                    >
                      Apply <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>

              <p className="text-xs text-slate-400 italic">{job.explanation}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function MiniBar({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: string;
}) {
  return (
    <div>
      <div className="flex justify-between text-[11px] mb-1">
        <span className="text-slate-400">{label}</span>
        <span className="font-mono text-slate-200">{Math.round(value)}%</span>
      </div>
      <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
        <div
          className={`h-full rounded-full ${color}`}
          style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
        />
      </div>
    </div>
  );
}
