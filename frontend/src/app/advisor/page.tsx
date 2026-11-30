"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bot,
  Cpu,
  Send,
  Sparkles,
  User,
  Wrench,
} from "lucide-react";
import { api, formatUSD, type AdvisorToolTrace } from "@/lib/api";
import { useActiveProfile } from "@/context/ProfileContext";

interface ChatMsg {
  role: "user" | "assistant";
  content: string;
  provider?: string;
  model?: string;
  tool_calls?: AdvisorToolTrace[];
}

const MODES = [
  { id: "general", label: "Career Coach" },
  { id: "career_pivot", label: "Career Pivot" },
  { id: "salary_negotiation", label: "Salary Negotiation" },
  { id: "resume_critique", label: "Resume Critique" },
  { id: "mock_interview", label: "Mock Interview" },
];

const QUICK_PROMPTS = [
  "If I learn Kubernetes and RAG (Retrieval-Augmented Generation), how much could my salary increase? Run the ROI tool.",
  "Search the top 5 matching jobs for my profile right now and list the common missing skills.",
  "Which tech skills are Emerging fastest over the next 6 months according to the Holt-Winters forecast?",
  "Give me a data-backed salary negotiation script using my LightGBM market value and SHAP drivers.",
];

export default function AdvisorPage() {
  const { profile } = useActiveProfile();
  const [mode, setMode] = useState("career_pivot");
  const [sessionId, setSessionId] = useState("sess-initial");
  const [engineInfo, setEngineInfo] = useState<{
    primary_model: string;
    primary_configured: boolean;
    fallback_model: string;
    fallback_reachable: boolean;
  } | null>(null);
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: "assistant",
      content:
        "Welcome to **CareerPulse AI Advisor**. I have live tool access to your **LightGBM + SHAP salary model**, **4,542 pgvector jobs**, **Counterfactual Skill ROI simulator**, and **Holt-Winters skill forecasts**.\n\nPick a quick prompt below or ask any career question—I'll call the live ML engines and cite real numbers.",
    },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSessionId(`sess-${Math.random().toString(36).slice(2, 10)}`);
    api.advisorStatus().then(setEngineInfo).catch(() => { });
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async (textToSend?: string) => {
    const q = (textToSend ?? input).trim();
    if (!q || sending) return;
    setInput("");
    const nextHistory = [...messages, { role: "user" as const, content: q }];
    setMessages(nextHistory);
    setSending(true);

    try {
      const ctx = profile
        ? {
          name: profile.name,
          current_title: profile.current_title,
          target_role: profile.target_role,
          seniority: profile.seniority,
          years_exp: profile.years_exp,
          location: profile.location,
          skills: profile.parsed_skills,
          predicted_salary_mid: profile.predicted_salary_mid,
          ats_score: profile.ats_score,
        }
        : {
          name: "Guest Candidate",
          current_title: "Full-Stack Developer",
          target_role: "AI / LLM Engineering",
          seniority: "Mid",
          years_exp: 3,
          location: "Remote (US)",
          skills: ["Python", "TypeScript", "React", "FastAPI", "PostgreSQL", "Docker"],
          predicted_salary_mid: 122000,
          ats_score: 82,
        };

      const res = await api.advisorChat({
        message: q,
        session_id: sessionId,
        mode,
        profile_id: profile?.id || null,
        profile_context: ctx,
        history: nextHistory
          .slice(-8)
          .map((m) => ({ role: m.role, content: m.content })),
      });

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: res.reply,
          provider: res.provider,
          model: res.model,
          tool_calls: res.tool_calls,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: `Error: ${err instanceof Error ? err.message : "Advisor request failed."}`,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto flex flex-col h-[calc(100vh-4rem)] gap-4">
      {/* Header & LLM Engine Status */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <span className="text-xs font-mono text-fuchsia-400">MODULE 05</span>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            AI Career Advisor (RAG + Tool Calling)
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Grounded in {profile ? `${profile.name}'s profile (${formatUSD(profile.predicted_salary_mid)}/yr)` : "default profile"} with live ML tool execution.
          </p>
        </div>
        {engineInfo && (
          <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2 text-[11px]">
            <Cpu className="h-3.5 w-3.5 text-fuchsia-400" />
            <div>
              <p className="text-slate-200 font-mono">
                Primary: Groq ({engineInfo.primary_model})
              </p>
              <p className="text-slate-500 text-[10px]">
                Fallback: Ollama {engineInfo.fallback_model} (
                {engineInfo.fallback_reachable ? "Online" : "Standby"})
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Mode Selector */}
      <div className="flex flex-wrap gap-1.5 shrink-0">
        {MODES.map((m) => (
          <button
            key={m.id}
            onClick={() => setMode(m.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${mode === m.id
              ? "border-fuchsia-500/60 bg-fuchsia-500/15 text-fuchsia-200"
              : "border-slate-800 bg-slate-900/60 text-slate-400 hover:text-slate-200"
              }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Chat Message Stream */}
      <div className="flex-1 overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900/50 p-4 space-y-4">
        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`flex gap-3 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
          >
            {msg.role === "assistant" && (
              <div className="h-8 w-8 rounded-lg bg-fuchsia-500/20 border border-fuchsia-500/30 flex items-center justify-center shrink-0 mt-0.5">
                <Bot className="h-4 w-4 text-fuchsia-300" />
              </div>
            )}

            <div
              className={`max-w-[82%] rounded-2xl px-4 py-3 space-y-2.5 ${msg.role === "user"
                ? "bg-indigo-600 text-white"
                : "bg-slate-950/90 border border-slate-800 text-slate-200"
                }`}
            >
              {/* Live ML Tool Execution Traces */}
              {msg.tool_calls && msg.tool_calls.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pb-2 border-b border-slate-800">
                  {msg.tool_calls.map((tc, tIdx) => (
                    <span
                      key={tIdx}
                      className="inline-flex items-center gap-1 rounded-md bg-cyan-500/10 border border-cyan-500/30 px-2 py-0.5 text-[10px] font-mono text-cyan-300"
                    >
                      <Wrench className="h-2.5 w-2.5" />
                      {tc.summary}
                    </span>
                  ))}
                </div>
              )}

              <div className="text-xs md:text-sm leading-relaxed whitespace-pre-wrap">
                {msg.content}
              </div>

              {msg.provider && (
                <div className="pt-1 text-[10px] font-mono text-slate-500 flex items-center gap-1.5">
                  <Sparkles className="h-2.5 w-2.5 text-fuchsia-400" />
                  Engine: {msg.provider} · {msg.model}
                </div>
              )}
            </div>

            {msg.role === "user" && (
              <div className="h-8 w-8 rounded-lg bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center shrink-0 mt-0.5">
                <User className="h-4 w-4 text-indigo-300" />
              </div>
            )}
          </div>
        ))}

        {sending && (
          <div className="flex items-center gap-2 text-xs text-slate-400 pl-11">
            <span className="h-2 w-2 rounded-full bg-fuchsia-400 animate-pulse" />
            Reasoning & querying live ML tools via Groq...
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-1.5 shrink-0">
        {QUICK_PROMPTS.map((qp, i) => (
          <button
            key={i}
            onClick={() => sendMessage(qp)}
            disabled={sending}
            className="text-[11px] rounded-full border border-slate-800 bg-slate-900/80 hover:border-fuchsia-500/40 hover:text-fuchsia-200 text-slate-400 px-3 py-1 transition-colors cursor-pointer truncate max-w-[320px] disabled:opacity-40"
          >
            {qp}
          </button>
        ))}
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="flex gap-2 shrink-0"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about salary ROI, job matches, skill forecasts, interview prep, or negotiation..."
          className="flex-1 rounded-xl border border-slate-800 bg-slate-950 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-fuchsia-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 disabled:opacity-40 px-5 py-3 text-sm font-semibold text-white transition-colors cursor-pointer"
        >
          <Send className="h-4 w-4" /> Send
        </button>
      </form>
    </div>
  );
}
