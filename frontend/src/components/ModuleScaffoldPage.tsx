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
        className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-indigo-600 transition-colors"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Overview
      </Link>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex items-center gap-3 mb-3">
          <span className="text-xs font-mono px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200">
            MODULE {number}
          </span>
          <span className="text-xs px-2.5 py-1 rounded-md bg-teal-50 text-teal-700 border border-teal-200">
            {phaseTarget}
          </span>
        </div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{title}</h1>
        <p className="text-slate-600 mt-2 text-sm leading-relaxed">{subtitle}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2 text-indigo-700 font-semibold text-sm mb-3">
            <Cpu className="h-4 w-4" />
            AI / ML Techniques Wired Here
          </div>
          <ul className="space-y-2.5">
            {techniques.map((tech) => (
              <li
                key={tech}
                className="flex items-start gap-2 text-sm text-slate-700"
              >
                <Sparkles className="h-3.5 w-3.5 text-teal-600 mt-1 shrink-0" />
                <span>{tech}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2 text-teal-700 font-semibold text-sm mb-3">
            <Layers className="h-4 w-4" />
            Interactive Capabilities
          </div>
          <ul className="space-y-2.5">
            {deliverables.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2 text-sm text-slate-700"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-teal-600 mt-2 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
