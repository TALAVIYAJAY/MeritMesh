"use client";

import { useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  Play,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  XCircle,
} from "lucide-react";

import { triggerAllAttacks, triggerAttack } from "@/lib/api";
import type { AttackReport } from "@/types/mesh";

interface AttackLabProps {
  onComplete: () => Promise<void>;
}

interface SecurityLog {
  id: string;
  time: string;
  attack: string;
  text: string;
  tone: "info" | "success" | "warn";
}

type AttackKey = "impersonation" | "fake_reviews" | "bad_work";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function nowTime() {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

const ATTACK_META: {
  key: AttackKey;
  title: string;
  tag: string;
  summary: string;
  fromLabel: string;
  actionLabel: string;
  gateLabel: string;
  outcomeLabel: string;
  cleanResult: string;
}[] = [
  {
    key: "impersonation",
    title: "Impersonation",
    tag: "Fake Identity",
    summary: "Rogue-Draft tries to pretend to be Analyst-Nova using a forged identity.",
    fromLabel: "Rogue-Draft",
    actionLabel: "Fake ID",
    gateLabel: "Signature Check",
    outcomeLabel: "Blocked · −10",
    cleanResult: "Forged identity caught and blocked. Rogue-Draft lost 10 trust points.",
  },
  {
    key: "fake_reviews",
    title: "Fake Reviews",
    tag: "Spam Accounts",
    summary: "Four brand-new fake accounts try to boost Rogue-Draft with zero real jobs.",
    fromLabel: "4 Fake Bots",
    actionLabel: "5★ Spam",
    gateLabel: "Work Proof Check",
    outcomeLabel: "Ignored · +0",
    cleanResult: "All 4 fake reviews ignored because there was no verified work receipt.",
  },
  {
    key: "bad_work",
    title: "Bad Work",
    tag: "Made-Up Facts",
    summary: "Rogue-Draft submits wrong numbers and fake sources instead of real facts.",
    fromLabel: "Rogue-Draft",
    actionLabel: "Fake Brief",
    gateLabel: "Fact Checker",
    outcomeLabel: "Rejected · Sent to Nova",
    cleanResult:
      "Fake facts caught, trust slashed by 15, Rogue-Draft auto-suspended, and job reassigned to Analyst-Nova.",
  },
];

export default function AttackLab({ onComplete }: AttackLabProps) {
  const [reports, setReports] = useState<Partial<Record<AttackKey, AttackReport>>>({});
  const [busyKey, setBusyKey] = useState<AttackKey | "all" | null>(null);
  const [logs, setLogs] = useState<SecurityLog[]>([]);
  const [error, setError] = useState<string | null>(null);

  const pushLog = (attack: string, text: string, tone: SecurityLog["tone"] = "info") => {
    setLogs((prev) => [
      { id: `${Date.now()}-${Math.random()}`, time: nowTime(), attack, text, tone },
      ...prev.slice(0, 19),
    ]);
  };

  async function runOne(key: AttackKey) {
    const meta = ATTACK_META.find((m) => m.key === key)!;
    setBusyKey(key);
    setError(null);
    pushLog(meta.title, `Launching ${meta.tag.toLowerCase()} test against network...`, "info");

    try {
      const apiPromise = triggerAttack(key);
      await wait(450);
      const rep = await apiPromise;
      setReports((prev) => ({ ...prev, [key]: rep }));
      pushLog(
        meta.title,
        rep.blocked
          ? `Blocked! ${rep.target_agent} trust: ${rep.reputation_before} → ${rep.reputation_after} (${rep.delta >= 0 ? `+${rep.delta}` : rep.delta}).`
          : `Warning: attack was not blocked.`,
        rep.blocked ? "success" : "warn"
      );
      await onComplete();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not run security test.");
      pushLog(meta.title, "Test failed to run.", "warn");
    } finally {
      setBusyKey(null);
    }
  }

  async function runAll() {
    setBusyKey("all");
    setError(null);
    pushLog("Security Suite", "Running all 3 required attacks sequentially...", "info");
    try {
      const apiPromise = triggerAllAttacks();
      await wait(550);
      const all = await apiPromise;
      setReports({
        impersonation: all.impersonation,
        fake_reviews: all.fake_reviews,
        bad_work: all.bad_work,
      });
      const blockedCount = Object.values(all).filter((r) => r.blocked).length;
      pushLog(
        "Security Suite",
        `Finished! ${blockedCount}/3 attacks blocked cleanly.`,
        blockedCount === 3 ? "success" : "warn"
      );
      await onComplete();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not run security tests.");
    } finally {
      setBusyKey(null);
    }
  }

  const blockedTotal = ATTACK_META.filter((m) => reports[m.key]?.blocked).length;

  return (
    <div className="space-y-5">
      {/* Top Scoreboard Banner */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-base font-bold text-white">Security Tests</h2>
            <span
              className={`rounded-full px-3 py-0.5 text-xs font-semibold ${
                blockedTotal === 3
                  ? "bg-emerald-500/20 text-emerald-300"
                  : "bg-slate-800 text-slate-300"
              }`}
            >
              Attacks Blocked: {blockedTotal} / 3
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {ATTACK_META.map((m) => {
              const rep = reports[m.key];
              return (
                <span
                  key={m.key}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                    rep?.blocked
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                      : "border-slate-700 bg-slate-800/70 text-slate-400"
                  }`}
                >
                  {rep?.blocked ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : (
                    <span className="h-2 w-2 rounded-full bg-slate-500" />
                  )}
                  {m.title}
                </span>
              );
            })}
          </div>
        </div>

        <button
          onClick={runAll}
          disabled={busyKey !== null}
          className="inline-flex min-h-[42px] w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-2 text-xs font-semibold text-white transition hover:bg-rose-500 disabled:opacity-50 sm:w-auto sm:text-sm"
        >
          {busyKey === "all" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Play className="h-4 w-4" />
          )}
          {busyKey === "all" ? "Running Tests..." : "Run All 3 Tests"}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* 3 Visual Attack Cards */}
      <div className="grid gap-4 lg:grid-cols-3">
        {ATTACK_META.map((card) => {
          const rep = reports[card.key];
          const isRunning = busyKey === card.key || busyKey === "all";
          const beforePct = rep ? Math.max(0, Math.min(100, rep.reputation_before)) : 48;
          const afterPct = rep ? Math.max(0, Math.min(100, rep.reputation_after)) : 48;
          const suspendedAfter = rep && rep.reputation_after < 30;

          return (
            <div
              key={card.key}
              className={`flex flex-col justify-between rounded-2xl border bg-slate-900/70 p-4 transition-all sm:p-5 ${
                isRunning
                  ? "border-rose-500/70 shadow-lg shadow-rose-500/10"
                  : rep?.blocked
                  ? "border-emerald-500/40"
                  : "border-slate-800"
              }`}
            >
              <div className="space-y-3.5">
                {/* Card Header */}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-white">{card.title}</h3>
                    <span className="text-[11px] font-medium text-slate-400">{card.tag}</span>
                  </div>
                  {rep && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        rep.blocked
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-rose-500/20 text-rose-300"
                      }`}
                    >
                      {rep.blocked ? (
                        <ShieldCheck className="h-3.5 w-3.5" />
                      ) : (
                        <ShieldAlert className="h-3.5 w-3.5" />
                      )}
                      {rep.blocked ? "Blocked" : "Breached"}
                    </span>
                  )}
                </div>

                <p className="text-xs leading-relaxed text-slate-300">{card.summary}</p>

                {/* Mini Visual Flow Diagram */}
                <div className="flex items-center justify-between gap-1.5 rounded-xl border border-slate-800 bg-slate-950/70 px-2.5 py-3 text-[10px]">
                  <div className="flex-1 rounded-lg border border-orange-500/30 bg-orange-950/30 px-2 py-1.5 text-center font-semibold text-orange-200">
                    {card.fromLabel}
                  </div>
                  <div className="flex flex-col items-center px-0.5 text-slate-500">
                    <span className="mb-0.5 text-[9px] text-rose-300">{card.actionLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-rose-400" />
                  </div>
                  <div
                    className={`flex-1 rounded-lg border px-2 py-1.5 text-center font-semibold ${
                      rep?.blocked
                        ? "border-emerald-500/40 bg-emerald-950/40 text-emerald-200"
                        : "border-blue-500/30 bg-blue-950/30 text-blue-200"
                    }`}
                  >
                    {card.gateLabel}
                  </div>
                </div>

                {/* Result & Trust Meter */}
                {rep ? (
                  <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs">
                    <p className="leading-relaxed text-slate-300">{card.cleanResult}</p>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-400">{rep.target_agent} trust</span>
                        <span className="font-mono font-bold text-slate-100">
                          {rep.reputation_before} → {rep.reputation_after}{" "}
                          <span className={rep.delta < 0 ? "text-rose-400" : "text-emerald-400"}>
                            ({rep.delta >= 0 ? `+${rep.delta}` : rep.delta})
                          </span>
                        </span>
                      </div>

                      {/* Before -> After bar with 30 threshold tick */}
                      <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="absolute inset-y-0 left-0 rounded-full bg-slate-600/50 transition-all duration-500"
                          style={{ width: `${beforePct}%` }}
                        />
                        <div
                          className={`absolute inset-y-0 left-0 rounded-full transition-all duration-700 ${
                            rep.delta < 0 ? "bg-rose-500" : "bg-emerald-500"
                          }`}
                          style={{ width: `${afterPct}%` }}
                        />
                        <div
                          className="absolute inset-y-0 w-0.5 bg-amber-400"
                          style={{ left: "30%" }}
                          title="Auto-suspend below 30"
                        />
                      </div>

                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-slate-500">Auto-pause line at 30</span>
                        {suspendedAfter ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-rose-400">
                            <XCircle className="h-3 w-3" /> Auto-Suspended
                          </span>
                        ) : rep.delta === 0 ? (
                          <span className="font-semibold text-emerald-400">No Fake Gain</span>
                        ) : (
                          <span className="font-semibold text-amber-300">{card.outcomeLabel}</span>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/40 px-3 py-4 text-center text-[11px] text-slate-500">
                    Click below to see how MeritMesh stops this attack.
                  </div>
                )}
              </div>

              <button
                onClick={() => runOne(card.key)}
                disabled={busyKey !== null}
                className="mt-4 inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-semibold text-slate-100 transition hover:border-rose-500/60 hover:bg-slate-800 disabled:opacity-50"
              >
                {isRunning ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                {isRunning ? "Testing..." : `Test ${card.title}`}
              </button>
            </div>
          );
        })}
      </div>

      {/* Live Security Log */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-rose-400" />
            <h3 className="text-sm font-semibold text-white">Security Event Log</h3>
          </div>
          {logs.length > 0 && (
            <button
              onClick={() => setLogs([])}
              className="rounded-lg px-2 py-1 text-[11px] text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            >
              Clear
            </button>
          )}
        </div>

        {logs.length === 0 ? (
          <p className="py-3 text-center text-xs text-slate-500">
            Attack results will appear here live. All tests run inside your own private sandbox.
          </p>
        ) : (
          <div className="max-h-52 space-y-2 overflow-y-auto pr-1 text-xs">
            {logs.map((entry) => (
              <div
                key={entry.id}
                className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2"
              >
                <span
                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                    entry.tone === "success"
                      ? "bg-emerald-400"
                      : entry.tone === "warn"
                      ? "bg-amber-400"
                      : "bg-sky-400"
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-100">{entry.attack}</span>
                    <span className="font-mono text-[10px] text-slate-500">{entry.time}</span>
                  </div>
                  <p className="mt-0.5 text-slate-400">{entry.text}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
