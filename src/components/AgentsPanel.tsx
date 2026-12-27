"use client";

import { useState } from "react";
import { Info, KeyRound, PauseCircle, PlayCircle, ShieldAlert } from "lucide-react";

import { setAgentStatus } from "@/lib/api";
import type { AgentProfile, TrustEvent } from "@/types/mesh";

interface AgentsPanelProps {
  agents: AgentProfile[];
  trustEvents: TrustEvent[];
  onRefresh: () => Promise<void>;
}

const ROLE_META: Record<string, { label: string; desc: string }> = {
  "scout-alpha": {
    label: "Fact Gatherer",
    desc: "Pulls verified source documents and locks their fingerprints.",
  },
  "analyst-nova": {
    label: "Summary Writer",
    desc: "Primary writer — turns gathered facts into a cited 3-point summary.",
  },
  "analyst-backup": {
    label: "Backup Writer",
    desc: "Automatically steps in if Analyst-Nova is paused or offline.",
  },
  "verifier-prime": {
    label: "Fact Checker",
    desc: "Audits every claim against original sources before approving.",
  },
  "rogue-draft": {
    label: "Untrusted Test Agent",
    desc: "Used in Security Tests to simulate impersonation and bad work.",
  },
};

const EVENT_LABELS: Record<string, string> = {
  task_verified: "Task Verified",
  bad_work: "Bad Work Rejected",
  impersonation: "Impersonation Blocked",
  fake_review: "Fake Review Blocked",
};

const SCOPE_LABELS: Record<string, string> = {
  "read:corpus": "Read Sources",
  "discover:peers": "Find Peers",
  "draft:brief": "Write Summary",
  "read:evidence": "Read Evidence",
  "issue:verdict": "Check Facts",
  "sign:receipt": "Issue Receipts",
  "slash:trust": "Adjust Trust",
};

function ringColor(agent: AgentProfile) {
  if (agent.status === "killed") return "#f59e0b";
  if (agent.status === "suspended" || agent.trust_score < 30) return "#ef4444";
  if (agent.id === "rogue-draft") return "#f97316";
  if (agent.trust_score >= 80) return "#10b981";
  return "#3b82f6";
}

function TrustRing({ agent }: { agent: AgentProfile }) {
  const r = 22;
  const circ = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, agent.trust_score));
  const offset = circ - (pct / 100) * circ;
  const color = ringColor(agent);

  return (
    <div className="relative h-14 w-14 shrink-0">
      <svg viewBox="0 0 56 56" className="h-full w-full -rotate-90">
        <circle cx="28" cy="28" r={r} fill="none" stroke="#1e293b" strokeWidth="5" />
        <circle
          cx="28"
          cy="28"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          className="transition-all duration-700"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono text-xs font-bold text-white">{pct.toFixed(0)}</span>
        <span className="text-[8px] uppercase text-slate-400">trust</span>
      </div>
    </div>
  );
}

export default function AgentsPanel({ agents, trustEvents, onRefresh }: AgentsPanelProps) {
  const [busyId, setBusyId] = useState<string | null>(null);

  const mainAgents = agents.filter((a) => !a.is_sybil);
  const sybilBots = agents.filter((a) => a.is_sybil);
  const recentDeltas = [...trustEvents].reverse().slice(-14);

  async function toggleAgent(agent: AgentProfile) {
    setBusyId(agent.id);
    try {
      const next = agent.status === "killed" ? "active" : "killed";
      await setAgentStatus(agent.id, next);
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Why Pause Agent Exists — Tip Banner */}
      <div className="flex items-start gap-3 rounded-2xl border border-blue-500/30 bg-blue-950/30 p-4 text-xs">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />
        <p className="leading-relaxed text-blue-100">
          <strong className="text-white">Human Control Tip:</strong> Try clicking{" "}
          <strong>Pause Agent</strong> on <strong>Analyst-Nova</strong>, then go back to{" "}
          <strong>Network</strong> and run a task — <strong>Scout-Alpha</strong> will automatically
          switch to <strong>Analyst-Vega</strong>!
        </p>
      </div>

      {/* Section A: Main Agent Team */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold text-white sm:text-base">
            Your Agent Team ({mainAgents.length})
          </h2>
          <span className="text-xs text-slate-400">Auto-paused if trust drops below 30</span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {mainAgents.map((a) => {
            const meta = ROLE_META[a.id];
            const isPaused = a.status === "killed";
            const isSuspended = a.status === "suspended";

            return (
              <div
                key={a.id}
                className={`flex flex-col justify-between rounded-2xl border bg-slate-900/70 p-4 transition-all sm:p-5 ${
                  isPaused
                    ? "border-amber-500/40"
                    : isSuspended
                    ? "border-rose-500/40"
                    : "border-slate-800"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-white">{a.name}</h3>
                      <p className="text-xs font-medium text-blue-400">
                        {meta?.label ?? a.role}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-slate-400">
                        Owner: {a.owner}
                      </p>
                    </div>
                    <TrustRing agent={a} />
                  </div>

                  {meta && (
                    <p className="mt-3 text-xs leading-relaxed text-slate-300">{meta.desc}</p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1 font-mono text-emerald-300">
                      <KeyRound className="h-3.5 w-3.5" />
                      ID · {a.public_key_fingerprint.slice(-8)}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-semibold capitalize ${
                        isPaused
                          ? "bg-amber-500/20 text-amber-300"
                          : isSuspended
                          ? "bg-rose-500/20 text-rose-300"
                          : "bg-emerald-500/15 text-emerald-300"
                      }`}
                    >
                      {isPaused ? "Paused" : a.status}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    {a.scopes.map((scope) => (
                      <span
                        key={scope}
                        className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-sky-300"
                      >
                        {SCOPE_LABELS[scope] ?? scope}
                      </span>
                    ))}
                    <span className="ml-auto text-[11px] text-slate-400">
                      {a.tasks_completed} jobs
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => toggleAgent(a)}
                  disabled={busyId === a.id}
                  className={`mt-4 inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                    isPaused
                      ? "bg-emerald-600 text-white hover:bg-emerald-500"
                      : "border border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20"
                  }`}
                >
                  {isPaused ? (
                    <PlayCircle className="h-3.5 w-3.5" />
                  ) : (
                    <PauseCircle className="h-3.5 w-3.5" />
                  )}
                  {busyId === a.id
                    ? "Updating..."
                    : isPaused
                    ? "Resume Agent"
                    : "Pause Agent"}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Section B: Blocked Fake Accounts (separated cleanly!) */}
      {sybilBots.length > 0 && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-950/15 p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-rose-400" />
              <h3 className="text-sm font-bold text-rose-200">
                Blocked Fake Accounts ({sybilBots.length})
              </h3>
            </div>
            <span className="text-xs text-rose-300/80">
              Flagged automatically — reviews ignored
            </span>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {sybilBots.map((bot) => (
              <div
                key={bot.id}
                className="flex items-center justify-between rounded-xl border border-rose-500/25 bg-slate-950/60 px-3 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold text-rose-200">{bot.name}</div>
                  <div className="text-[10px] text-slate-400">0 real jobs · Ignored</div>
                </div>
                <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                  Blocked
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Section C: Trust Score History (Mini Change Chart + Clean Feed) */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white">Trust Score History</h3>
            <p className="text-xs text-slate-400">
              Every single trust increase or penalty is logged with a clear reason.
            </p>
          </div>
        </div>

        {/* Visual Trust Change Bars (up = emerald, down = rose, blocked 0 = slate) */}
        {recentDeltas.length > 0 && (
          <div className="mb-5 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <div className="mb-2 text-[11px] font-medium text-slate-400">
              Recent Trust Changes (oldest → newest)
            </div>
            <div className="flex h-20 items-center gap-1.5">
              {recentDeltas.map((ev) => {
                const abs = Math.min(20, Math.abs(ev.delta));
                const h = ev.delta === 0 ? 6 : Math.max(14, (abs / 15) * 34);
                return (
                  <div
                    key={ev.id}
                    className="group relative flex flex-1 flex-col items-center justify-center"
                    title={`${ev.agent_id}: ${ev.delta >= 0 ? `+${ev.delta}` : ev.delta} (${EVENT_LABELS[ev.event_type] ?? ev.event_type})`}
                  >
                    {ev.delta > 0 ? (
                      <div
                        className="w-full max-w-[26px] rounded-t-md bg-emerald-500 transition-all"
                        style={{ height: `${h}px`, marginBottom: `${h}px` }}
                      />
                    ) : ev.delta < 0 ? (
                      <div
                        className="w-full max-w-[26px] rounded-b-md bg-rose-500 transition-all"
                        style={{ height: `${h}px`, marginTop: `${h}px` }}
                      />
                    ) : (
                      <div className="h-1.5 w-full max-w-[26px] rounded-full bg-slate-600" />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {trustEvents.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-400">
            No trust updates yet. Run a task on <strong>Network</strong> or a test on{" "}
            <strong>Security Tests</strong> to see history here.
          </p>
        ) : (
          <>
            {/* Mobile cards */}
            <div className="space-y-2.5 md:hidden">
              {trustEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white">{ev.agent_id}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${
                        ev.delta < 0
                          ? "bg-rose-500/20 text-rose-300"
                          : ev.delta > 0
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-slate-800 text-slate-300"
                      }`}
                    >
                      {ev.delta > 0 ? `+${ev.delta}` : ev.delta === 0 ? "0 Blocked" : ev.delta}
                    </span>
                  </div>
                  <div className="mt-1 text-blue-400">
                    {EVENT_LABELS[ev.event_type] ?? ev.event_type} · {ev.score_before} →{" "}
                    {ev.score_after}
                  </div>
                  <div className="mt-0.5 text-slate-400">{ev.reason}</div>
                </div>
              ))}
            </div>

            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-2 pr-3">Agent</th>
                    <th className="py-2 pr-3">Event</th>
                    <th className="py-2 pr-3">Change</th>
                    <th className="py-2 pr-3">Score</th>
                    <th className="py-2">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-slate-300">
                  {trustEvents.map((ev) => (
                    <tr key={ev.id}>
                      <td className="py-2.5 pr-3 font-semibold text-white">{ev.agent_id}</td>
                      <td className="py-2.5 pr-3 text-blue-400">
                        {EVENT_LABELS[ev.event_type] ?? ev.event_type}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${
                            ev.delta < 0
                              ? "bg-rose-500/20 text-rose-300"
                              : ev.delta > 0
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-slate-800 text-slate-300"
                          }`}
                        >
                          {ev.delta > 0 ? `+${ev.delta}` : ev.delta === 0 ? "0" : ev.delta}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 font-mono whitespace-nowrap text-slate-200">
                        {ev.score_before} → {ev.score_after}
                      </td>
                      <td className="py-2.5 text-slate-400">{ev.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
