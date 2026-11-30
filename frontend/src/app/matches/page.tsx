"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Briefcase,
  Building2,
  ExternalLink,
  Filter,
  MapPin,
  Search,
} from "lucide-react";
import { api, formatUSD, type JobMatchItem } from "@/lib/api";
import { useActiveProfile } from "@/context/ProfileContext";
import {
  Badge,
  BTN_PRIMARY,
  BTN_SECONDARY,
  Card,
  INPUT_CLS,
  PageHeader,
} from "@/components/ui";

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
    api.listTargetRoles().then((r) => setRoles(r.roles.map((x) => x.role_family))).catch(() => {});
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
      <PageHeader
        moduleNum="03"
        title="Intelligent Job Matching"
        subtitle="Two-stage hybrid retrieval combining Supabase pgvector HNSW cosine similarity + BM25 RRF and IDF-weighted canonical skill overlap."
        actions={
          engine ? (
            <Badge variant="neutral">
              {engine} · {totalScored} ranked
            </Badge>
          ) : undefined
        }
      />

      {!profile && (
        <Card className="flex flex-wrap items-center justify-between gap-3 py-4">
          <p className="text-xs text-neutral-600">
            Showing default Python/TypeScript matches. Load a demo profile or upload your resume for personalized scoring.
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => loadDemoPersona("fullstack-mid")}
              disabled={loadingDemo}
              className={BTN_PRIMARY}
            >
              Load Demo Profile
            </button>
            <Link href="/profile" className={BTN_SECONDARY}>
              Upload Resume
            </Link>
          </div>
        </Card>
      )}

      {/* Filter Bar */}
      <Card className="p-4">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
          <div className="md:col-span-2">
            <label className="text-[11px] font-medium text-neutral-600 block mb-1">
              Keyword / Skill
            </label>
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-neutral-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && runSearch()}
                placeholder="e.g., RAG, Kubernetes, Next.js..."
                className={`${INPUT_CLS} pl-8`}
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] font-medium text-neutral-600 block mb-1">
              Role Family
            </label>
            <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className={INPUT_CLS}>
              <option value="">All Role Families</option>
              {roles.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-medium text-neutral-600 block mb-1">
              Work Mode
            </label>
            <select value={remotePref} onChange={(e) => setRemotePref(e.target.value)} className={INPUT_CLS}>
              <option value="Any">Any</option>
              <option value="Remote">Remote</option>
              <option value="Hybrid">Hybrid</option>
            </select>
          </div>

          <div className="flex gap-2 items-end">
            <div className="flex-1">
              <label className="text-[11px] font-medium text-neutral-600 block mb-1">
                Min Salary: {minSalary > 0 ? formatUSD(minSalary) : "Any"}
              </label>
              <input
                type="range"
                min={0}
                max={200000}
                step={10000}
                value={minSalary}
                onChange={(e) => setMinSalary(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </div>
            <button onClick={runSearch} className={BTN_PRIMARY}>
              <Filter className="h-3.5 w-3.5" /> Match
            </button>
          </div>
        </div>
      </Card>

      {/* Matches Feed — strictly 2 colors (Blue + Emerald) + clean neutrals */}
      {loading ? (
        <div className="py-12 text-center text-sm text-neutral-500">
          Searching Supabase pgvector + BM25...
        </div>
      ) : matches.length === 0 ? (
        <Card className="py-10 text-center text-sm text-neutral-500">
          No jobs matched your filters. Try adjusting the minimum salary or role filter.
        </Card>
      ) : (
        <div className="space-y-4">
          {matches.map((job) => (
            <Card key={job.external_id} className="space-y-4 hover:border-neutral-300 transition-colors">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-semibold text-neutral-900">{job.title}</h3>
                    <Badge variant="neutral">{job.seniority}</Badge>
                    <Badge variant="neutral">{job.remote_type}</Badge>
                    {job.source !== "historical_tech_seed" && (
                      <Badge variant="secondary">Live API</Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-neutral-600">
                    <span className="inline-flex items-center gap-1">
                      <Building2 className="h-3.5 w-3.5 text-neutral-400" /> {job.company}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-neutral-400" /> {job.location}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Briefcase className="h-3.5 w-3.5 text-neutral-400" /> {job.role_family}
                    </span>
                    {job.salary_mid && (
                      <span className="font-mono font-semibold text-neutral-900">
                        {formatUSD(job.salary_min)} – {formatUSD(job.salary_max)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="text-right">
                  <p className="text-[10px] font-mono uppercase text-neutral-500">Match</p>
                  <p className="text-2xl font-mono font-semibold text-blue-600">
                    {job.match_score}%
                  </p>
                </div>
              </div>

              {/* Uniform Single-Color Score Bars */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-neutral-50 rounded-lg p-3 border border-neutral-200/80">
                <ScoreBar label="Semantic (40%)" value={job.score_breakdown.semantic} />
                <ScoreBar label="Skill IDF (35%)" value={job.score_breakdown.skill_overlap} />
                <ScoreBar label="Seniority (15%)" value={job.score_breakdown.seniority_fit} />
                <ScoreBar label="Role Fit (10%)" value={job.score_breakdown.preference_fit} />
              </div>

              {/* Matched (soft emerald) vs Missing (clean dashed neutral) */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1.5 flex-1 min-w-[260px]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium text-neutral-500 mr-1">Matched:</span>
                    {job.matched_skills.slice(0, 7).map((s) => (
                      <Badge key={s} variant="secondary">{s}</Badge>
                    ))}
                  </div>
                  {job.missing_skills.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-medium text-neutral-500 mr-1">Missing:</span>
                      {job.missing_skills.slice(0, 6).map((s) => (
                        <Badge key={s} variant="dashed">{s}</Badge>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Link
                    href={`/roadmap?role=${encodeURIComponent(job.role_family)}`}
                    className={BTN_SECONDARY}
                  >
                    Close Gap
                  </Link>
                  {job.url && !job.url.includes("example.com") && (
                    <a
                      href={job.url}
                      target="_blank"
                      rel="noreferrer"
                      className={BTN_PRIMARY}
                    >
                      Apply <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>

              <p className="text-xs text-neutral-500">{job.explanation}</p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function ScoreBar({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="flex justify-between text-[11px] mb-1">
        <span className="text-neutral-600">{label}</span>
        <span className="font-mono font-medium text-neutral-900">{Math.round(value)}%</span>
      </div>
      <div className="h-1.5 rounded-full bg-neutral-200 overflow-hidden">
        <div
          className="h-full rounded-full bg-blue-600"
          style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
        />
      </div>
    </div>
  );
}
