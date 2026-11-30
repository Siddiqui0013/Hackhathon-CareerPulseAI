"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowRight,
  CheckCircle2,
  DollarSign,
  FileText,
  FileUp,
  Plus,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import { useActiveProfile } from "@/context/ProfileContext";
import { api, formatUSD, type DemoPersonaSummary } from "@/lib/api";

const SENIORITIES = ["Junior", "Mid", "Senior", "Staff/Principal"];
const LOCATIONS = [
  "Remote (US)",
  "Remote (Global)",
  "San Francisco, CA",
  "New York, NY",
  "Seattle, WA",
  "Austin, TX",
  "London, UK",
  "Berlin, Germany",
  "Toronto, Canada",
];

export default function ProfilePage() {
  const { profile, setProfile, loadingDemo, loadDemoPersona } = useActiveProfile();
  const [demos, setDemos] = useState<DemoPersonaSummary[]>([]);
  const [allSkills, setAllSkills] = useState<string[]>([]);
  const [roles, setRoles] = useState<string[]>([]);

  // Form states
  const [name, setName] = useState("Candidate");
  const [targetRole, setTargetRole] = useState("AI / LLM Engineering");
  const [seniority, setSeniority] = useState("Mid");
  const [location, setLocation] = useState("Remote (US)");
  const [pasteText, setPasteText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newSkillInput, setNewSkillInput] = useState("");
  const [recomputing, setRecomputing] = useState(false);

  useEffect(() => {
    api.listDemos().then((d) => setDemos(d.demos)).catch(() => {});
    api.getTaxonomy().then((t) => setAllSkills(t.skills.map((s) => s.canonical_name))).catch(() => {});
    api.listTargetRoles().then((r) => setRoles(r.roles.map((x) => x.role_family))).catch(() => {});
  }, []);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("name", name || file.name.replace(/\.[^.]+$/, ""));
      fd.append("target_role", targetRole);
      fd.append("location", location);
      fd.append("seniority", seniority);
      const res = await api.uploadResume(fd);
      setProfile(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  const handlePasteAnalyze = async () => {
    if (!pasteText.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.analyzeProfile({
        name: name || "Candidate",
        resume_text: pasteText,
        target_role: targetRole,
        seniority,
        location,
        remote_type: location.includes("Remote") ? "Remote" : "Hybrid",
      });
      setProfile(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analysis failed");
    } finally {
      setBusy(false);
    }
  };

  const recomputeWithSkills = async (updatedSkills: string[]) => {
    if (!profile) return;
    setRecomputing(true);
    try {
      const sal = await api.predictSalary({
        skills: updatedSkills,
        role_family: profile.inferred_role_family || profile.target_role || "Software Engineering",
        seniority: profile.seniority,
        location: profile.location,
        remote_type: profile.remote_type || "Remote",
      });
      setProfile({
        ...profile,
        parsed_skills: updatedSkills,
        base_salary_usd: sal.base_salary_usd,
        predicted_salary_min: sal.predicted_salary_min,
        predicted_salary_mid: sal.predicted_salary_mid,
        predicted_salary_max: sal.predicted_salary_max,
        shap_breakdown: sal.shap_breakdown,
      });
    } finally {
      setRecomputing(false);
    }
  };

  const handleRemoveSkill = (sk: string) => {
    if (!profile) return;
    const next = profile.parsed_skills.filter((s) => s !== sk);
    recomputeWithSkills(next);
  };

  const handleAddSkill = () => {
    if (!profile || !newSkillInput.trim()) return;
    const match =
      allSkills.find((s) => s.toLowerCase() === newSkillInput.trim().toLowerCase()) ||
      newSkillInput.trim();
    if (!profile.parsed_skills.includes(match)) {
      recomputeWithSkills([...profile.parsed_skills, match]);
    }
    setNewSkillInput("");
  };

  const shapChartData = (profile?.shap_breakdown || []).slice(0, 10).map((f) => ({
    name: f.feature.length > 26 ? f.feature.slice(0, 24) + "…" : f.feature,
    fullName: f.feature,
    impact: f.impact_usd,
  }));

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-mono text-indigo-400">MODULE 01</span>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Career Profile Intelligence
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Hybrid NLP skill extraction, ATS diagnostics, LightGBM quantile salary estimation, and SHAP TreeExplainer dollar attribution.
          </p>
        </div>
        {profile && (
          <div className="flex gap-2">
            <Link
              href="/matches"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/30 px-3.5 py-2 text-xs font-medium text-emerald-200 transition-colors"
            >
              View Job Matches <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/roadmap"
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 px-3.5 py-2 text-xs font-semibold text-white transition-colors"
            >
              Build Skill Roadmap <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}
      </div>

      {/* Demo Personas Bar */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
            One-Click Demo Personas (Instant Analysis)
          </span>
          <span className="text-[11px] text-slate-500">
            Persists profile & 384-dim vector to Supabase
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {demos.map((d) => (
            <button
              key={d.slug}
              disabled={loadingDemo || busy}
              onClick={() => loadDemoPersona(d.slug)}
              className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer disabled:opacity-50 ${
                profile?.name === d.name
                  ? "border-indigo-500/60 bg-indigo-500/15"
                  : "border-slate-800 bg-slate-950/60 hover:border-slate-700 hover:bg-slate-900"
              }`}
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-white">{d.label}</p>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                  {d.seniority}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                {d.name} · {d.years_exp}y exp · {d.location}
              </p>
              <p className="text-[11px] text-indigo-300 mt-0.5">
                Target: {d.target_role}
              </p>
            </button>
          ))}
        </div>
      </div>

      {/* Upload / Paste Resume Card */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <FileUp className="h-4 w-4 text-indigo-400" />
            Upload Resume (PDF, DOCX, TXT)
          </h2>
          <div className="space-y-2.5">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your Name"
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={seniority}
                onChange={(e) => setSeniority(e.target.value)}
                className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
              >
                {SENIORITIES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <select
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
              >
                {LOCATIONS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <select
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
            >
              {(roles.length ? roles : ["AI / LLM Engineering", "Full-Stack Engineering", "Backend Engineering", "Machine Learning Engineering"]).map((r) => (
                <option key={r} value={r}>
                  Target: {r}
                </option>
              ))}
            </select>
            <label className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-700 hover:border-indigo-500/70 bg-slate-950/60 p-5 cursor-pointer transition-colors">
              <FileText className="h-6 w-6 text-slate-400 mb-1.5" />
              <span className="text-xs font-medium text-slate-200">
                {busy ? "Parsing & Running ML Models..." : "Click to choose PDF / DOCX / TXT"}
              </span>
              <span className="text-[11px] text-slate-500 mt-0.5">
                Extracts skills + LightGBM SHAP + UMAP position
              </span>
              <input
                type="file"
                accept=".pdf,.docx,.txt"
                onChange={handleFileUpload}
                disabled={busy}
                className="hidden"
              />
            </label>
          </div>
          {error && (
            <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg p-2.5">
              {error}
            </p>
          )}
        </div>

        <div className="lg:col-span-2 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-semibold text-white">
              Or Paste Resume / Bio Text
            </h2>
            <button
              onClick={handlePasteAnalyze}
              disabled={busy || !pasteText.trim()}
              className="rounded-lg bg-indigo-500 hover:bg-indigo-400 disabled:opacity-40 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              {busy ? "Analyzing..." : "Analyze Text"}
            </button>
          </div>
          <textarea
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder="Paste your resume bullets, projects, and technical stack here..."
            className="flex-1 min-h-[175px] w-full rounded-xl border border-slate-800 bg-slate-950/80 p-3 text-xs text-slate-200 placeholder:text-slate-600 focus:border-indigo-500 focus:outline-none resize-none"
          />
        </div>
      </div>

      {/* Results Dashboard (Shown when profile is loaded) */}
      {profile && (
        <div className="space-y-6">
          {/* KPI Row */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-cyan-500/30 bg-gradient-to-br from-cyan-500/15 to-slate-900/80 p-5">
              <div className="flex items-center justify-between text-cyan-300 text-xs font-medium">
                <span>Estimated Market Value (LightGBM)</span>
                <DollarSign className="h-4 w-4" />
              </div>
              <p className="text-3xl font-bold text-white font-mono mt-2">
                {formatUSD(profile.predicted_salary_mid)}
                <span className="text-xs font-normal text-slate-400"> / yr</span>
              </p>
              <p className="text-xs text-slate-300 mt-1.5">
                Quantile Range (p15 – p85):{" "}
                <span className="font-mono text-cyan-200">
                  {formatUSD(profile.predicted_salary_min)} – {formatUSD(profile.predicted_salary_max)}
                </span>
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {profile.seniority} · {profile.location} · {recomputing ? "Recalculating..." : "Live SHAP active"}
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/15 to-slate-900/80 p-5">
              <div className="flex items-center justify-between text-emerald-300 text-xs font-medium">
                <span>ATS Readiness Score</span>
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <p className="text-3xl font-bold text-white font-mono mt-2">
                {profile.ats_score}
                <span className="text-sm font-normal text-slate-400"> / 100</span>
              </p>
              <p className="text-xs text-slate-300 mt-1.5">
                {profile.ats_breakdown?.quantified_metrics_count ?? 0} quantified metrics ·{" "}
                {profile.ats_breakdown?.action_verbs_count ?? 0} strong action verbs
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {profile.ats_breakdown?.word_count ?? 0} words analyzed
              </p>
            </div>

            <div className="rounded-2xl border border-indigo-500/30 bg-gradient-to-br from-indigo-500/15 to-slate-900/80 p-5">
              <div className="flex items-center justify-between text-indigo-300 text-xs font-medium">
                <span>Career Profile Snapshot</span>
                <TrendingUp className="h-4 w-4" />
              </div>
              <p className="text-lg font-bold text-white mt-2 truncate">
                {profile.name}
              </p>
              <p className="text-xs text-slate-300 truncate">
                {profile.current_title}
              </p>
              <div className="flex items-center justify-between mt-3 pt-2 border-t border-white/10 text-[11px]">
                <span className="text-slate-400">UMAP Landscape Pos:</span>
                <span className="font-mono text-indigo-300">
                  ({profile.umap_x.toFixed(2)}, {profile.umap_y.toFixed(2)})
                </span>
              </div>
            </div>
          </div>

          {/* SHAP Waterfall Chart + ATS Subscores */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    SHAP Explainable Salary Attribution (USD Impact)
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    How each skill, seniority level, and role signal pushes your market value above or below the tech baseline ({formatUSD(profile.base_salary_usd || 115000)}).
                  </p>
                </div>
                <span className="text-[10px] font-mono px-2 py-1 rounded bg-slate-800 text-slate-300">
                  shap.TreeExplainer
                </span>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={shapChartData}
                    layout="vertical"
                    margin={{ top: 4, right: 24, left: 10, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
                    <XAxis
                      type="number"
                      tick={{ fill: "#94a3b8", fontSize: 11 }}
                      tickFormatter={(v) => `${v >= 0 ? "+" : ""}$${Math.round(v / 1000)}k`}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={170}
                      tick={{ fill: "#e2e8f0", fontSize: 11 }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0f172a",
                        borderColor: "#334155",
                        borderRadius: "8px",
                        fontSize: "12px",
                      }}
                      formatter={(val) => {
                        const n = Number(val);
                        return [`${n >= 0 ? "+" : ""}${formatUSD(n)}`, "SHAP Impact"];
                      }}
                    />
                    <ReferenceLine x={0} stroke="#64748b" />
                    <Bar dataKey="impact" radius={[4, 4, 4, 4]}>
                      {shapChartData.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={entry.impact >= 0 ? "#10b981" : "#f43f5e"}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 flex flex-col justify-between space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-white mb-3">
                  ATS Diagnostic Breakdown
                </h3>
                <div className="space-y-3">
                  {Object.entries(profile.ats_breakdown?.subscores || {}).map(
                    ([key, val]) => {
                      const pct = Math.round((val.score / val.max) * 100);
                      return (
                        <div key={key}>
                          <div className="flex justify-between text-xs mb-1">
                            <span className="text-slate-300 capitalize">
                              {key.replaceAll("_", " ")}
                            </span>
                            <span className="font-mono text-slate-400">
                              {val.score}/{val.max}
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    }
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800">
                <p className="text-xs font-medium text-amber-300 mb-2">
                  Actionable Recommendations
                </p>
                <ul className="space-y-1.5">
                  {(profile.ats_breakdown?.improvement_tips || []).map((tip, i) => (
                    <li key={i} className="text-xs text-slate-400 leading-relaxed">
                      • {tip}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Interactive Skill Graph Editor (Live LightGBM Recompute) */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Extracted Canonical Skills ({profile.parsed_skills.length})
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Add or remove any skill to watch your LightGBM salary prediction and SHAP drivers update live.
                </p>
              </div>
              <div className="flex gap-2">
                <input
                  list="taxonomy-skills-list"
                  value={newSkillInput}
                  onChange={(e) => setNewSkillInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleAddSkill()}
                  placeholder="Add skill (e.g., Kubernetes)..."
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none w-56"
                />
                <datalist id="taxonomy-skills-list">
                  {allSkills.map((sk) => (
                    <option key={sk} value={sk} />
                  ))}
                </datalist>
                <button
                  onClick={handleAddSkill}
                  disabled={recomputing || !newSkillInput.trim()}
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-500 hover:bg-indigo-400 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {profile.parsed_skills.map((sk) => (
                <span
                  key={sk}
                  className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-200"
                >
                  {sk}
                  <button
                    onClick={() => handleRemoveSkill(sk)}
                    disabled={recomputing}
                    className="hover:text-rose-300 transition-colors cursor-pointer"
                    title={`Remove ${sk}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
