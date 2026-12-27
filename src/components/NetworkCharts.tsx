"use client";

import type { AgentProfile, TaskRecord, TrustEvent } from "@/types/mesh";

interface NetworkChartsProps {
  agents: AgentProfile[];
  tasks: TaskRecord[];
  trustEvents: TrustEvent[];
}

function barColor(agent: AgentProfile) {
  if (agent.status === "killed") return "#f59e0b";
  if (agent.status === "suspended" || agent.trust_score < 30) return "#ef4444";
  if (agent.id === "rogue-draft") return "#f97316";
  if (agent.trust_score >= 80) return "#10b981";
  return "#38bdf8";
}

function shortRole(agent: AgentProfile) {
  if (agent.id === "scout-alpha") return "Gatherer";
  if (agent.id === "analyst-nova") return "Writer";
  if (agent.id === "analyst-backup") return "Backup";
  if (agent.id === "verifier-prime") return "Checker";
  if (agent.id === "rogue-draft") return "Test Agent";
  return agent.role;
}

export default function NetworkCharts({ agents, tasks, trustEvents }: NetworkChartsProps) {
  const mainAgents = agents
    .filter((a) => !a.is_sybil)
    .sort((a, b) => b.trust_score - a.trust_score);

  const verifiedCount = tasks.filter((t) => t.status === "verified").length;
  const rejectedCount = tasks.filter((t) => t.status === "rejected").length;
  const blockedAttacks = trustEvents.filter((e) =>
    ["impersonation", "fake_review"].includes(e.event_type)
  ).length;
  const totalEvents = verifiedCount + rejectedCount + blockedAttacks;

  // Donut SVG math (r = 46 -> circumference ≈ 289.03)
  const r = 46;
  const circ = 2 * Math.PI * r;
  const safeTotal = totalEvents || 1;
  const verifiedLen = (verifiedCount / safeTotal) * circ;
  const rejectedLen = (rejectedCount / safeTotal) * circ;
  const blockedLen = (blockedAttacks / safeTotal) * circ;

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      {/* Left: Trust Score Comparison Bar Chart */}
      <div className="rounded-2xl border border-slate-800/80 bg-slate-950/75 p-4 sm:p-5 lg:col-span-7">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">Trust Scores (0–100)</h3>
            <p className="text-xs text-slate-400">
              Good work adds <span className="font-semibold text-emerald-400">+4</span> · Cheating drops{" "}
              <span className="font-semibold text-rose-400">−10 to −15</span>
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-0.5 text-[11px] font-medium text-rose-300">
            <span className="h-2 w-0.5 bg-rose-400" /> Auto-pause below 30
          </span>
        </div>

        <div className="relative space-y-3.5 pt-1">
          {/* Dashed threshold line at 30% of bar track */}
          <div className="pointer-events-none hidden sm:block">
            <div
              className="absolute top-0 bottom-0 z-10 border-l border-dashed border-rose-500/60"
              style={{ left: "calc(128px + (100% - 178px) * 0.30)" }}
            />
          </div>

          {mainAgents.map((agent) => {
            const pct = Math.max(2, Math.min(100, agent.trust_score));
            const color = barColor(agent);
            return (
              <div key={agent.id} className="flex items-center gap-3">
                <div className="w-28 shrink-0">
                  <div className="truncate text-xs font-semibold text-slate-100">{agent.name}</div>
                  <div className="text-[10px] text-slate-500">{shortRole(agent)}</div>
                </div>
                <div className="relative h-5 flex-1 overflow-hidden rounded-full bg-slate-900/90 ring-1 ring-slate-800">
                  <div
                    className="h-full rounded-full transition-all duration-700 ease-out"
                    style={{
                      width: `${pct}%`,
                      background: `linear-gradient(90deg, ${color}bb, ${color})`,
                    }}
                  />
                  {/* Mobile threshold tick */}
                  <div
                    className="absolute top-0 bottom-0 w-px bg-rose-400/70 sm:hidden"
                    style={{ left: "30%" }}
                  />
                </div>
                <div className="w-10 shrink-0 text-right font-mono text-xs font-bold text-slate-100">
                  {agent.trust_score.toFixed(0)}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right: Network Outcomes Donut Ring */}
      <div className="flex flex-col justify-between rounded-2xl border border-slate-800/80 bg-slate-950/75 p-4 sm:p-5 lg:col-span-5">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">Activity Breakdown</h3>
          <p className="text-xs text-slate-400">
            Live split of verified jobs and blocked threats.
          </p>
        </div>

        <div className="my-4 flex flex-col items-center gap-5 sm:flex-row sm:justify-center">
          <div className="relative h-32 w-32 shrink-0">
            <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
              <circle
                cx="60"
                cy="60"
                r={r}
                fill="none"
                stroke="#1e293b"
                strokeWidth="12"
              />
              {totalEvents > 0 && (
                <>
                  <circle
                    cx="60"
                    cy="60"
                    r={r}
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="12"
                    strokeDasharray={`${verifiedLen} ${circ}`}
                    strokeDashoffset="0"
                    className="transition-all duration-700"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r={r}
                    fill="none"
                    stroke="#ef4444"
                    strokeWidth="12"
                    strokeDasharray={`${rejectedLen} ${circ}`}
                    strokeDashoffset={-verifiedLen}
                    className="transition-all duration-700"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r={r}
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="12"
                    strokeDasharray={`${blockedLen} ${circ}`}
                    strokeDashoffset={-(verifiedLen + rejectedLen)}
                    className="transition-all duration-700"
                  />
                </>
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-bold text-white">{totalEvents}</span>
              <span className="text-[10px] uppercase tracking-wide text-slate-400">Events</span>
            </div>
          </div>

          <div className="w-full space-y-2.5 text-xs sm:w-auto">
            <div className="flex items-center justify-between gap-5">
              <span className="flex items-center gap-2 text-slate-300">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Verified Jobs
              </span>
              <span className="font-mono font-bold text-white">{verifiedCount}</span>
            </div>
            <div className="flex items-center justify-between gap-5">
              <span className="flex items-center gap-2 text-slate-300">
                <span className="h-2.5 w-2.5 rounded-full bg-red-500" /> Bad Work Caught
              </span>
              <span className="font-mono font-bold text-white">{rejectedCount}</span>
            </div>
            <div className="flex items-center justify-between gap-5">
              <span className="flex items-center gap-2 text-slate-300">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Attacks Blocked
              </span>
              <span className="font-mono font-bold text-white">{blockedAttacks}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
