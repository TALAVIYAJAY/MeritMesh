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
    title: "1. Impersonation Attack",
    desc: "Rogue-Draft sends a payload claiming to be Analyst-Nova signed with a forged private key.",
    defense: "Ed25519 signature + nonce check",
  },
  {
    key: "fake_reviews" as const,
    title: "2. Fake Reviews (Sybil Ring)",
    desc: "Spawns 4 brand-new sock-puppet accounts trying to boost Rogue-Draft with 5-star reviews.",
    defense: "Task-receipt gate + zero-task filter",
  },
  {
    key: "bad_work" as const,
    title: "3. Bad Work Attack",
    desc: "Rogue-Draft accepts a task and returns fabricated doc IDs ('FAKE-999') and altered numbers.",
    defense: "Independent Verifier + trust slash + auto-reroute",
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
      setError(e instanceof Error ? e.message : "Failed to run attack");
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
      setError(e instanceof Error ? e.message : "Failed to run attacks");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
        <div>
          <h2 className="text-base font-semibold text-slate-100">Adversarial Attack Lab</h2>
          <p className="text-xs text-slate-400">
            Run all three required attacks live against the real database & verifier. Also runnable via CLI:{" "}
            <code className="rounded bg-slate-800 px-1.5 py-0.5 text-emerald-300">
              python -m scripts.run_attacks
            </code>
          </p>
        </div>
        <button
          onClick={runAll}
          disabled={busy !== null}
          className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-500 disabled:opacity-50"
        >
          <Zap className="h-4 w-4" />
          {busy === "all" ? "Running All..." : "Launch All 3 Attacks"}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-950/40 px-4 py-2 text-xs text-red-200">
          {error}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        {ATTACK_CARDS.map((card) => {
          const rep = reports[card.key];
          return (
            <div
              key={card.key}
              className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-950/70 p-4"
            >
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-100">{card.title}</h3>
                  {rep && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        rep.blocked
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-red-500/15 text-red-300"
                      }`}
                    >
                      {rep.blocked ? <ShieldCheck className="h-3 w-3" /> : <ShieldAlert className="h-3 w-3" />}
                      {rep.blocked ? "BLOCKED" : "BREACHED"}
                    </span>
                  )}
                </div>
                <p className="text-xs leading-relaxed text-slate-400">{card.desc}</p>
                <p className="mt-2 text-[11px] font-medium text-sky-300">Defense: {card.defense}</p>

                {rep && (
                  <div className="mt-3 space-y-2 rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-xs">
                    <div>
                      <span className="font-semibold text-slate-300">Response: </span>
                      <span className="text-slate-400">{rep.network_response}</span>
                    </div>
                    <div className="flex items-center justify-between rounded-lg bg-slate-950 px-2.5 py-1.5">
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
                className="mt-4 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-100 transition hover:border-rose-500/60 hover:bg-slate-800 disabled:opacity-50"
              >
                {busy === card.key ? "Running..." : "Run Attack"}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
