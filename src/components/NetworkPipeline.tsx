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
  info: "bg-sky-400",
  success: "bg-emerald-400",
  warn: "bg-amber-400",
  error: "bg-rose-400",
};

const CHAT_STYLE: Record<ChatMessage["tone"], string> = {
  scout: "border-sky-500/30 bg-sky-950/35",
  system: "border-slate-700/80 bg-slate-900/70",
  analyst: "border-indigo-500/30 bg-indigo-950/35",
  verifier: "border-emerald-500/30 bg-emerald-950/35",
  error: "border-rose-500/40 bg-rose-950/35",
};

function StatusBadge({ state, killSwitch }: { state: StepState; killSwitch: boolean }) {
  if (killSwitch) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
        <ShieldAlert className="h-3 w-3" /> Paused
      </span>
    );
  }
  if (state === "working") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-sky-300">
        <Loader2 className="h-3 w-3 animate-spin" /> Working...
      </span>
    );
  }
  if (state === "done") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
        <CheckCircle2 className="h-3 w-3" /> Done
      </span>
    );
  }
  if (state === "error") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-rose-300">
        <ShieldAlert className="h-3 w-3" /> Blocked
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] font-medium text-slate-400">
      <Clock className="h-3 w-3" /> Waiting
    </span>
  );
}

function StepCard({
  stepNumber,
  agent,
  friendlyRole,
  state,
  killSwitch,
  showReward,
  accent,
}: {
  stepNumber: string;
  agent: AgentProfile | undefined;
  friendlyRole: string;
  state: StepState;
  killSwitch: boolean;
  showReward: boolean;
  accent: string;
}) {
  const trust = agent ? Math.max(0, Math.min(100, agent.trust_score)) : 0;
  const borderClass = killSwitch
    ? "border-amber-500/40"
    : state === "working"
    ? "border-sky-400 shadow-lg shadow-sky-500/15"
    : state === "done"
    ? "border-emerald-500/60"
    : state === "error"
    ? "border-rose-500/60"
    : "border-slate-800";

  return (
    <div
      className={`relative flex flex-1 flex-col justify-between rounded-2xl border bg-slate-900/70 p-4 transition-all duration-300 ${borderClass}`}
    >
      {showReward && (
        <span className="badge-pop absolute -top-3 right-3 rounded-full border border-emerald-400/60 bg-emerald-950 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
          +4 trust
        </span>
      )}

      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
            Step {stepNumber}
          </span>
          <StatusBadge state={state} killSwitch={killSwitch} />
        </div>

        <div className="text-base font-bold text-white">{agent?.name ?? "Unavailable"}</div>
        <div className="text-xs text-slate-400">{friendlyRole}</div>
      </div>

      <div className="mt-4">
        <div className="mb-1 flex items-center justify-between text-[11px]">
          <span className="text-slate-400">Trust</span>
          <span className="font-mono font-semibold text-slate-200">{trust.toFixed(0)} / 100</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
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
        {/* Option A: Simple Left-to-Right 3-Card Pipeline */}
        <div className="rounded-2xl border border-slate-800/80 bg-slate-950/75 p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-100 sm:text-base">
                How the Team Works Together
              </h2>
              <p className="text-xs text-slate-400">
                Each job passes through 3 steps left to right. No human picks the writer.
              </p>
            </div>
          </div>

          <div className="flex flex-col items-stretch gap-3 md:flex-row md:items-center">
            <StepCard
              stepNumber="1"
              agent={scout}
              friendlyRole="Gathers verified facts"
              state={stepStates[0]}
              killSwitch={killSwitch}
              showReward={rewardFlash}
              accent="#38bdf8"
            />
            <div className="flex justify-center text-slate-500">
              <ArrowRight className="h-5 w-5 rotate-90 md:rotate-0" />
            </div>
            <StepCard
              stepNumber="2"
              agent={analyst}
              friendlyRole="Writes summary (auto-picked)"
              state={stepStates[1]}
              killSwitch={killSwitch}
              showReward={rewardFlash}
              accent="#818cf8"
            />
            <div className="flex justify-center text-slate-500">
              <ArrowRight className="h-5 w-5 rotate-90 md:rotate-0" />
            </div>
            <StepCard
              stepNumber="3"
              agent={verifier}
              friendlyRole="Checks sources & approves"
              state={stepStates[2]}
              killSwitch={killSwitch}
              showReward={rewardFlash}
              accent="#10b981"
            />
          </div>

          {/* Secondary agents summary strip */}
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl border border-slate-800/70 bg-slate-900/50 px-3 py-2 text-[11px] text-slate-400">
            <span>
              Backup writer:{" "}
              <strong className="text-slate-200">{backup?.name ?? "Analyst-Vega"}</strong>{" "}
              ({backup ? backup.trust_score.toFixed(0) : "—"}/100, {backup?.status === "killed" ? "paused" : "ready"})
            </span>
            <span className="hidden text-slate-700 sm:inline">|</span>
            <span>
              Test attacker:{" "}
              <strong className="text-orange-300">{rogue?.name ?? "Rogue-Draft"}</strong>{" "}
              ({rogue ? rogue.trust_score.toFixed(0) : "—"}/100, {rogue?.status ?? "active"})
            </span>
          </div>
        </div>

        {/* Option B: Live Agent Conversation Bubbles */}
        <div className="rounded-2xl border border-slate-800/80 bg-slate-950/75 p-4 sm:p-5">
          <div className="mb-3">
            <h3 className="text-sm font-semibold text-slate-100">Agent Conversation</h3>
            <p className="text-xs text-slate-400">
              Plain-English updates from each agent as they finish their step.
            </p>
          </div>

          {chatMessages.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/40 px-4 py-6 text-center text-xs text-slate-400">
              Click <strong className="text-emerald-300">Run Team Task</strong> or{" "}
              <strong className="text-sky-300">Run Auto Cycle</strong> above to watch the agents talk here.
            </div>
          ) : (
            <div className="space-y-2.5">
              {chatMessages.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-xl border px-3.5 py-2.5 text-xs transition-all duration-300 ${CHAT_STYLE[m.tone]}`}
                >
                  <div className="mb-0.5 flex items-center gap-2">
                    <span className="font-semibold text-white">{m.sender}</span>
                    <span className="text-[10px] text-slate-400">{m.role}</span>
                  </div>
                  <p className="leading-relaxed text-slate-200">{m.text}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* RIGHT (35%): Live Logs Panel */}
      <aside className="flex flex-col rounded-2xl border border-slate-800/80 bg-slate-950/85 p-4 lg:col-span-4">
        <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-emerald-400" />
            <h3 className="text-sm font-semibold text-slate-100">Live Logs</h3>
          </div>
          {liveLogs.length > 0 && (
            <button
              onClick={onClearLogs}
              className="rounded-lg px-2 py-1 text-[11px] font-medium text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            >
              Clear
            </button>
          )}
        </div>

        <div className="max-h-[420px] flex-1 space-y-2 overflow-y-auto pr-1 text-xs lg:max-h-[480px]">
          {liveLogs.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              Events will appear here in real time as you run tasks or controls.
            </div>
          ) : (
            liveLogs.map((entry) => (
              <div
                key={entry.id}
                className="flex items-start gap-2.5 rounded-xl border border-slate-800/70 bg-slate-900/60 px-3 py-2"
              >
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${LOG_DOT[entry.tone]}`} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-semibold text-slate-100">{entry.actor}</span>
                    <span className="shrink-0 font-mono text-[10px] text-slate-500">
                      {entry.time}
                    </span>
                  </div>
                  <p className="mt-0.5 leading-snug text-slate-400">{entry.text}</p>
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
