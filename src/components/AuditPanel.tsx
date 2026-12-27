"use client";

import { useState } from "react";
import { CheckCircle2, Download, ShieldAlert } from "lucide-react";

import { verifyAuditChain } from "@/lib/api";
import type { AuditIntegrity, AuditLog } from "@/types/mesh";

interface AuditPanelProps {
  logs: AuditLog[];
  initialIntegrity: AuditIntegrity;
}

const ACTION_LABELS: Record<string, string> = {
  network_initialized: "Network Started",
  task_verified: "Task Verified",
  task_rejected_bad_work: "Bad Work Rejected",
  task_blocked: "Task Blocked",
  attack_blocked_impersonation: "Impersonation Blocked",
  attack_blocked_fake_reviews: "Fake Reviews Blocked",
  agent_killed: "Agent Stopped",
  agent_resumed: "Agent Resumed",
  global_kill_switch_on: "Emergency Stop On",
  global_kill_switch_off: "Emergency Stop Off",
  heartbeat_completed: "Auto Cycle Completed",
  heartbeat_blocked_by_kill_switch: "Auto Cycle Paused",
};

function summarizeDetail(detail: Record<string, unknown>): string {
  if (typeof detail.topic === "string") return detail.topic;
  if (typeof detail.agent_name === "string") return detail.agent_name;
  if (typeof detail.reason === "string") return detail.reason;
  if (typeof detail.reviews_blocked === "number")
    return `${detail.reviews_blocked} fake reviews blocked`;
  if (typeof detail.tick === "number") return `Cycle #${detail.tick}`;
  if (typeof detail.agents_seeded === "number") return `${detail.agents_seeded} agents ready`;
  return "Recorded";
}

export default function AuditPanel({ logs, initialIntegrity }: AuditPanelProps) {
  const [integrity, setIntegrity] = useState<AuditIntegrity>(initialIntegrity);
  const [checking, setChecking] = useState(false);

  async function handleVerify() {
    setChecking(true);
    try {
      const res = await verifyAuditChain();
      setIntegrity(res);
    } finally {
      setChecking(false);
    }
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify({ integrity, logs }, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "meritmesh-activity-log.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-800/80 bg-slate-950/70 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-start gap-2.5">
          {integrity.valid ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
          ) : (
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
          )}
          <div>
            <div className="text-sm font-semibold text-slate-100">
              {integrity.valid
                ? `Activity Log Verified (${integrity.checked} records)`
                : "Log Integrity Issue Detected"}
            </div>
            <div className="text-xs text-slate-400">
              Every action is cryptographically linked so past records cannot be quietly altered.
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleVerify}
            disabled={checking}
            className="min-h-[40px] flex-1 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50 sm:flex-none"
          >
            {checking ? "Checking..." : "Verify Log"}
          </button>
          <button
            onClick={exportJson}
            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 sm:flex-none"
          >
            <Download className="h-3.5 w-3.5" /> Export
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-800/80 bg-slate-950/70 p-4 sm:p-5">
        {/* Mobile cards */}
        <div className="space-y-2.5 md:hidden">
          {logs.map((log) => (
            <div
              key={log.id}
              className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-sky-300">
                  {ACTION_LABELS[log.action] ?? log.action}
                </span>
                <span className="font-mono text-[11px] text-slate-500">#{log.id}</span>
              </div>
              <div className="mt-1 text-slate-200">{log.actor_id}</div>
              <div className="mt-0.5 text-slate-400">{summarizeDetail(log.detail)}</div>
            </div>
          ))}
        </div>

        {/* Desktop table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-2 pr-3">#</th>
                <th className="py-2 pr-3">Actor</th>
                <th className="py-2 pr-3">Action</th>
                <th className="py-2 pr-3">Summary</th>
                <th className="py-2">Proof</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-slate-300">
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 pr-3 font-mono text-slate-500">{log.id}</td>
                  <td className="py-2.5 pr-3 font-medium text-slate-200">{log.actor_id}</td>
                  <td className="py-2.5 pr-3 font-medium text-sky-300">
                    {ACTION_LABELS[log.action] ?? log.action}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-400">{summarizeDetail(log.detail)}</td>
                  <td className="py-2.5 font-mono text-[11px] text-emerald-300">
                    {log.entry_hash.slice(0, 10)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
