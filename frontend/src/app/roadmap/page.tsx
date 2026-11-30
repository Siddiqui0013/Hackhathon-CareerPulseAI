"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Background,
  Controls,
  Handle,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  CheckSquare,
  Clock,
  DollarSign,
  GitBranch,
  Sparkles,
  Square,
  Target,
  Unlock,
} from "lucide-react";
import {
  api,
  formatUSD,
  type RoadmapResponse,
  type WhatIfSimulationResponse,
} from "@/lib/api";
import { useActiveProfile } from "@/context/ProfileContext";

const FALLBACK_SKILLS = [
  "Python",
  "TypeScript",
  "React",
  "Next.js",
  "PostgreSQL",
  "Docker",
  "Git",
];

type SkillNodeData = {
  label: string;
  status: "owned" | "gap";
  stage_label: string;
  category: string;
  estimated_hours: number;
  salary_delta_usd: number;
  jobs_unlocked_pct: number;
  momentum: string;
  priority: string;
};

function SkillGraphNode({ data }: NodeProps<Node<SkillNodeData>>) {
  const isOwned = data.status === "owned";
  return (
    <div
      className={`rounded-xl border px-3.5 py-2.5 w-[225px] shadow-lg ${
        isOwned
          ? "border-emerald-500/60 bg-emerald-950/90 text-emerald-100"
          : data.priority === "Core"
          ? "border-indigo-400/70 bg-slate-900/95 text-white"
          : "border-amber-400/50 bg-slate-900/95 text-white"
      }`}
    >
      <Handle type="target" position={Position.Left} className="!bg-cyan-400 !w-2 !h-2" />
      <div className="flex items-center justify-between gap-1 mb-1">
        <span
          className={`text-[9px] font-mono uppercase px-1.5 py-0.5 rounded ${
            isOwned
              ? "bg-emerald-500/25 text-emerald-300"
              : "bg-indigo-500/25 text-indigo-200"
          }`}
        >
          {isOwned ? "Owned" : data.priority}
        </span>
        <span className="text-[10px] text-slate-400 font-mono">
          {data.estimated_hours}h
        </span>
      </div>
      <p className="text-xs font-bold truncate">{data.label}</p>
      <p className="text-[10px] text-slate-400 truncate">{data.category}</p>
      {!isOwned && (
        <div className="mt-2 pt-1.5 border-t border-white/10 flex items-center justify-between text-[10px] font-mono">
          <span className={data.salary_delta_usd >= 0 ? "text-emerald-300" : "text-slate-400"}>
            {data.salary_delta_usd >= 0 ? `+${formatUSD(data.salary_delta_usd)}` : "$0"}
          </span>
          <span className="text-cyan-300">+{data.jobs_unlocked_pct}% jobs</span>
        </div>
      )}
      <Handle type="source" position={Position.Right} className="!bg-indigo-400 !w-2 !h-2" />
    </div>
  );
}

const nodeTypes = { skillNode: SkillGraphNode };

export default function RoadmapPage() {
  const { profile } = useActiveProfile();
  const [roles, setRoles] = useState<string[]>([]);
  const [targetRole, setTargetRole] = useState("AI / LLM Engineering");
  const [roadmap, setRoadmap] = useState<RoadmapResponse | null>(null);
  const [loading, setLoading] = useState(true);

  // What-If Counterfactual Skill ROI Simulator states
  const [selectedWhatIf, setSelectedWhatIf] = useState<string[]>([]);
  const [simulation, setSimulation] = useState<WhatIfSimulationResponse | null>(null);
  const [simulating, setSimulating] = useState(false);

  const currentSkills = useMemo(
    () => (profile?.parsed_skills?.length ? profile.parsed_skills : FALLBACK_SKILLS),
    [profile]
  );

  useEffect(() => {
    if (profile?.target_role) setTargetRole(profile.target_role);
  }, [profile]);

  useEffect(() => {
    api.listTargetRoles().then((r) => setRoles(r.roles.map((x) => x.role_family))).catch(() => {});
  }, []);

  const loadRoadmap = useCallback(
    async (role: string) => {
      setLoading(true);
      try {
        const res = await api.generateRoadmap({
          current_skills: currentSkills,
          target_role: role,
          seniority: profile?.seniority || "Mid",
          location: profile?.location || "Remote (US)",
          profile_id: profile?.id || null,
          persist: false,
        });
        setRoadmap(res);
        // Pre-select top 2 high-ROI missing skills in What-If simulator
        const defaults = res.skill_gaps_roi.slice(0, 2).map((g) => g.skill);
        setSelectedWhatIf(defaults);
      } finally {
        setLoading(false);
      }
    },
    [currentSkills, profile]
  );

  useEffect(() => {
    loadRoadmap(targetRole);
  }, [targetRole, loadRoadmap]);

  // Run Counterfactual ML simulation whenever What-If toggles change
  useEffect(() => {
    if (!roadmap || selectedWhatIf.length === 0) {
      setSimulation(null);
      return;
    }
    let cancelled = false;
    setSimulating(true);
    api
      .simulateSkills({
        current_skills: currentSkills,
        skills_to_add: selectedWhatIf,
        target_role: roadmap.target_role,
        seniority: profile?.seniority || "Mid",
        location: profile?.location || "Remote (US)",
      })
      .then((sim) => {
        if (!cancelled) setSimulation(sim);
      })
      .finally(() => {
        if (!cancelled) setSimulating(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedWhatIf, roadmap, currentSkills, profile]);

  const toggleSkill = (sk: string) => {
    setSelectedWhatIf((prev) =>
      prev.includes(sk) ? prev.filter((x) => x !== sk) : [...prev, sk]
    );
  };

  const flowNodes: Node<SkillNodeData>[] = useMemo(() => {
    if (!roadmap) return [];
    return roadmap.graph_nodes.map((n) => ({
      id: n.id,
      type: "skillNode",
      position: n.position,
      data: n.data,
    }));
  }, [roadmap]);

  const flowEdges: Edge[] = useMemo(() => {
    if (!roadmap) return [];
    return roadmap.graph_edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      animated: e.animated,
      label: e.label,
      style: {
        stroke: e.edge_type === "prerequisite" ? "#38bdf8" : "#6366f1",
        strokeWidth: e.edge_type === "prerequisite" ? 2 : 1.3,
        strokeDasharray: e.edge_type === "prerequisite" ? undefined : "5 4",
      },
      labelStyle: { fill: "#94a3b8", fontSize: 10 },
      labelBgStyle: { fill: "#0f172a", fillOpacity: 0.85 },
    }));
  }, [roadmap]);

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-mono text-amber-400">MODULE 04</span>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Skill Gap & Career Roadmap
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            NetworkX PMI skill dependency graph paired with a live counterfactual LightGBM & job-unlock ROI simulator.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-400">Target Role:</label>
          <select
            value={targetRole}
            onChange={(e) => setTargetRole(e.target.value)}
            className="rounded-lg border border-amber-500/40 bg-slate-900 px-3 py-2 text-xs font-medium text-white focus:outline-none"
          >
            {(roles.length ? roles : [targetRole]).map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading || !roadmap ? (
        <div className="py-16 text-center text-sm text-slate-400">
          Computing NetworkX skill dependency graph and running counterfactual LightGBM ROI simulations...
        </div>
      ) : (
        <>
          {/* Summary KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Role Readiness</span>
                <Target className="h-4 w-4 text-amber-400" />
              </div>
              <p className="text-2xl font-mono font-bold text-white mt-1.5">
                {roadmap.readiness_score}%
              </p>
              <div className="h-1.5 rounded-full bg-slate-800 mt-2 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-500 to-emerald-400"
                  style={{ width: `${roadmap.readiness_score}%` }}
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Target Median Salary</span>
                <DollarSign className="h-4 w-4 text-emerald-400" />
              </div>
              <p className="text-2xl font-mono font-bold text-emerald-300 mt-1.5">
                {formatUSD(roadmap.role_median_salary_usd)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {roadmap.target_role}
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Top-4 Skills Projected Lift</span>
                <Sparkles className="h-4 w-4 text-cyan-400" />
              </div>
              <p className="text-2xl font-mono font-bold text-cyan-300 mt-1.5">
                +{formatUSD(Math.max(0, roadmap.top_4_combined_projection.salary_delta_usd))}
              </p>
              <p className="text-[11px] text-slate-400 mt-1">
                +{roadmap.top_4_combined_projection.readiness_delta_pct}% readiness · +{roadmap.top_4_combined_projection.jobs_unlocked_pct}% jobs
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Estimated Effort</span>
                <Clock className="h-4 w-4 text-indigo-400" />
              </div>
              <p className="text-2xl font-mono font-bold text-white mt-1.5">
                ~{roadmap.estimated_weeks_at_10h} wks
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {roadmap.estimated_total_hours} hrs total @ 10 hrs/week
              </p>
            </div>
          </div>

          {/* Interactive React Flow Skill Dependency Graph */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <GitBranch className="h-4 w-4 text-cyan-400" />
                  Interactive Skill Dependency & Progression Graph
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Left-to-right milestones sequenced from your owned foundation (emerald) through animated prerequisite edges (cyan) and PMI synergy edges (indigo). Zoom & drag freely.
                </p>
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                {flowNodes.length} nodes · {flowEdges.length} edges
              </span>
            </div>

            <div className="h-[420px] w-full rounded-xl border border-slate-800 bg-slate-950 overflow-hidden">
              <ReactFlow
                nodes={flowNodes}
                edges={flowEdges}
                nodeTypes={nodeTypes}
                fitView
                proOptions={{ hideAttribution: true }}
              >
                <Background color="#1e293b" gap={20} />
                <Controls />
              </ReactFlow>
            </div>
          </div>

          {/* Interactive What-If Counterfactual Skill ROI Simulator */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
            <div className="lg:col-span-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Ranked Skill Gaps — Click to Toggle What-If Simulator
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Select any combination of missing skills to simulate exact salary lift & newly unlocked jobs live via LightGBM.
                </p>
              </div>

              <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                {roadmap.skill_gaps_roi.map((item) => {
                  const checked = selectedWhatIf.includes(item.skill);
                  return (
                    <button
                      key={item.skill}
                      onClick={() => toggleSkill(item.skill)}
                      className={`w-full rounded-xl border p-3 flex items-center justify-between gap-3 text-left transition-all cursor-pointer ${
                        checked
                          ? "border-cyan-500/60 bg-cyan-500/10"
                          : "border-slate-800 bg-slate-950/60 hover:border-slate-700"
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        {checked ? (
                          <CheckSquare className="h-4 w-4 text-cyan-400 mt-0.5 shrink-0" />
                        ) : (
                          <Square className="h-4 w-4 text-slate-600 mt-0.5 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-semibold text-white">
                              {item.skill}
                            </span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                              {item.priority}
                            </span>
                            <span className="text-[10px] text-slate-500">
                              in {item.prevalence_pct}% of roles · ~{item.estimated_hours}h
                            </span>
                          </div>
                          {item.prerequisites.length > 0 && (
                            <p className="text-[10px] text-slate-500 mt-0.5">
                              Prereqs: {item.prerequisites.join(", ")}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs font-mono font-bold text-emerald-300">
                          {item.salary_delta_usd >= 0
                            ? `+${formatUSD(item.salary_delta_usd)}`
                            : formatUSD(item.salary_delta_usd)}
                        </p>
                        <p className="text-[10px] font-mono text-cyan-300">
                          +{item.jobs_unlocked_pct}% jobs
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Counterfactual Output Panel */}
            <div className="lg:col-span-2 rounded-2xl border border-cyan-500/30 bg-gradient-to-b from-cyan-950/30 to-slate-900/80 p-5 flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono uppercase text-cyan-300">
                    Live Counterfactual Simulation
                  </span>
                  {simulating && (
                    <span className="text-[10px] text-slate-400">Simulating...</span>
                  )}
                </div>
                <h3 className="text-base font-bold text-white mt-1">
                  What if you add {selectedWhatIf.length} skill{selectedWhatIf.length === 1 ? "" : "s"}?
                </h3>

                {selectedWhatIf.length === 0 ? (
                  <p className="text-xs text-slate-400 mt-4">
                    Select one or more skills on the left to simulate their combined impact on your market value and job eligibility.
                  </p>
                ) : simulation ? (
                  <div className="mt-4 space-y-4">
                    <div className="flex flex-wrap gap-1.5">
                      {simulation.added_skills.map((s) => (
                        <span
                          key={s}
                          className="text-[11px] px-2 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/40 text-cyan-200"
                        >
                          + {s}
                        </span>
                      ))}
                    </div>

                    <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 space-y-3">
                      <div className="flex justify-between items-baseline">
                        <span className="text-xs text-slate-400">Baseline Salary</span>
                        <span className="text-sm font-mono text-slate-300">
                          {formatUSD(simulation.baseline.salary_mid)}
                        </span>
                      </div>
                      <div className="flex justify-between items-baseline">
                        <span className="text-xs text-slate-400">Simulated Salary</span>
                        <span className="text-xl font-mono font-bold text-white">
                          {formatUSD(simulation.simulated.salary_mid)}
                        </span>
                      </div>
                      <div className="pt-2 border-t border-slate-800 flex justify-between items-center">
                        <span className="text-xs font-medium text-emerald-300">
                          Estimated Annual Lift
                        </span>
                        <span className="text-base font-mono font-bold text-emerald-400">
                          {simulation.delta.salary_delta_usd >= 0 ? "+" : ""}
                          {formatUSD(simulation.delta.salary_delta_usd)}/yr
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                        <p className="text-[10px] text-slate-400">Role Readiness</p>
                        <p className="text-lg font-mono font-bold text-white mt-0.5">
                          {simulation.simulated.readiness_pct}%
                        </p>
                        <p className="text-[11px] font-mono text-emerald-400">
                          +{simulation.delta.readiness_delta_pct}% lift
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                        <p className="text-[10px] text-slate-400 flex items-center gap-1">
                          <Unlock className="h-3 w-3 text-cyan-400" /> Jobs Unlocked
                        </p>
                        <p className="text-lg font-mono font-bold text-cyan-300 mt-0.5">
                          +{simulation.delta.jobs_unlocked_count}
                        </p>
                        <p className="text-[11px] font-mono text-slate-400">
                          +{simulation.delta.jobs_unlocked_pct}% of roles
                        </p>
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-400">
                      Estimated learning investment:{" "}
                      <span className="font-mono text-white">
                        {simulation.estimated_learning_hours} hours
                      </span>{" "}
                      (~{Math.max(1, Math.round(simulation.estimated_learning_hours / 10))} weeks @ 10h/wk).
                    </p>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
