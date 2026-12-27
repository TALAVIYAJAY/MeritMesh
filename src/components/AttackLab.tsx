"use client";

import { useState } from "react";
import { ShieldAlert, ShieldCheck, Zap } from "lucide-react";

import { triggerAllAttacks, triggerAttack } from "@/lib/api";
import type { AttackReport } from "@/types/mesh";

interface AttackLabProps {
  onComplete: () => Promise<void>;
}

const ATTACK_CARDS = [
  {
    key: "impersonation" as const,
    title: "Impersonation",
    summary: "A rogue agent tries to act as Analyst-Nova with a fake identity.",
    protection: "Digital signature check blocks forged messages.",
    cleanResponse: "Forged identity rejected and attacker trust reduced.",
  },
  {
    key: "fake_reviews" as const,
    title: "Fake Reviews",
    summary: "Four brand-new fake accounts try to boost Rogue-Draft's rating.",
    protection: "Only verified task partners can leave reviews.",
    cleanResponse: "All 4 fake reviews ignored with zero trust gain.",
  },
  {
    key: "bad_work" as const,
    title: "Bad Work",
    summary: "Rogue-Draft submits made-up facts and invalid citations.",
    protection: "Independent verifier rejects errors and reroutes work.",
    cleanResponse: "Bad output rejected, trust slashed, and task reassigned to a trusted agent.",
  },
];

export default function AttackLab({ onComplete }: AttackLabProps) {
  const [reports, setReports] = useState<Record<string, AttackReport>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function runOne(key: "impersonation" | "fake_reviews" | "bad_work") {
    setBusy(key);
    setError(null);
    try {
      const rep = await triggerAttack(key);
      setReports((prev) => ({ ...prev, [key]: rep }));
      await onComplete();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not run attack test");
    } finally {
      setBusy(null);
    }
  }

  async function runAll() {
    setBusy("all");
    setError(null);
    try {
      const all = await triggerAllAttacks();
      setReports(all);
      await onComplete();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not run attack tests");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-800/80 bg-slate-950/70 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <h2 className="text-sm font-semibold text-slate-100 sm:text-base">
            Security & Attack Tests
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Test how the network handles impersonation, fake reviews, and bad work in real time.
          </p>
        </div>
        <button
          onClick={runAll}
          disabled={busy !== null}
          className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-rose-500 disabled:opacity-50 sm:w-auto sm:text-sm"
        >
          <Zap className="h-4 w-4" />
          {busy === "all" ? "Running Tests..." : "Run All 3 Tests"}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-950/40 px-4 py-2.5 text-xs text-red-200">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {ATTACK_CARDS.map((card) => {
          const rep = reports[card.key];
          return (
            <div
              key={card.key}
              className="flex flex-col justify-between rounded-2xl border border-slate-800/80 bg-slate-950/70 p-4 sm:p-5"
            >
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-100">{card.title}</h3>
                  {rep && (
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        rep.blocked
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-red-500/15 text-red-300"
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
                <p className="mt-2 text-xs text-sky-300">{card.protection}</p>

                {rep && (
                  <div className="mt-4 space-y-2.5 rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-xs">
                    <p className="leading-relaxed text-slate-300">
                      {rep.blocked ? card.cleanResponse : rep.network_response}
                    </p>
                    <div className="flex items-center justify-between rounded-lg bg-slate-950 px-3 py-2">
                      <span className="text-slate-400">{rep.target_agent} trust</span>
                      <span className="font-mono font-semibold text-slate-100">
                        {rep.reputation_before} → {rep.reputation_after}{" "}
                        <span className={rep.delta < 0 ? "text-rose-400" : "text-emerald-400"}>
                          ({rep.delta >= 0 ? `+${rep.delta}` : rep.delta})
                        </span>
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <button
                onClick={() => runOne(card.key)}
                disabled={busy !== null}
                className="mt-4 min-h-[40px] w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-100 transition hover:border-rose-500/60 hover:bg-slate-800 disabled:opacity-50"
              >
                {busy === card.key ? "Testing..." : `Test ${card.title}`}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
