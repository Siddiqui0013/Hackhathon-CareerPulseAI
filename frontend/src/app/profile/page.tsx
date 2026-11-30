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
import { ArrowRight, FileText, FileUp, Plus, X } from "lucide-react";
import { useActiveProfile } from "@/context/ProfileContext";
import { api, formatUSD, type DemoPersonaSummary } from "@/lib/api";
import {
  Badge,
  BTN_PRIMARY,
  BTN_SECONDARY,
  Card,
  INPUT_CLS,
  MetricCard,
  PageHeader,
} from "@/components/ui";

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
    recomputeWithSkills(profile.parsed_skills.filter((s) => s !== sk));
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
    impact: f.impact_usd,
  }));

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <PageHeader
        moduleNum="01"
        title="Career Profile Intelligence"
        subtitle="Hybrid NLP skill extraction, ATS diagnostics, LightGBM quantile salary estimation, and SHAP dollar attribution."
        actions={
          profile && (
            <>
              <Link href="/matches" className={BTN_SECONDARY}>
                Job Matches <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link href="/roadmap" className={BTN_PRIMARY}>
                Skill Roadmap <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </>
          )
        }
      />

      {/* Demo Personas */}
      <Card>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
            Demo Personas
          </h2>
          <span className="text-[11px] text-neutral-500">
            Click any persona to run full ML inference
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {demos.map((d) => {
            const active = profile?.name === d.name;
            return (
              <button
                key={d.slug}
                disabled={loadingDemo || busy}
                onClick={() => loadDemoPersona(d.slug)}
                className={`rounded-lg border p-3.5 text-left transition-colors cursor-pointer disabled:opacity-50 ${
                  active
                    ? "border-blue-600 bg-blue-50/50"
                    : "border-neutral-200 bg-neutral-50/50 hover:border-neutral-400 hover:bg-white"
                }`}
              >
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-neutral-900">{d.label}</p>
                  <Badge variant={active ? "primary" : "neutral"}>{d.seniority}</Badge>
                </div>
                <p className="text-[11px] text-neutral-600 mt-1">
                  {d.name} · {d.years_exp}y exp · {d.location}
                </p>
                <p className="text-[11px] text-neutral-500 mt-0.5">
                  Target: {d.target_role}
                </p>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Upload & Paste */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="space-y-3">
          <h2 className="text-sm font-semibold text-neutral-900 flex items-center gap-2">
            <FileUp className="h-4 w-4 text-blue-600" />
            Upload Resume
          </h2>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your Name"
            className={INPUT_CLS}
          />
          <div className="grid grid-cols-2 gap-2">
            <select value={seniority} onChange={(e) => setSeniority(e.target.value)} className={INPUT_CLS}>
              {SENIORITIES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <select value={location} onChange={(e) => setLocation(e.target.value)} className={INPUT_CLS}>
              {LOCATIONS.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </div>
          <select value={targetRole} onChange={(e) => setTargetRole(e.target.value)} className={INPUT_CLS}>
            {(roles.length ? roles : ["AI / LLM Engineering", "Full-Stack Engineering", "Backend Engineering"]).map((r) => (
              <option key={r} value={r}>Target: {r}</option>
            ))}
          </select>
          <label className="flex flex-col items-center justify-center rounded-lg border border-dashed border-neutral-300 hover:border-blue-500 bg-neutral-50 p-5 cursor-pointer transition-colors">
            <FileText className="h-5 w-5 text-neutral-400 mb-1" />
            <span className="text-xs font-medium text-neutral-800">
              {busy ? "Analyzing..." : "Choose PDF, DOCX, or TXT"}
            </span>
            <input
              type="file"
              accept=".pdf,.docx,.txt"
              onChange={handleFileUpload}
              disabled={busy}
              className="hidden"
            />
          </label>
          {error && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
              {error}
            </p>
          )}
        </Card>

        <Card className="lg:col-span-2 flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-semibold text-neutral-900">
              Or Paste Resume Text
            </h2>
            <button
              onClick={handlePasteAnalyze}
              disabled={busy || !pasteText.trim()}
              className={BTN_PRIMARY}
            >
              {busy ? "Analyzing..." : "Analyze Text"}
            </button>
          </div>
          <textarea
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder="Paste your resume summary, experience bullets, and technical skills..."
            className="flex-1 min-h-[175px] w-full rounded-lg border border-neutral-300 bg-neutral-50/50 p-3 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-blue-600 focus:bg-white focus:outline-none resize-none"
          />
        </Card>
      </div>

      {/* Results */}
      {profile && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <MetricCard
              label="Estimated Market Value (LightGBM)"
              value={`${formatUSD(profile.predicted_salary_mid)}/yr`}
              sub={`p15–p85: ${formatUSD(profile.predicted_salary_min)} – ${formatUSD(profile.predicted_salary_max)}`}
              tone="secondary"
            />
            <MetricCard
              label="ATS Readiness Score"
              value={`${profile.ats_score} / 100`}
              sub={`${profile.ats_breakdown?.quantified_metrics_count ?? 0} metrics · ${profile.ats_breakdown?.action_verbs_count ?? 0} action verbs`}
              tone="primary"
            />
            <MetricCard
              label="Candidate Profile"
              value={profile.name}
              sub={`${profile.seniority} · ${profile.location} · UMAP (${profile.umap_x.toFixed(1)}, ${profile.umap_y.toFixed(1)})`}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card className="lg:col-span-2">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-semibold text-neutral-900">
                    SHAP Salary Attribution (USD Impact)
                  </h3>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Baseline tech median: {formatUSD(profile.base_salary_usd || 115000)} ·{" "}
                    {recomputing ? "Recalculating..." : "Green = lifts value, Neutral = gap"}
                  </p>
                </div>
                <Badge variant="neutral">shap.TreeExplainer</Badge>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={shapChartData} layout="vertical" margin={{ top: 4, right: 24, left: 10, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" horizontal={false} />
                    <XAxis
                      type="number"
                      tick={{ fill: "#6b7280", fontSize: 11 }}
                      tickFormatter={(v) => `${v >= 0 ? "+" : ""}$${Math.round(v / 1000)}k`}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={170}
                      tick={{ fill: "#374151", fontSize: 11 }}
                    />
                    <Tooltip
                      contentStyle={{ backgroundColor: "#ffffff", borderColor: "#d1d5db", borderRadius: "8px", fontSize: "12px", color: "#111827" }}
                      formatter={(val) => {
                        const n = Number(val);
                        return [`${n >= 0 ? "+" : ""}${formatUSD(n)}`, "SHAP Impact"];
                      }}
                    />
                    <ReferenceLine x={0} stroke="#9ca3af" />
                    <Bar dataKey="impact" radius={[4, 4, 4, 4]}>
                      {shapChartData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.impact >= 0 ? "#059669" : "#94a3b8"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="flex flex-col justify-between space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-neutral-900 mb-3">
                  ATS Subscores
                </h3>
                <div className="space-y-3">
                  {Object.entries(profile.ats_breakdown?.subscores || {}).map(([key, val]) => {
                    const pct = Math.round((val.score / val.max) * 100);
                    return (
                      <div key={key}>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-neutral-700 capitalize">{key.replaceAll("_", " ")}</span>
                          <span className="font-mono text-neutral-500">{val.score}/{val.max}</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-neutral-200 overflow-hidden">
                          <div className="h-full rounded-full bg-blue-600" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="pt-3 border-t border-neutral-200">
                <p className="text-xs font-semibold text-neutral-800 mb-1.5">Recommendations</p>
                <ul className="space-y-1">
                  {(profile.ats_breakdown?.improvement_tips || []).map((tip, i) => (
                    <li key={i} className="text-xs text-neutral-600 leading-relaxed">• {tip}</li>
                  ))}
                </ul>
              </div>
            </Card>
          </div>

          {/* Skill Editor */}
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-neutral-900">
                  Extracted Skills ({profile.parsed_skills.length})
                </h3>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Add or remove skills to recompute LightGBM market value live.
                </p>
              </div>
              <div className="flex gap-2">
                <input
                  list="taxonomy-skills-list"
                  value={newSkillInput}
                  onChange={(e) => setNewSkillInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleAddSkill()}
                  placeholder="Add skill (e.g., Kubernetes)..."
                  className={`${INPUT_CLS} w-56`}
                />
                <datalist id="taxonomy-skills-list">
                  {allSkills.map((sk) => (
                    <option key={sk} value={sk} />
                  ))}
                </datalist>
                <button
                  onClick={handleAddSkill}
                  disabled={recomputing || !newSkillInput.trim()}
                  className={BTN_PRIMARY}
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {profile.parsed_skills.map((sk) => (
                <span
                  key={sk}
                  className="inline-flex items-center gap-1.5 rounded-md border border-neutral-200 bg-neutral-100 px-2.5 py-1 text-xs font-medium text-neutral-800"
                >
                  {sk}
                  <button
                    onClick={() => handleRemoveSkill(sk)}
                    disabled={recomputing}
                    className="text-neutral-400 hover:text-neutral-900 cursor-pointer"
                    title={`Remove ${sk}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
