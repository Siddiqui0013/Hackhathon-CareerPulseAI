"use client";

import { useEffect, useRef, useState } from "react";
import { Bot, Send, User, Wrench } from "lucide-react";
import { api, formatUSD, type AdvisorToolTrace } from "@/lib/api";
import { useActiveProfile } from "@/context/ProfileContext";
import { Badge, BTN_PRIMARY, PageHeader } from "@/components/ui";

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
  "Search the top 5 matching jobs for my profile right now and list common missing skills.",
  "Which tech skills are Emerging fastest over the next 6 months according to the forecast?",
  "Draft a salary negotiation script using my LightGBM market value and SHAP drivers.",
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
        "Welcome to CareerPulse AI Advisor. I can query your LightGBM + SHAP salary model, 4,542 pgvector jobs, counterfactual Skill ROI simulator, and Holt-Winters skill forecasts.\n\nSelect a quick prompt below or ask any question.",
    },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSessionId(`sess-${Math.random().toString(36).slice(2, 10)}`);
    api.advisorStatus().then(setEngineInfo).catch(() => {});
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
        history: nextHistory.slice(-8).map((m) => ({ role: m.role, content: m.content })),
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
      <div className="shrink-0">
        <PageHeader
          moduleNum="05"
          title="AI Career Advisor"
          subtitle={
            profile
              ? `Grounded in ${profile.name}'s profile (${formatUSD(profile.predicted_salary_mid)}/yr) with live ML tool execution.`
              : "RAG + tool-calling career coach grounded in live ML models."
          }
          actions={
            engineInfo ? (
              <Badge variant="neutral">
                Groq: {engineInfo.primary_model} · Fallback: Ollama
              </Badge>
            ) : undefined
          }
        />
      </div>

      {/* Modes */}
      <div className="flex flex-wrap gap-1.5 shrink-0">
        {MODES.map((m) => (
          <button
            key={m.id}
            onClick={() => setMode(m.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
              mode === m.id
                ? "border-blue-600 bg-blue-600 text-white"
                : "border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50 hover:text-neutral-900"
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Chat Stream */}
      <div className="flex-1 overflow-y-auto rounded-xl border border-neutral-200 bg-white p-4 space-y-4">
        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`flex gap-3 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
          >
            {msg.role === "assistant" && (
              <div className="h-8 w-8 rounded-lg bg-neutral-100 border border-neutral-200 flex items-center justify-center shrink-0 mt-0.5">
                <Bot className="h-4 w-4 text-neutral-700" />
              </div>
            )}

            <div
              className={`max-w-[82%] rounded-xl px-4 py-3 space-y-2 ${
                msg.role === "user"
                  ? "bg-blue-600 text-white"
                  : "bg-neutral-50 border border-neutral-200 text-neutral-800"
              }`}
            >
              {msg.tool_calls && msg.tool_calls.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pb-2 border-b border-neutral-200">
                  {msg.tool_calls.map((tc, tIdx) => (
                    <Badge key={tIdx} variant="secondary">
                      <Wrench className="h-2.5 w-2.5" />
                      {tc.summary}
                    </Badge>
                  ))}
                </div>
              )}

              <div className="text-xs md:text-sm leading-relaxed whitespace-pre-wrap">
                {msg.content}
              </div>

              {msg.provider && (
                <p className="pt-1 text-[10px] font-mono text-neutral-500">
                  {msg.provider} · {msg.model}
                </p>
              )}
            </div>

            {msg.role === "user" && (
              <div className="h-8 w-8 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0 mt-0.5">
                <User className="h-4 w-4 text-blue-600" />
              </div>
            )}
          </div>
        ))}

        {sending && (
          <div className="flex items-center gap-2 text-xs text-neutral-500 pl-11">
            <span className="h-2 w-2 rounded-full bg-blue-600 animate-pulse" />
            Querying live ML tools...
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
            className="text-[11px] rounded-full border border-neutral-200 bg-white hover:border-blue-400 hover:text-blue-700 text-neutral-600 px-3 py-1 transition-colors cursor-pointer truncate max-w-[320px] disabled:opacity-40"
          >
            {qp}
          </button>
        ))}
      </div>

      {/* Input */}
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
          placeholder="Ask about salary ROI, job matches, skill forecasts, interview prep..."
          className="flex-1 rounded-xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-blue-600 focus:outline-none"
        />
        <button type="submit" disabled={sending || !input.trim()} className={`${BTN_PRIMARY} px-5 rounded-xl text-sm`}>
          <Send className="h-4 w-4" /> Send
        </button>
      </form>
    </div>
  );
}
