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
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {agents.map((a) => (
          <div
            key={a.id}
            className={`rounded-2xl border p-4 ${
              a.is_sybil
                ? "border-red-500/40 bg-red-950/20"
                : a.status === "killed"
                ? "border-amber-500/40 bg-amber-950/15"
                : "border-slate-800 bg-slate-950/70"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-100">{a.name}</h3>
                <p className="text-xs text-slate-400">
                  {a.role.toUpperCase()} · Owner: {a.owner}
                </p>
              </div>
              <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-200">
                {a.status}
              </span>
            </div>

            <div className="mt-3 flex items-center gap-1.5 text-[11px] font-mono text-emerald-300">
              <KeyRound className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{a.public_key_fingerprint}</span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg bg-slate-900 p-2">
                <div className="text-slate-400">Trust Score</div>
                <div className="font-mono text-base font-bold text-slate-100">
                  {a.trust_score.toFixed(1)}
                </div>
              </div>
              <div className="rounded-lg bg-slate-900 p-2">
                <div className="text-slate-400">Tasks Done</div>
                <div className="font-mono text-base font-bold text-slate-100">
                  {a.tasks_completed}
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {a.scopes.map((scope) => (
                <span
                  key={scope}
                  className="rounded bg-slate-800/90 px-2 py-0.5 text-[10px] font-medium text-sky-300"
                >
                  {scope}
                </span>
              ))}
              {a.is_sybil && (
                <span className="rounded bg-red-500/20 px-2 py-0.5 text-[10px] font-semibold text-red-300">
                  SYBIL FLAGGED
                </span>
              )}
            </div>

            {!a.is_sybil && (
              <button
                onClick={() => toggleAgent(a)}
                disabled={busyId === a.id}
                className={`mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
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
                  : "Stop (Kill Switch)"}
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
        <h3 className="mb-3 text-sm font-semibold text-slate-100">Explainable Trust Ledger</h3>
        {trustEvents.length === 0 ? (
          <p className="text-xs text-slate-400">
            No trust events yet. Run a collaborative task or an attack to populate the ledger.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-2 pr-3">Agent</th>
                  <th className="py-2 pr-3">Event</th>
                  <th className="py-2 pr-3">Score</th>
                  <th className="py-2 pr-3">Weight</th>
                  <th className="py-2">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-slate-300">
                {trustEvents.map((ev) => (
                  <tr key={ev.id}>
                    <td className="py-2 pr-3 font-mono text-slate-200">{ev.agent_id}</td>
                    <td className="py-2 pr-3">{ev.event_type}</td>
                    <td className="py-2 pr-3 font-mono">
                      {ev.score_before} → {ev.score_after}{" "}
                      <span className={ev.delta < 0 ? "text-rose-400" : "text-emerald-400"}>
                        ({ev.delta >= 0 ? `+${ev.delta}` : ev.delta})
                      </span>
                    </td>
                    <td className="py-2 pr-3 font-mono">{ev.weight}</td>
                    <td className="py-2 text-slate-400">{ev.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
