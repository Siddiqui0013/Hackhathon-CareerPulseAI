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
import { CheckSquare, Square } from "lucide-react";
import {
  api,
  formatUSD,
  type RoadmapResponse,
  type WhatIfSimulationResponse,
} from "@/lib/api";
import { useActiveProfile } from "@/context/ProfileContext";
import { Badge, Card, INPUT_CLS, MetricCard, PageHeader } from "@/components/ui";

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
      className={`rounded-xl border px-3.5 py-2.5 w-[220px] shadow-xs ${
        isOwned
          ? "border-emerald-300 bg-emerald-50 text-neutral-900"
          : "border-neutral-300 bg-white text-neutral-900"
      }`}
    >
      <Handle type="target" position={Position.Left} className="!bg-blue-600 !w-2 !h-2" />
      <div className="flex items-center justify-between gap-1 mb-1">
        <span
          className={`text-[9px] font-mono font-semibold uppercase px-1.5 py-0.5 rounded ${
            isOwned
              ? "bg-emerald-100 text-emerald-800"
              : "bg-neutral-100 text-neutral-600"
          }`}
        >
          {isOwned ? "Owned" : data.priority}
        </span>
        <span className="text-[10px] text-neutral-500 font-mono">
          {data.estimated_hours}h
        </span>
      </div>
      <p className="text-xs font-semibold text-neutral-900 truncate">{data.label}</p>
      <p className="text-[10px] text-neutral-500 truncate">{data.category}</p>
      {!isOwned && (
        <div className="mt-2 pt-1.5 border-t border-neutral-100 flex items-center justify-between text-[10px] font-mono">
          <span className="text-emerald-700 font-semibold">
            {data.salary_delta_usd >= 0 ? `+${formatUSD(data.salary_delta_usd)}` : "$0"}
          </span>
          <span className="text-blue-600 font-medium">+{data.jobs_unlocked_pct}% jobs</span>
        </div>
      )}
      <Handle type="source" position={Position.Right} className="!bg-blue-600 !w-2 !h-2" />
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
        setSelectedWhatIf(res.skill_gaps_roi.slice(0, 2).map((g) => g.skill));
      } finally {
        setLoading(false);
      }
    },
    [currentSkills, profile]
  );

  useEffect(() => {
    loadRoadmap(targetRole);
  }, [targetRole, loadRoadmap]);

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
        stroke: e.edge_type === "prerequisite" ? "#2563eb" : "#9ca3af",
        strokeWidth: e.edge_type === "prerequisite" ? 1.8 : 1.2,
        strokeDasharray: e.edge_type === "prerequisite" ? undefined : "5 4",
      },
      labelStyle: { fill: "#525252", fontSize: 10 },
      labelBgStyle: { fill: "#ffffff", fillOpacity: 0.9 },
    }));
  }, [roadmap]);

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <PageHeader
        moduleNum="04"
        title="Skill Gap & Career Roadmap"
        subtitle="NetworkX PMI skill dependency graph paired with a live counterfactual LightGBM & job-unlock ROI simulator."
        actions={
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-neutral-600 shrink-0">Target Role:</label>
            <select
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              className={`${INPUT_CLS} w-52`}
            >
              {(roles.length ? roles : [targetRole]).map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>
        }
      />

      {loading || !roadmap ? (
        <div className="py-16 text-center text-sm text-neutral-500">
          Computing NetworkX dependency graph and counterfactual ROI...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              label="Role Readiness"
              value={`${roadmap.readiness_score}%`}
              sub={roadmap.target_role}
              tone="primary"
            />
            <MetricCard
              label="Target Median Salary"
              value={formatUSD(roadmap.role_median_salary_usd)}
              sub="Market benchmark"
              tone="secondary"
            />
            <MetricCard
              label="Top-4 Skills Projected Lift"
              value={`+${formatUSD(Math.max(0, roadmap.top_4_combined_projection.salary_delta_usd))}`}
              sub={`+${roadmap.top_4_combined_projection.readiness_delta_pct}% readiness · +${roadmap.top_4_combined_projection.jobs_unlocked_pct}% jobs`}
              tone="secondary"
            />
            <MetricCard
              label="Estimated Effort"
              value={`~${roadmap.estimated_weeks_at_10h} wks`}
              sub={`${roadmap.estimated_total_hours} hrs @ 10 hrs/week`}
            />
          </div>

          {/* React Flow Graph */}
          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-neutral-900">
                  Skill Dependency & Progression Graph
                </h2>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Owned skills (emerald) connect left-to-right to target milestones via prerequisite (blue) and PMI synergy (dashed) edges.
                </p>
              </div>
              <Badge variant="neutral">
                {flowNodes.length} nodes · {flowEdges.length} edges
              </Badge>
            </div>

            <div className="h-[400px] w-full rounded-lg border border-neutral-200 bg-neutral-50 overflow-hidden">
              <ReactFlow
                nodes={flowNodes}
                edges={flowEdges}
                nodeTypes={nodeTypes}
                fitView
                proOptions={{ hideAttribution: true }}
              >
                <Background color="#d4d4d8" gap={20} />
                <Controls />
              </ReactFlow>
            </div>
          </Card>

          {/* What-If Simulator */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
            <Card className="lg:col-span-3 space-y-3">
              <div>
                <h2 className="text-sm font-semibold text-neutral-900">
                  Ranked Skill Gaps — Toggle What-If Simulator
                </h2>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Select missing skills to simulate exact combined salary lift and newly unlocked jobs.
                </p>
              </div>

              <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                {roadmap.skill_gaps_roi.map((item) => {
                  const checked = selectedWhatIf.includes(item.skill);
                  return (
                    <button
                      key={item.skill}
                      onClick={() => toggleSkill(item.skill)}
                      className={`w-full rounded-lg border p-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                        checked
                          ? "border-blue-600 bg-blue-50/50"
                          : "border-neutral-200 bg-white hover:bg-neutral-50"
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        {checked ? (
                          <CheckSquare className="h-4 w-4 text-blue-600 mt-0.5 shrink-0" />
                        ) : (
                          <Square className="h-4 w-4 text-neutral-400 mt-0.5 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-semibold text-neutral-900">
                              {item.skill}
                            </span>
                            <Badge variant="neutral">{item.priority}</Badge>
                            <span className="text-[10px] text-neutral-500">
                              {item.prevalence_pct}% of roles · ~{item.estimated_hours}h
                            </span>
                          </div>
                          {item.prerequisites.length > 0 && (
                            <p className="text-[10px] text-neutral-500 mt-0.5">
                              Prerequisites: {item.prerequisites.join(", ")}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs font-mono font-semibold text-emerald-700">
                          {item.salary_delta_usd >= 0
                            ? `+${formatUSD(item.salary_delta_usd)}`
                            : formatUSD(item.salary_delta_usd)}
                        </p>
                        <p className="text-[10px] font-mono text-blue-600">
                          +{item.jobs_unlocked_pct}% jobs
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </Card>

            <Card className="lg:col-span-2 flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">
                    Counterfactual Simulator
                  </span>
                  {simulating && <span className="text-[10px] text-neutral-500">Running...</span>}
                </div>
                <h3 className="text-base font-semibold text-neutral-900 mt-1">
                  Adding {selectedWhatIf.length} skill{selectedWhatIf.length === 1 ? "" : "s"}
                </h3>

                {selectedWhatIf.length === 0 ? (
                  <p className="text-xs text-neutral-500 mt-4">
                    Select one or more skills on the left to compute their projected ROI.
                  </p>
                ) : simulation ? (
                  <div className="mt-4 space-y-4">
                    <div className="flex flex-wrap gap-1.5">
                      {simulation.added_skills.map((s) => (
                        <Badge key={s} variant="primary">+ {s}</Badge>
                      ))}
                    </div>

                    <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-4 space-y-2.5">
                      <div className="flex justify-between items-baseline">
                        <span className="text-xs text-neutral-600">Baseline Salary</span>
                        <span className="text-sm font-mono text-neutral-700">
                          {formatUSD(simulation.baseline.salary_mid)}
                        </span>
                      </div>
                      <div className="flex justify-between items-baseline">
                        <span className="text-xs text-neutral-600">Simulated Salary</span>
                        <span className="text-xl font-mono font-semibold text-neutral-900">
                          {formatUSD(simulation.simulated.salary_mid)}
                        </span>
                      </div>
                      <div className="pt-2 border-t border-neutral-200 flex justify-between items-center">
                        <span className="text-xs font-medium text-neutral-700">Annual Lift</span>
                        <span className="text-base font-mono font-semibold text-emerald-700">
                          {simulation.delta.salary_delta_usd >= 0 ? "+" : ""}
                          {formatUSD(simulation.delta.salary_delta_usd)}/yr
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-3">
                        <p className="text-[10px] text-neutral-500">New Readiness</p>
                        <p className="text-lg font-mono font-semibold text-neutral-900 mt-0.5">
                          {simulation.simulated.readiness_pct}%
                        </p>
                        <p className="text-[11px] font-mono text-emerald-700">
                          +{simulation.delta.readiness_delta_pct}%
                        </p>
                      </div>
                      <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-3">
                        <p className="text-[10px] text-neutral-500">Jobs Unlocked</p>
                        <p className="text-lg font-mono font-semibold text-blue-600 mt-0.5">
                          +{simulation.delta.jobs_unlocked_count}
                        </p>
                        <p className="text-[11px] font-mono text-neutral-500">
                          +{simulation.delta.jobs_unlocked_pct}% of roles
                        </p>
                      </div>
                    </div>

                    <p className="text-[11px] text-neutral-500">
                      Estimated study time:{" "}
                      <span className="font-mono font-semibold text-neutral-900">
                        {simulation.estimated_learning_hours}h
                      </span>{" "}
                      (~{Math.max(1, Math.round(simulation.estimated_learning_hours / 10))} weeks @ 10h/wk).
                    </p>
                  </div>
                ) : null}
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
