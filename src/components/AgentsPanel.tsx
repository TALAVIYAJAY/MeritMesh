"use client";

import { useState } from "react";
import { KeyRound, Power } from "lucide-react";

import { setAgentStatus } from "@/lib/api";
import type { AgentProfile, TrustEvent } from "@/types/mesh";

interface AgentsPanelProps {
  agents: AgentProfile[];
  trustEvents: TrustEvent[];
  onRefresh: () => Promise<void>;
}

const EVENT_LABELS: Record<string, string> = {
  task_verified: "Task Verified",
  bad_work: "Bad Work Rejected",
  impersonation: "Impersonation Blocked",
  fake_review: "Fake Review Blocked",
};

const SCOPE_LABELS: Record<string, string> = {
  "read:corpus": "Read Sources",
  "discover:peers": "Find Peers",
  "draft:brief": "Write Brief",
  "read:evidence": "Read Evidence",
  "issue:verdict": "Verify Work",
  "sign:receipt": "Sign Receipts",
  "slash:trust": "Adjust Trust",
};

export default function AgentsPanel({ agents, trustEvents, onRefresh }: AgentsPanelProps) {
  const [busyId, setBusyId] = useState<string | null>(null);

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
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {agents.map((a) => (
          <div
            key={a.id}
            className={`flex flex-col justify-between rounded-2xl border p-4 sm:p-5 ${
              a.is_sybil
                ? "border-red-500/40 bg-red-950/20"
                : a.status === "killed"
                ? "border-amber-500/40 bg-amber-950/15"
                : "border-slate-800/80 bg-slate-950/70"
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold text-slate-100">{a.name}</h3>
                  <p className="truncate text-xs text-slate-400">
                    {a.role.charAt(0).toUpperCase() + a.role.slice(1)} · {a.owner}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                    a.status === "killed"
                      ? "bg-amber-500/20 text-amber-300"
                      : a.status === "suspended"
                      ? "bg-red-500/20 text-red-300"
                      : "bg-emerald-500/15 text-emerald-300"
                  }`}
                >
                  {a.status === "killed" ? "Stopped" : a.status}
                </span>
              </div>

              <div className="mt-3 flex items-center gap-1.5 text-[11px] font-mono text-emerald-300">
                <KeyRound className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Verified ID · {a.public_key_fingerprint.slice(-8)}</span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl bg-slate-900/90 p-2.5">
                  <div className="text-slate-400">Trust</div>
                  <div className="font-mono text-base font-bold text-slate-100">
                    {a.trust_score.toFixed(1)}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-900/90 p-2.5">
                  <div className="text-slate-400">Completed</div>
                  <div className="font-mono text-base font-bold text-slate-100">
                    {a.tasks_completed}
                  </div>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {a.scopes.map((scope) => (
                  <span
                    key={scope}
                    className="rounded-md bg-slate-800/90 px-2 py-0.5 text-[11px] font-medium text-sky-300"
                  >
                    {SCOPE_LABELS[scope] ?? scope}
                  </span>
                ))}
                {a.is_sybil && (
                  <span className="rounded-md bg-red-500/20 px-2 py-0.5 text-[11px] font-semibold text-red-300">
                    Fake Account
                  </span>
                )}
              </div>
            </div>

            {!a.is_sybil && (
              <button
                onClick={() => toggleAgent(a)}
                disabled={busyId === a.id}
                className={`mt-4 inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                  a.status === "killed"
                    ? "bg-emerald-600 text-white hover:bg-emerald-500"
                    : "border border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20"
                }`}
              >
                <Power className="h-3.5 w-3.5" />
                {busyId === a.id
                  ? "Updating..."
                  : a.status === "killed"
                  ? "Resume Agent"
                  : "Stop Agent"}
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Reputation History */}
      <div className="rounded-2xl border border-slate-800/80 bg-slate-950/70 p-4 sm:p-5">
        <h3 className="mb-3 text-sm font-semibold text-slate-100">Trust History</h3>
        {trustEvents.length === 0 ? (
          <p className="text-xs text-slate-400">
            No trust updates yet. Run a task or a security test to see score changes here.
          </p>
        ) : (
          <>
            {/* Mobile stacked cards */}
            <div className="space-y-2.5 md:hidden">
              {trustEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-100">{ev.agent_id}</span>
                    <span
                      className={`font-mono font-semibold ${
                        ev.delta < 0 ? "text-rose-400" : "text-emerald-400"
                      }`}
                    >
                      {ev.score_before} → {ev.score_after} ({ev.delta >= 0 ? `+${ev.delta}` : ev.delta})
                    </span>
                  </div>
                  <div className="mt-1 text-sky-300">
                    {EVENT_LABELS[ev.event_type] ?? ev.event_type}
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
                    <th className="py-2 pr-3">Trust Change</th>
                    <th className="py-2">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-slate-300">
                  {trustEvents.map((ev) => (
                    <tr key={ev.id}>
                      <td className="py-2.5 pr-3 font-medium text-slate-100">{ev.agent_id}</td>
                      <td className="py-2.5 pr-3 text-sky-300">
                        {EVENT_LABELS[ev.event_type] ?? ev.event_type}
                      </td>
                      <td className="py-2.5 pr-3 font-mono whitespace-nowrap">
                        {ev.score_before} → {ev.score_after}{" "}
                        <span className={ev.delta < 0 ? "text-rose-400" : "text-emerald-400"}>
                          ({ev.delta >= 0 ? `+${ev.delta}` : ev.delta})
                        </span>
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
