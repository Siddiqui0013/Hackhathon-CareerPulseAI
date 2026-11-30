"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Bot,
  Briefcase,
  Compass,
  FlaskConical,
  LayoutDashboard,
  Map,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { useActiveProfile } from "@/context/ProfileContext";
import { formatUSD } from "@/lib/api";

const NAV_ITEMS = [
  { href: "/", label: "Overview", badge: null, icon: LayoutDashboard },
  { href: "/profile", label: "Profile Intelligence", badge: "01", icon: UserCheck },
  { href: "/market", label: "Market Intelligence", badge: "02", icon: Compass },
  { href: "/matches", label: "Job Matching", badge: "03", icon: Briefcase },
  { href: "/roadmap", label: "Skill Roadmap", badge: "04", icon: Map },
  { href: "/advisor", label: "AI Career Advisor", badge: "05", icon: Bot },
  { href: "/ml-lab", label: "ML Evaluation Lab", badge: "06", icon: FlaskConical },
];

export function Sidebar() {
  const pathname = usePathname();
  const { profile, loadingDemo, loadDemoPersona } = useActiveProfile();

  return (
    <aside className="w-64 shrink-0 border-r border-slate-800/80 bg-slate-950/95 flex flex-col">
      <div className="px-5 py-5 border-b border-slate-800/80">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-indigo-500 via-violet-500 to-cyan-400 flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <Activity className="h-5 w-5 text-white" />
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight text-white">
              CareerPulse AI
            </p>
            <p className="text-[11px] text-slate-400">
              Career & Market Intelligence
            </p>
          </div>
        </Link>
      </div>

      {/* Active Candidate Snapshot */}
      <div className="px-3 pt-3">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              Active Profile
            </span>
            {profile && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-medium">
                {profile.parsed_skills.length} skills
              </span>
            )}
          </div>
          {profile ? (
            <div className="mt-1.5">
              <p className="text-xs font-semibold text-white truncate">
                {profile.name}
              </p>
              <p className="text-[11px] text-slate-400 truncate">
                {profile.seniority} · {profile.target_role}
              </p>
              <p className="text-xs font-mono text-cyan-300 mt-1">
                Est. {formatUSD(profile.predicted_salary_mid)}/yr
              </p>
            </div>
          ) : (
            <div className="mt-1.5 space-y-2">
              <p className="text-[11px] text-slate-400 leading-snug">
                No resume loaded yet. Try a demo persona:
              </p>
              <button
                onClick={() => loadDemoPersona("fullstack-mid")}
                disabled={loadingDemo}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-500/30 px-2.5 py-1.5 text-[11px] font-medium text-indigo-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="h-3 w-3" />
                {loadingDemo ? "Analyzing..." : "Quick Load Demo"}
              </button>
            </div>
          )}
        </div>
      </div>

      <nav className="flex-1 p-3 space-y-1">
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                active
                  ? "bg-indigo-500/15 text-indigo-300 border border-indigo-500/30"
                  : "text-slate-400 hover:text-slate-100 hover:bg-slate-900/80 border border-transparent"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4" />
                {item.label}
              </span>
              {item.badge && (
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                    active
                      ? "bg-indigo-500/25 text-indigo-200"
                      : "bg-slate-800/90 text-slate-500"
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800/80">
        <div className="rounded-lg bg-slate-900/80 border border-slate-800 p-3">
          <p className="text-[11px] font-medium text-slate-300">
            100% Free AI/ML Stack
          </p>
          <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
            Supabase pgvector · FastEmbed ONNX · LightGBM + SHAP · Groq + Ollama
          </p>
        </div>
      </div>
    </aside>
  );
}
