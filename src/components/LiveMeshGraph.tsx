"use client";

import type { AgentProfile, TaskRecord } from "@/types/mesh";

interface LiveMeshGraphProps {
  agents: AgentProfile[];
  latestTask: TaskRecord | null;
  killSwitch: boolean;
}

const NODE_POS: Record<string, { x: number; y: number }> = {
  "scout-alpha": { x: 135, y: 155 },
  "analyst-nova": { x: 400, y: 80 },
  "analyst-backup": { x: 400, y: 225 },
  "verifier-prime": { x: 665, y: 155 },
  "rogue-draft": { x: 400, y: 315 },
};

function nodeColor(agent: AgentProfile, killSwitch: boolean) {
  if (killSwitch || agent.status === "killed") return "#f59e0b";
  if (agent.is_sybil || agent.status === "suspended") return "#ef4444";
  if (agent.id === "rogue-draft") return "#f97316";
  return "#10b981";
}

function statusLabel(agent: AgentProfile) {
  if (agent.status === "killed") return "Stopped";
  if (agent.status === "suspended") return "Suspended";
  return "Active";
}

export default function LiveMeshGraph({ agents, latestTask, killSwitch }: LiveMeshGraphProps) {
  const coreAgents = agents.filter((a) => NODE_POS[a.id]);
  const sybilCount = agents.filter((a) => a.is_sybil).length;

  const activeScout = latestTask?.scout_id ?? "scout-alpha";
  const activeAnalyst = latestTask?.analyst_id ?? "analyst-nova";
  const activeVerifier = latestTask?.verifier_id ?? "verifier-prime";
  const rejected = latestTask?.status === "rejected";

  const p1 = NODE_POS[activeScout] ?? NODE_POS["scout-alpha"];
  const p2 = NODE_POS[activeAnalyst] ?? NODE_POS["analyst-nova"];
  const p3 = NODE_POS[activeVerifier] ?? NODE_POS["verifier-prime"];

  return (
    <div className="rounded-2xl border border-slate-800/80 bg-slate-950/70 p-4 sm:p-5">
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-100 sm:text-base">
            Live Agent Network
          </h2>
          <p className="text-xs text-slate-400">
            Agents discover trusted peers and verify every handoff automatically.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-400">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Active
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Stopped
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-500" /> Blocked
          </span>
        </div>
      </div>

      {/* Scroll-safe container on very narrow phones */}
      <div className="overflow-x-auto rounded-xl bg-slate-900/60 p-1 sm:p-2">
        <svg viewBox="0 0 800 370" className="h-auto w-full min-w-[560px]">
          {/* Base links */}
          <line x1="135" y1="155" x2="400" y2="80" stroke="#1e293b" strokeWidth="2" />
          <line x1="135" y1="155" x2="400" y2="225" stroke="#1e293b" strokeWidth="2" />
          <line x1="400" y1="80" x2="665" y2="155" stroke="#1e293b" strokeWidth="2" />
          <line x1="400" y1="225" x2="665" y2="155" stroke="#1e293b" strokeWidth="2" />
          <line x1="400" y1="315" x2="665" y2="155" stroke="#334155" strokeWidth="1.5" strokeDasharray="4 4" />

          {/* Active handoff flow */}
          {!killSwitch && (
            <>
              <line
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={rejected ? "#ef4444" : "#10b981"}
                strokeWidth="3"
                className="mesh-flow"
              />
              <line
                x1={p2.x}
                y1={p2.y}
                x2={p3.x}
                y2={p3.y}
                stroke={rejected ? "#ef4444" : "#38bdf8"}
                strokeWidth="3"
                className="mesh-flow"
              />
            </>
          )}

          {/* Fake review cluster indicator */}
          {sybilCount > 0 && (
            <g>
              <line x1="185" y1="315" x2="318" y2="315" stroke="#ef4444" strokeWidth="2" strokeDasharray="4 4" />
              <rect x="40" y="288" width="150" height="54" rx="12" fill="#450a0a" stroke="#ef4444" strokeWidth="1.5" />
              <text x="115" y="311" textAnchor="middle" fill="#fecaca" fontSize="11.5" fontWeight="600">
                {sybilCount} Fake Accounts
              </text>
              <text x="115" y="328" textAnchor="middle" fill="#f87171" fontSize="10">
                Reviews Blocked
              </text>
            </g>
          )}

          {/* Agent nodes */}
          {coreAgents.map((agent) => {
            const pos = NODE_POS[agent.id];
            const color = nodeColor(agent, killSwitch);
            return (
              <g key={agent.id} transform={`translate(${pos.x}, ${pos.y})`}>
                <rect
                  x="-84"
                  y="-36"
                  width="168"
                  height="72"
                  rx="14"
                  fill="#0f172a"
                  stroke={color}
                  strokeWidth="2"
                />
                <text x="0" y="-11" textAnchor="middle" fill="#f8fafc" fontSize="13.5" fontWeight="700">
                  {agent.name}
                </text>
                <text x="0" y="7" textAnchor="middle" fill="#94a3b8" fontSize="10.5">
                  {agent.role.charAt(0).toUpperCase() + agent.role.slice(1)} · {statusLabel(agent)}
                </text>
                <text x="0" y="25" textAnchor="middle" fill={color} fontSize="11.5" fontWeight="600">
                  Trust {agent.trust_score.toFixed(1)} · {agent.tasks_completed} tasks
                </text>
              </g>
            );
          })}

          {killSwitch && (
            <g>
              <rect x="245" y="14" width="310" height="34" rx="10" fill="#78350f" stroke="#f59e0b" />
              <text x="400" y="35" textAnchor="middle" fill="#fef3c7" fontSize="12" fontWeight="700">
                Network Paused by Emergency Stop
              </text>
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}
