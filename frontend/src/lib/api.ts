export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:8000";

// ---------------------------------------------------------------------------
// Shared Types
// ---------------------------------------------------------------------------

export interface HealthResponse {
  status: string;
  app: string;
  environment: string;
  database: {
    configured: boolean;
    connected: boolean;
    pgvector_enabled: boolean;
    message: string;
  };
  llm_router: {
    primary_provider: string;
    primary_model: string;
    primary_configured: boolean;
    fallback_provider: string;
    fallback_model: string;
    fallback_enabled: boolean;
    fallback_reachable: boolean;
  };
  taxonomy: {
    total_skills: number;
    categories: Record<string, number>;
  };
  dataset_ready: boolean;
}

export interface DatasetStatusResponse {
  corpus_ready: boolean;
  corpus_path: string;
  ingestion_summary: {
    total_jobs?: number;
    jobs_with_salary?: number;
    avg_skills_per_job?: number;
    sources?: Record<string, number>;
    role_families?: Record<string, number>;
    top_20_skills?: Record<string, number>;
  };
  ml_artifacts: string[];
}

export interface ShapFactor {
  feature: string;
  raw_feature: string;
  present: boolean;
  impact_usd: number;
  log_shap: number;
}

export interface AtsBreakdown {
  total_score: number;
  word_count: number;
  quantified_metrics_count: number;
  action_verbs_count: number;
  subscores: Record<string, { score: number; max: number }>;
  sections_detected: Record<string, boolean>;
  improvement_tips: string[];
}

export interface CareerProfile {
  id: string;
  name: string;
  current_title: string;
  inferred_role_family?: string;
  target_role: string;
  years_exp: number;
  seniority: string;
  location: string;
  remote_type?: string;
  parsed_skills: string[];
  skill_details?: { name: string; category: string; tier: string }[];
  ats_score: number;
  ats_breakdown: AtsBreakdown;
  base_salary_usd?: number;
  predicted_salary_min: number;
  predicted_salary_mid: number;
  predicted_salary_max: number;
  shap_breakdown: ShapFactor[];
  umap_x: number;
  umap_y: number;
}

export interface DemoPersonaSummary {
  slug: string;
  label: string;
  name: string;
  current_title: string;
  target_role: string;
  seniority: string;
  years_exp: number;
  location: string;
}

export interface MarketOverview {
  kpis: {
    total_jobs_analyzed: number;
    live_api_jobs: number;
    median_tech_salary_usd: number;
    p75_tech_salary_usd: number;
    remote_share_pct: number;
    discovered_clusters: number;
    fastest_growing_skill: string;
    fastest_growing_yoy_pct: number;
  };
  role_benchmarks: {
    role_family: string;
    job_count: number;
    median_salary_usd: number | null;
    p25_salary_usd: number | null;
    p75_salary_usd: number | null;
    remote_pct: number;
  }[];
  seniority_benchmarks: {
    seniority: string;
    job_count: number;
    median_salary_usd: number;
    p25_salary_usd: number;
    p75_salary_usd: number;
  }[];
  top_demand_skills: {
    skill: string;
    job_count: number;
    demand_pct: number;
    median_salary_usd: number | null;
  }[];
  top_paying_skills: {
    skill: string;
    job_count: number;
    median_salary_usd: number;
  }[];
  sources: Record<string, number>;
}

export interface LandscapeData {
  selected_algorithm: string;
  num_clusters: number;
  metrics: Record<string, unknown>;
  clusters: {
    cluster_id: number;
    label: string;
    dominant_role_family: string;
    job_count: number;
    median_salary_usd: number | null;
    top_ctfidf_skills: string[];
    centroid_x: number;
    centroid_y: number;
  }[];
  points: {
    external_id: string;
    title: string;
    company: string;
    role_family: string;
    seniority: string;
    salary_mid: number | null;
    cluster_id: number;
    cluster_label: string;
    x: number;
    y: number;
  }[];
}

export interface SkillTrendItem {
  skill: string;
  total_mentions: number;
  current_share_pct: number;
  projected_6m_share_pct: number;
  yoy_growth_pct: number;
  annual_slope_pp: number;
  momentum: "Emerging" | "Rising" | "Stable" | "Cooling";
  history: { month: string; share_pct: number }[];
  forecast: { month: string; share_pct: number; ci_low: number; ci_high: number }[];
}

export interface SkillTrendsResponse {
  months_analyzed: number;
  horizon_months: number;
  momentum_distribution: Record<string, number>;
  evaluation: Record<string, number | string>;
  total_matched: number;
  skills: SkillTrendItem[];
}

export interface JobMatchItem {
  external_id: string;
  source: string;
  title: string;
  company: string;
  role_family: string;
  location: string;
  remote_type: string;
  seniority: string;
  salary_min: number | null;
  salary_max: number | null;
  salary_mid: number | null;
  posted_at: string;
  url: string | null;
  cluster_label: string | null;
  match_score: number;
  score_breakdown: {
    semantic: number;
    skill_overlap: number;
    seniority_fit: number;
    preference_fit: number;
    raw_cosine: number;
  };
  matched_skills: string[];
  missing_skills: string[];
  explanation: string;
}

export interface JobMatchResponse {
  retrieval_engine: string;
  total_candidates_scored: number;
  matches: JobMatchItem[];
}

export interface SkillRoiItem {
  skill: string;
  priority: string;
  category: string;
  tier: string;
  prevalence_pct: number;
  estimated_hours: number;
  prerequisites: string[];
  salary_delta_usd: number;
  jobs_unlocked_count: number;
  jobs_unlocked_pct: number;
  roi_score: number;
  momentum: string;
  yoy_growth_pct: number;
  pagerank: number;
}

export interface RoadmapResponse {
  id: string;
  target_role: string;
  role_median_salary_usd: number | null;
  readiness_score: number;
  estimated_total_hours: number;
  estimated_weeks_at_10h: number;
  matched_skills: { skill: string; prevalence_pct: number; priority: string }[];
  skill_gaps_roi: SkillRoiItem[];
  top_4_combined_projection: {
    salary_delta_usd: number;
    readiness_delta_pct: number;
    jobs_unlocked_count: number;
    jobs_unlocked_pct: number;
  };
  graph_nodes: {
    id: string;
    position: { x: number; y: number };
    data: {
      label: string;
      status: "owned" | "gap";
      stage: number;
      stage_label: string;
      category: string;
      tier: string;
      estimated_hours: number;
      salary_delta_usd: number;
      jobs_unlocked_pct: number;
      momentum: string;
      priority: string;
    };
  }[];
  graph_edges: {
    id: string;
    source: string;
    target: string;
    edge_type: string;
    animated: boolean;
    label: string;
  }[];
  available_roles: string[];
}

export interface WhatIfSimulationResponse {
  target_role: string;
  added_skills: string[];
  estimated_learning_hours: number;
  baseline: {
    salary_mid: number;
    salary_min: number;
    salary_max: number;
    readiness_pct: number;
    qualified_jobs: number;
    qualified_jobs_pct: number;
  };
  simulated: {
    salary_mid: number;
    salary_min: number;
    salary_max: number;
    readiness_pct: number;
    qualified_jobs: number;
    qualified_jobs_pct: number;
    shap_breakdown: ShapFactor[];
  };
  delta: {
    salary_delta_usd: number;
    readiness_delta_pct: number;
    jobs_unlocked_count: number;
    jobs_unlocked_pct: number;
  };
}

export interface AdvisorToolTrace {
  tool: string;
  summary: string;
  output_preview?: unknown;
}

export interface AdvisorChatResponse {
  session_id: string;
  mode: string;
  reply: string;
  provider: string;
  model: string;
  tool_calls: AdvisorToolTrace[];
}

// ---------------------------------------------------------------------------
// API Helpers
// ---------------------------------------------------------------------------

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    cache: "no-store",
  });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.detail) detail = String(body.detail);
    } catch {
      // ignore
    }
    throw new Error(detail);
  }
  return (await res.json()) as T;
}

export async function fetchHealth(): Promise<HealthResponse | null> {
  try {
    return await apiFetch<HealthResponse>("/health");
  } catch {
    return null;
  }
}

export async function fetchDatasetStatus(): Promise<DatasetStatusResponse | null> {
  try {
    return await apiFetch<DatasetStatusResponse>("/api/dataset/status");
  } catch {
    return null;
  }
}

export const api = {
  // 01. Profile
  listDemos: () => apiFetch<{ demos: DemoPersonaSummary[] }>("/api/profile/demos"),
  loadDemo: (slug: string) =>
    apiFetch<CareerProfile>(`/api/profile/load-demo/${slug}`, { method: "POST" }),
  analyzeProfile: (payload: Record<string, unknown>) =>
    apiFetch<CareerProfile>("/api/profile/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  uploadResume: (formData: FormData) =>
    apiFetch<CareerProfile>("/api/profile/upload-resume", {
      method: "POST",
      body: formData,
    }),
  predictSalary: (payload: {
    skills: string[];
    role_family: string;
    seniority: string;
    location: string;
    remote_type: string;
  }) =>
    apiFetch<{
      base_salary_usd: number;
      predicted_salary_min: number;
      predicted_salary_mid: number;
      predicted_salary_max: number;
      shap_breakdown: ShapFactor[];
    }>("/api/profile/predict-salary", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  // Taxonomy
  getTaxonomy: () =>
    apiFetch<{
      summary: { total_skills: number; categories: Record<string, number> };
      skills: { canonical_name: string; category: string; tier: string }[];
    }>("/api/taxonomy"),

  // 02. Market
  getMarketOverview: () => apiFetch<MarketOverview>("/api/market/overview"),
  getLandscape: (params?: { role_family?: string; seniority?: string }) => {
    const qs = new URLSearchParams();
    if (params?.role_family) qs.set("role_family", params.role_family);
    if (params?.seniority) qs.set("seniority", params.seniority);
    const q = qs.toString();
    return apiFetch<LandscapeData>(`/api/market/landscape${q ? `?${q}` : ""}`);
  },
  getSkillTrends: (params?: { momentum?: string; search?: string; limit?: number }) => {
    const qs = new URLSearchParams();
    if (params?.momentum) qs.set("momentum", params.momentum);
    if (params?.search) qs.set("search", params.search);
    if (params?.limit) qs.set("limit", String(params.limit));
    const q = qs.toString();
    return apiFetch<SkillTrendsResponse>(`/api/market/trends${q ? `?${q}` : ""}`);
  },

  // 03. Jobs
  matchJobs: (payload: {
    skills: string[];
    target_role?: string;
    seniority?: string;
    remote_preference?: string;
    min_salary?: number;
    role_family_filter?: string;
    query_text?: string;
    limit?: number;
  }) =>
    apiFetch<JobMatchResponse>("/api/jobs/match", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  // 04. Roadmap
  listTargetRoles: () =>
    apiFetch<{
      roles: {
        role_family: string;
        job_count: number;
        median_salary_usd: number | null;
        avg_skills_required: number;
      }[];
    }>("/api/roadmap/roles"),
  generateRoadmap: (payload: {
    current_skills: string[];
    target_role: string;
    seniority: string;
    location: string;
    remote_type?: string;
    profile_id?: string | null;
    persist?: boolean;
  }) =>
    apiFetch<RoadmapResponse>("/api/roadmap/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  simulateSkills: (payload: {
    current_skills: string[];
    skills_to_add: string[];
    target_role: string;
    seniority: string;
    location: string;
  }) =>
    apiFetch<WhatIfSimulationResponse>("/api/roadmap/simulate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  // 05. Advisor
  advisorStatus: () =>
    apiFetch<{
      primary_provider: string;
      primary_model: string;
      primary_configured: boolean;
      fallback_provider: string;
      fallback_model: string;
      fallback_reachable: boolean;
    }>("/api/advisor/status"),
  advisorChat: (payload: {
    message: string;
    session_id?: string;
    mode: string;
    profile_id?: string | null;
    profile_context: Record<string, unknown>;
    history: { role: string; content: string }[];
  }) =>
    apiFetch<AdvisorChatResponse>("/api/advisor/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  // 06. ML Lab
  getMlLabReport: () => apiFetch<Record<string, unknown>>("/api/ml-lab/report"),
};

export function formatUSD(val: number | null | undefined): string {
  if (val == null || Number.isNaN(val)) return "—";
  return `$${Math.round(val).toLocaleString()}`;
}
