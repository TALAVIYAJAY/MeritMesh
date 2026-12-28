"use client";

import type { AgentProfile, TaskRecord, TrustEvent } from "@/types/mesh";

interface NetworkChartsProps {
  agents: AgentProfile[];
  tasks: TaskRecord[];
  trustEvents: TrustEvent[];
}

function barColor(agent: AgentProfile) {
  if (agent.status === "killed") return "#f59e0b";
  if (agent.status === "suspended" || agent.trust_score < 30) return "#f43f5e";
  if (agent.id === "rogue-draft") return "#f97316";
  if (agent.trust_score >= 80) return "#10b981";
  return "#3b82f6";
}

function shortRole(agent: AgentProfile) {
  if (agent.id === "scout-alpha") return "Gatherer";
  if (agent.id === "analyst-nova") return "Writer";
  if (agent.id === "analyst-backup") return "Backup";
  if (agent.id === "verifier-prime") return "Checker";
  if (agent.id === "rogue-draft") return "Test";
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

  const r = 46;
  const circ = 2 * Math.PI * r;
  const safeTotal = totalEvents || 1;
  const verifiedLen = (verifiedCount / safeTotal) * circ;
  const rejectedLen = (rejectedCount / safeTotal) * circ;
  const blockedLen = (blockedAttacks / safeTotal) * circ;

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      {/* Left: Ranked Trust Leaderboard */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 shadow-sm sm:p-5 lg:col-span-7">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white">Trust Scores (0–100)</h3>
            <p className="text-xs text-slate-400">
              <span className="font-semibold text-emerald-400">+4</span> verified ·{" "}
              <span className="font-semibold text-rose-400">−10 / −15</span> penalty
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-0.5 text-[11px] font-medium text-rose-300">
            <span className="h-2 w-0.5 bg-rose-400" /> Auto-pause &lt; 30
          </span>
        </div>

        <div className="space-y-3">
          {mainAgents.map((agent, idx) => {
            const pct = Math.max(2, Math.min(100, agent.trust_score));
            const color = barColor(agent);
            return (
              <div
                key={agent.id}
                className="flex items-center gap-3 rounded-xl border border-slate-800/70 bg-slate-950/50 px-3 py-2"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-800 font-mono text-[11px] font-bold text-slate-300">
                  #{idx + 1}
                </span>
                <div className="w-28 shrink-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: color }}
                    />
                    <span className="truncate text-xs font-semibold text-white">{agent.name}</span>
                  </div>
                  <span className="text-[10px] text-slate-400">{shortRole(agent)}</span>
                </div>
                <div className="relative h-3 flex-1 overflow-hidden rounded-full bg-slate-800/90">
                  <div
                    className="h-full rounded-full transition-all duration-700 ease-out"
                    style={{
                      width: `${pct}%`,
                      background: `linear-gradient(90deg, ${color}99, ${color})`,
                    }}
                  />
                  <div
                    className="absolute inset-y-0 w-0.5 bg-rose-400/80"
                    style={{ left: "30%" }}
                    title="Auto-pause line at 30"
                  />
                </div>
                <div className="w-12 shrink-0 text-right font-mono text-xs font-bold text-white">
                  {agent.trust_score.toFixed(0)}
                  <span className="text-[10px] font-normal text-slate-500">/100</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right: Activity Breakdown Donut + Mini KPI Tiles */}
      <div className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/75 p-4 shadow-sm sm:p-5 lg:col-span-5">
        <div className="mb-3">
          <h3 className="text-sm font-bold text-white">Activity Breakdown</h3>
          <p className="text-xs text-slate-400">Verified jobs vs. blocked threats.</p>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center gap-5 sm:flex-row">
          <div className="relative h-32 w-32 shrink-0">
            <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90 drop-shadow">
              <circle cx="60" cy="60" r={r} fill="none" stroke="#1e293b" strokeWidth="12" />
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
                    stroke="#f43f5e"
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
              <span className="text-[10px] uppercase tracking-wider text-slate-400">Total</span>
            </div>
          </div>

          <div className="grid w-full gap-2 sm:w-auto sm:min-w-[155px]">
            <div className="flex items-center justify-between rounded-xl border border-emerald-500/25 bg-emerald-950/30 px-3 py-2 text-xs">
              <span className="text-emerald-200">Verified Jobs</span>
              <span className="font-mono text-sm font-bold text-emerald-300">{verifiedCount}</span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-rose-500/25 bg-rose-950/30 px-3 py-2 text-xs">
              <span className="text-rose-200">Bad Work</span>
              <span className="font-mono text-sm font-bold text-rose-300">{rejectedCount}</span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-amber-500/25 bg-amber-950/30 px-3 py-2 text-xs">
              <span className="text-amber-200">Attacks Blocked</span>
              <span className="font-mono text-sm font-bold text-amber-300">{blockedAttacks}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
