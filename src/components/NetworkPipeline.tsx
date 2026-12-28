"use client";

import { useEffect, useRef } from "react";
import { ArrowRight, CheckCircle2, Clock, Loader2, ShieldAlert, Terminal } from "lucide-react";

import type { AgentProfile } from "@/types/mesh";

export type StepState = "idle" | "working" | "done" | "error";

export interface LiveLogEntry {
  id: string;
  time: string;
  actor: string;
  text: string;
  tone: "info" | "success" | "warn" | "error";
}

export interface ChatMessage {
  id: string;
  sender: string;
  role: string;
  text: string;
  tone: "scout" | "system" | "analyst" | "verifier" | "error";
}

interface NetworkPipelineProps {
  agents: AgentProfile[];
  pickedAnalystId: string;
  killSwitch: boolean;
  stepStates: [StepState, StepState, StepState];
  rewardFlash: boolean;
  chatMessages: ChatMessage[];
  liveLogs: LiveLogEntry[];
  onClearLogs: () => void;
}

const LOG_DOT: Record<LiveLogEntry["tone"], string> = {
  info: "bg-blue-500",
  success: "bg-emerald-500",
  warn: "bg-amber-500",
  error: "bg-rose-500",
};

const CHAT_STYLE: Record<ChatMessage["tone"], string> = {
  scout: "border-blue-200 bg-blue-50/80 dark:border-blue-500/30 dark:bg-blue-950/30",
  system: "border-slate-200 bg-slate-50 dark:border-slate-700/80 dark:bg-slate-800/50",
  analyst: "border-indigo-200 bg-indigo-50/80 dark:border-indigo-500/30 dark:bg-indigo-950/30",
  verifier: "border-emerald-200 bg-emerald-50/80 dark:border-emerald-500/30 dark:bg-emerald-950/30",
  error: "border-rose-200 bg-rose-50/80 dark:border-rose-500/40 dark:bg-rose-950/30",
};

function StatusBadge({
  state,
  killSwitch,
  agentPaused,
}: {
  state: StepState;
  killSwitch: boolean;
  agentPaused: boolean;
}) {
  if (killSwitch || agentPaused) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
        <ShieldAlert className="h-3 w-3" /> Paused
      </span>
    );
  }
  if (state === "working") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 dark:bg-blue-500/20 dark:text-blue-300">
        <Loader2 className="h-3 w-3 animate-spin" /> Working
      </span>
    );
  }
  if (state === "done") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
        <CheckCircle2 className="h-3 w-3" /> Done
      </span>
    );
  }
  if (state === "error") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
        <ShieldAlert className="h-3 w-3" /> Blocked
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-400">
      <Clock className="h-3 w-3" /> Waiting
    </span>
  );
}

function StepCard({
  stepNumber,
  agent,
  friendlyRole,
  doesText,
  useCaseText,
  state,
  killSwitch,
  showReward,
  accent,
}: {
  stepNumber: string;
  agent: AgentProfile | undefined;
  friendlyRole: string;
  doesText: string;
  useCaseText: string;
  state: StepState;
  killSwitch: boolean;
  showReward: boolean;
  accent: string;
}) {
  const trust = agent ? Math.max(0, Math.min(100, agent.trust_score)) : 0;
  const agentPaused = agent?.status === "killed" || agent?.status === "suspended";
  const borderClass =
    killSwitch || agentPaused
      ? "border-amber-300 dark:border-amber-500/40"
      : state === "working"
      ? "border-blue-500 shadow-md shadow-blue-500/10"
      : state === "done"
      ? "border-emerald-400 dark:border-emerald-500/60"
      : state === "error"
      ? "border-rose-400 dark:border-rose-500/60"
      : "border-slate-200 dark:border-slate-800";

  return (
    <div
      className={`relative flex flex-1 flex-col justify-between rounded-2xl border bg-white p-4 shadow-sm transition-all duration-300 dark:bg-slate-900/80 ${borderClass}`}
    >
      {showReward && (
        <span className="badge-pop absolute -top-3 right-3 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 shadow-sm dark:border-emerald-400/50 dark:bg-emerald-950 dark:text-emerald-300">
          +4 trust
        </span>
      )}

      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
            Step {stepNumber}
          </span>
          <StatusBadge state={state} killSwitch={killSwitch} agentPaused={agentPaused} />
        </div>

        <div className="text-base font-bold text-slate-900 dark:text-white">
          {agent?.name ?? "Unavailable"}
        </div>
        <div className="text-xs font-medium text-blue-600 dark:text-blue-400">{friendlyRole}</div>

        <div className="mt-2.5 space-y-1 text-[11px] leading-snug text-slate-600 dark:text-slate-400">
          <p>
            <strong className="text-slate-800 dark:text-slate-200">Does:</strong> {doesText}
          </p>
          <p>
            <strong className="text-slate-800 dark:text-slate-200">Use case:</strong> {useCaseText}
          </p>
        </div>
      </div>

      <div className="mt-4">
        <div className="mb-1 flex items-center justify-between text-[11px]">
          <span className="text-slate-500 dark:text-slate-400">Trust</span>
          <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
            {trust.toFixed(0)} / 100
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{ width: `${trust}%`, backgroundColor: accent }}
          />
        </div>
      </div>
    </div>
  );
}

export default function NetworkPipeline({
  agents,
  pickedAnalystId,
  killSwitch,
  stepStates,
  rewardFlash,
  chatMessages,
  liveLogs,
  onClearLogs,
}: NetworkPipelineProps) {
  const logEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [liveLogs.length]);

  const scout = agents.find((a) => a.id === "scout-alpha");
  const analyst =
    agents.find((a) => a.id === pickedAnalystId) ?? agents.find((a) => a.id === "analyst-nova");
  const verifier = agents.find((a) => a.id === "verifier-prime");
  const backup = agents.find((a) => a.id === "analyst-backup");
  const rogue = agents.find((a) => a.id === "rogue-draft");

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      {/* LEFT (65%): 3-Card Pipeline + Agent Conversation */}
      <div className="space-y-4 lg:col-span-8">
        <div
          data-tour="pipeline"
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 dark:border-slate-800 dark:bg-slate-900/60"
        >
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-slate-900 sm:text-base dark:text-white">
              How the Team Works Together
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Each job moves left to right. Best available writer is picked automatically.
            </p>
          </div>

          <div className="flex flex-col items-stretch gap-3 md:flex-row md:items-stretch">
            <StepCard
              stepNumber="1"
              agent={scout}
              friendlyRole="Fact Gatherer"
              doesText="Pulls trusted source facts and records their fingerprints."
              useCaseText="Research lookup & citation prep."
              state={stepStates[0]}
              killSwitch={killSwitch}
              showReward={rewardFlash}
              accent="#2563eb"
            />
            <div className="flex items-center justify-center text-slate-400">
              <ArrowRight className="h-5 w-5 rotate-90 md:rotate-0" />
            </div>
            <StepCard
              stepNumber="2"
              agent={analyst}
              friendlyRole="Summary Writer"
              doesText="Turns raw facts into a clear 3-point cited summary."
              useCaseText="Briefs, study notes & digests."
              state={stepStates[1]}
              killSwitch={killSwitch}
              showReward={rewardFlash}
              accent="#4f46e5"
            />
            <div className="flex items-center justify-center text-slate-400">
              <ArrowRight className="h-5 w-5 rotate-90 md:rotate-0" />
            </div>
            <StepCard
              stepNumber="3"
              agent={verifier}
              friendlyRole="Fact Checker"
              doesText="Checks every claim against original sources before approving."
              useCaseText="Catching errors & fake numbers."
              state={stepStates[2]}
              killSwitch={killSwitch}
              showReward={rewardFlash}
              accent="#059669"
            />
          </div>

          {/* Secondary agents strip */}
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            <span>
              <strong className="text-slate-800 dark:text-slate-200">Backup writer:</strong>{" "}
              {backup?.name ?? "Analyst-Vega"} ({backup ? backup.trust_score.toFixed(0) : "—"}/100) — steps in if Nova is paused
            </span>
            <span className="hidden text-slate-300 sm:inline dark:text-slate-700">|</span>
            <span>
              <strong className="text-orange-700 dark:text-orange-300">Test attacker:</strong>{" "}
              {rogue?.name ?? "Rogue-Draft"} ({rogue ? rogue.trust_score.toFixed(0) : "—"}/100) — used in Security Tests
            </span>
          </div>
        </div>

        {/* Option B: Live Agent Conversation */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 dark:border-slate-800 dark:bg-slate-900/60">
          <div className="mb-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Agent Conversation
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Plain-English updates from each agent as it completes its step.
            </p>
          </div>

          {chatMessages.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-400">
              Click <strong className="text-blue-600 dark:text-blue-400">Run Task</strong> to start.
            </div>
          ) : (
            <div className="space-y-2.5">
              {chatMessages.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-xl border px-3.5 py-2.5 text-xs transition-all duration-300 ${CHAT_STYLE[m.tone]}`}
                >
                  <div className="mb-0.5 flex items-center gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white">{m.sender}</span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">{m.role}</span>
                  </div>
                  <p className="leading-relaxed text-slate-700 dark:text-slate-200">{m.text}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* RIGHT (35%): Live Logs Panel */}
      <aside
        data-tour="live-logs"
        className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-4 dark:border-slate-800 dark:bg-slate-900/60"
      >
        <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-200 pb-2.5 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-blue-600 dark:text-emerald-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Live Logs</h3>
          </div>
          {liveLogs.length > 0 && (
            <button
              onClick={onClearLogs}
              className="rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              Clear
            </button>
          )}
        </div>

        <div className="max-h-[420px] flex-1 space-y-2 overflow-y-auto pr-1 text-xs lg:max-h-[520px]">
          {liveLogs.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400 dark:text-slate-500">
              Live events appear here.
            </div>
          ) : (
            liveLogs.map((entry) => (
              <div
                key={entry.id}
                className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/60"
              >
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${LOG_DOT[entry.tone]}`} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-semibold text-slate-900 dark:text-slate-100">
                      {entry.actor}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-slate-400">
                      {entry.time}
                    </span>
                  </div>
                  <p className="mt-0.5 leading-snug text-slate-600 dark:text-slate-400">
                    {entry.text}
                  </p>
                </div>
              </div>
            ))
          )}
          <div ref={logEndRef} />
        </div>
      </aside>
    </div>
  );
}
