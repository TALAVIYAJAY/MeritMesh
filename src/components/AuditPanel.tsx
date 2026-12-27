"use client";

import { useState } from "react";
import { CheckCircle2, Download, ShieldAlert } from "lucide-react";

import { verifyAuditChain } from "@/lib/api";
import type { AuditIntegrity, AuditLog } from "@/types/mesh";

interface AuditPanelProps {
  logs: AuditLog[];
  initialIntegrity: AuditIntegrity;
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
    a.download = "meritmesh-audit-chain.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
        <div className="flex items-center gap-2">
          {integrity.valid ? (
            <CheckCircle2 className="h-5 w-5 text-emerald-400" />
          ) : (
            <ShieldAlert className="h-5 w-5 text-red-400" />
          )}
          <div>
            <div className="text-sm font-semibold text-slate-100">
              {integrity.valid
                ? `Audit Chain Verified (${integrity.checked} hash-linked entries)`
                : `Audit Chain Tampered at entry #${integrity.broken_at_id}`}
            </div>
            <div className="text-xs font-mono text-slate-400">
              Head hash: {integrity.head_hash ? `${integrity.head_hash.slice(0, 24)}...` : "—"}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleVerify}
            disabled={checking}
            className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50"
          >
            {checking ? "Verifying..." : "Verify Chain"}
          </button>
          <button
            onClick={exportJson}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" /> Export JSON
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-2 pr-3">#</th>
                <th className="py-2 pr-3">Actor</th>
                <th className="py-2 pr-3">Action</th>
                <th className="py-2 pr-3">Detail</th>
                <th className="py-2">Hash Link</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-slate-300">
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2 pr-3 font-mono text-slate-500">{log.id}</td>
                  <td className="py-2 pr-3 font-mono text-slate-200">{log.actor_id}</td>
                  <td className="py-2 pr-3 font-medium text-sky-300">{log.action}</td>
                  <td className="py-2 pr-3 max-w-xs truncate font-mono text-[11px] text-slate-400">
                    {JSON.stringify(log.detail)}
                  </td>
                  <td className="py-2 font-mono text-[11px] text-emerald-300">
                    {log.prev_hash.slice(0, 6)} → {log.entry_hash.slice(0, 8)}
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
