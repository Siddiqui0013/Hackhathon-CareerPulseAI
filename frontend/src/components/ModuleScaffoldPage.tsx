import Link from "next/link";
import { ArrowLeft, Cpu, Layers, Sparkles } from "lucide-react";

interface ModuleScaffoldProps {
  number: string;
  title: string;
  subtitle: string;
  phaseTarget: string;
  techniques: string[];
  deliverables: string[];
}

export function ModuleScaffoldPage({
  number,
  title,
  subtitle,
  phaseTarget,
  techniques,
  deliverables,
}: ModuleScaffoldProps) {
  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-indigo-300 transition-colors"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Overview
      </Link>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <div className="flex items-center gap-3 mb-3">
          <span className="text-xs font-mono px-2.5 py-1 rounded-md bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
            MODULE {number}
          </span>
          <span className="text-xs px-2.5 py-1 rounded-md bg-amber-500/10 text-amber-300 border border-amber-500/20">
            Scheduled for {phaseTarget}
          </span>
        </div>
        <h1 className="text-2xl font-bold text-white tracking-tight">{title}</h1>
        <p className="text-slate-400 mt-2 text-sm leading-relaxed">{subtitle}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
          <div className="flex items-center gap-2 text-indigo-300 font-medium text-sm mb-3">
            <Cpu className="h-4 w-4" />
            AI / ML Techniques Wired Here
          </div>
          <ul className="space-y-2.5">
            {techniques.map((tech) => (
              <li
                key={tech}
                className="flex items-start gap-2 text-sm text-slate-300"
              >
                <Sparkles className="h-3.5 w-3.5 text-cyan-400 mt-1 shrink-0" />
                <span>{tech}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
          <div className="flex items-center gap-2 text-emerald-300 font-medium text-sm mb-3">
            <Layers className="h-4 w-4" />
            Interactive Capabilities
          </div>
          <ul className="space-y-2.5">
            {deliverables.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2 text-sm text-slate-300"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 mt-2 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
