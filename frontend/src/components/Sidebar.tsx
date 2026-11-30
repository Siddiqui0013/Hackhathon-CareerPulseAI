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
    <aside className="w-64 shrink-0 border-r border-neutral-200 bg-white flex flex-col">
      <div className="px-5 py-5 border-b border-neutral-200">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-blue-600 flex items-center justify-center">
            <Activity className="h-4 w-4 text-white" />
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight text-neutral-900">
              CareerPulse AI
            </p>
            <p className="text-[11px] text-neutral-500">
              Career Intelligence
            </p>
          </div>
        </Link>
      </div>

      {/* Active Profile Summary */}
      <div className="px-3 pt-4">
        <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-500">
              Active Profile
            </span>
            {profile && (
              <span className="text-[10px] font-mono text-emerald-700 font-medium">
                {profile.parsed_skills.length} skills
              </span>
            )}
          </div>
          {profile ? (
            <div className="mt-1.5">
              <p className="text-xs font-semibold text-neutral-900 truncate">
                {profile.name}
              </p>
              <p className="text-[11px] text-neutral-500 truncate">
                {profile.seniority} · {profile.target_role}
              </p>
              <p className="text-xs font-mono font-semibold text-emerald-700 mt-1">
                {formatUSD(profile.predicted_salary_mid)}/yr
              </p>
            </div>
          ) : (
            <div className="mt-1.5 space-y-2">
              <p className="text-[11px] text-neutral-500 leading-snug">
                No resume loaded yet.
              </p>
              <button
                onClick={() => loadDemoPersona("fullstack-mid")}
                disabled={loadingDemo}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-2.5 py-1.5 text-[11px] font-medium text-white transition-colors cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="h-3 w-3" />
                {loadingDemo ? "Loading..." : "Load Demo Profile"}
              </button>
            </div>
          )}
        </div>
      </div>

      <nav className="flex-1 p-3 space-y-0.5">
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                active
                  ? "bg-blue-50 text-blue-700"
                  : "text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className={`h-4 w-4 ${active ? "text-blue-600" : "text-neutral-400"}`} />
                {item.label}
              </span>
              {item.badge && (
                <span
                  className={`text-[10px] font-mono ${
                    active ? "text-blue-600 font-semibold" : "text-neutral-400"
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-neutral-200">
        <p className="text-[11px] font-medium text-neutral-700">Free AI/ML Stack</p>
        <p className="text-[11px] text-neutral-500 mt-0.5 leading-relaxed">
          Supabase pgvector · FastEmbed · LightGBM + SHAP · Groq + Ollama
        </p>
      </div>
    </aside>
  );
}
