"use client";

import { useState } from "react";
import { CheckCircle2, Link2, Loader2, ShieldAlert, ShieldCheck } from "lucide-react";

import { verifyAuditChain } from "@/lib/api";
import type { AuditIntegrity, AuditLog } from "@/types/mesh";

interface AuditPanelProps {
  logs: AuditLog[];
  initialIntegrity: AuditIntegrity;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const ACTION_LABELS: Record<string, string> = {
  network_initialized: "Network Started",
  task_verified: "Task Verified",
  task_rejected_bad_work: "Bad Work Rejected",
  task_blocked: "Task Blocked",
  attack_blocked_impersonation: "Impersonation Blocked",
  attack_blocked_fake_reviews: "Fake Reviews Blocked",
  agent_killed: "Agent Paused",
  agent_resumed: "Agent Resumed",
  global_kill_switch_on: "Emergency Stop On",
  global_kill_switch_off: "Emergency Stop Off",
  heartbeat_completed: "Scheduled Run Completed",
  heartbeat_blocked_by_kill_switch: "Scheduled Run Paused",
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

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString([], {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function actionDot(action: string) {
  if (action.includes("attack") || action.includes("rejected")) return "bg-rose-400";
  if (action.includes("kill") || action.includes("paused") || action.includes("blocked"))
    return "bg-amber-400";
  return "bg-emerald-400";
}

export default function AuditPanel({ logs, initialIntegrity }: AuditPanelProps) {
  const [integrity, setIntegrity] = useState<AuditIntegrity>(initialIntegrity);
  const [checking, setChecking] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const chainPreview = [...logs].reverse().slice(-6);

  async function handleVerify() {
    setChecking(true);
    setFeedback(null);
    const apiPromise = verifyAuditChain();

    // Sweep highlight across linked chain blocks so the check feels alive
    for (let i = 0; i < chainPreview.length; i++) {
      setActiveIndex(i);
      await wait(140);
    }

    try {
      const res = await apiPromise;
      setIntegrity(res);
      setFeedback(
        res.valid
          ? {
              ok: true,
              text: `Verified! All ${res.checked} records are intact and unaltered.`,
            }
          : {
              ok: false,
              text: `Tampering detected at record #${res.broken_at_id}.`,
            }
      );
    } catch {
      setFeedback({ ok: false, text: "Could not verify log right now. Please try again." });
    } finally {
      setActiveIndex(null);
      setChecking(false);
    }
  }

  const idByHash = new Map<string, number>();
  for (const log of logs) {
    idByHash.set(log.entry_hash, log.id);
  }

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          {integrity.valid ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
          ) : (
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
          )}
          <div>
            <h3 className="text-sm font-bold text-white">
              Tamper-Proof Activity Log{" "}
              <span className="font-normal text-slate-400">
                ({integrity.checked} linked records)
              </span>
            </h3>
            <p className="text-xs text-slate-400">
              {integrity.valid
                ? "Each record links to the one before it."
                : "Integrity mismatch detected."}
            </p>
          </div>
        </div>

        <button
          onClick={handleVerify}
          disabled={checking}
          className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-1.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-60 sm:w-auto"
        >
          {checking ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ShieldCheck className="h-3.5 w-3.5" />
          )}
          {checking ? "Verifying..." : "Verify Log"}
        </button>
      </div>

      {/* Explicit verification result message */}
      {feedback && (
        <div
          className={`mb-4 flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
            feedback.ok
              ? "border-emerald-500/40 bg-emerald-950/50 text-emerald-200"
              : "border-rose-500/40 bg-rose-950/50 text-rose-200"
          }`}
        >
          {feedback.ok ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          ) : (
            <ShieldAlert className="h-4 w-4 shrink-0 text-rose-400" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Animated linked chain strip */}
      {chainPreview.length > 0 && (
        <div className="mb-4 flex items-center gap-1.5 overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2.5">
          {chainPreview.map((log, i) => {
            const isActive = activeIndex === i;
            const isPassed = activeIndex !== null && i < activeIndex;
            return (
              <div key={log.id} className="flex shrink-0 items-center gap-1.5">
                <div
                  className={`rounded-lg border px-2.5 py-1 font-mono text-[10px] font-semibold transition-all duration-150 ${
                    isActive
                      ? "scale-105 border-blue-400 bg-blue-500/25 text-blue-200 shadow-md shadow-blue-500/20"
                      : isPassed || integrity.valid
                      ? "border-emerald-500/35 bg-emerald-950/40 text-emerald-300"
                      : "border-rose-500/40 bg-rose-950/40 text-rose-300"
                  }`}
                  title={ACTION_LABELS[log.action] ?? log.action}
                >
                  #{log.id}
                </div>
                {i < chainPreview.length - 1 && (
                  <Link2
                    className={`h-3 w-3 transition-colors ${
                      isActive || isPassed ? "text-emerald-400" : "text-slate-500"
                    }`}
                  />
                )}
              </div>
            );
          })}
          <span className="ml-2 shrink-0 text-[10px] text-slate-400">
            {checking
              ? "Checking links..."
              : integrity.valid
              ? "Verified chain ✓"
              : "Chain broken"}
          </span>
        </div>
      )}

      {/* Scrollable timeline with explicit per-row link status */}
      <div className="max-h-[300px] space-y-2 overflow-y-auto rounded-xl border border-slate-800/80 bg-slate-950/40 p-2.5 pr-2">
        {logs.map((log) => {
          const isBroken = !integrity.valid && integrity.broken_at_id === log.id;
          const prevId = log.prev_hash === "GENESIS" ? null : idByHash.get(log.prev_hash);

          return (
            <div
              key={log.id}
              className="flex items-start gap-3 rounded-xl border border-slate-800/80 bg-slate-900/70 px-3 py-2.5 text-xs"
            >
              <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${actionDot(log.action)}`} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-white">
                      {ACTION_LABELS[log.action] ?? log.action}
                    </span>
                    <span className="text-slate-400">by {log.actor_id}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        isBroken
                          ? "bg-rose-500/20 text-rose-300"
                          : "bg-emerald-500/15 text-emerald-300"
                      }`}
                    >
                      <Link2 className="h-2.5 w-2.5" />
                      {isBroken
                        ? "Broken"
                        : log.prev_hash === "GENESIS"
                        ? "Start"
                        : prevId
                        ? `#${prevId} → #${log.id}`
                        : `Linked #${log.id}`}
                    </span>
                    <span className="text-[10px] text-slate-500">{formatTime(log.created_at)}</span>
                  </div>
                </div>
                <p className="mt-0.5 text-slate-400">{summarizeDetail(log.detail)}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
