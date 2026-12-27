"use client";

import type { AgentProfile, TaskRecord } from "@/types/mesh";

interface LiveMeshGraphProps {
  agents: AgentProfile[];
  latestTask: TaskRecord | null;
  killSwitch: boolean;
}

const NODE_POS: Record<string, { x: number; y: number }> = {
  "scout-alpha": { x: 130, y: 150 },
  "analyst-nova": { x: 400, y: 80 },
  "analyst-backup": { x: 400, y: 225 },
  "verifier-prime": { x: 670, y: 150 },
  "rogue-draft": { x: 400, y: 315 },
};

function nodeColor(agent: AgentProfile, killSwitch: boolean) {
  if (killSwitch || agent.status === "killed") return "#f59e0b";
  if (agent.is_sybil || agent.status === "suspended") return "#ef4444";
  if (agent.id === "rogue-draft") return "#f97316";
  return "#10b981";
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
    <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">Live Agent Topology & Trust Flow</h2>
          <p className="text-xs text-slate-400">
            Signed Ed25519 handoffs: Scout → Discovered Analyst → Verifier
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-400">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Active
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Killed
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-500" /> Suspended / Sybil
          </span>
        </div>
      </div>

      <svg viewBox="0 0 800 370" className="w-full rounded-xl bg-slate-900/60">
        {/* Background static links */}
        <line x1="130" y1="150" x2="400" y2="80" stroke="#1e293b" strokeWidth="2" />
        <line x1="130" y1="150" x2="400" y2="225" stroke="#1e293b" strokeWidth="2" />
        <line x1="400" y1="80" x2="670" y2="150" stroke="#1e293b" strokeWidth="2" />
        <line x1="400" y1="225" x2="670" y2="150" stroke="#1e293b" strokeWidth="2" />
        <line x1="400" y1="315" x2="670" y2="150" stroke="#334155" strokeWidth="1.5" strokeDasharray="4 4" />

        {/* Active animated handoff edges */}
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

        {/* Sybil ring indicator if fake review attack ran */}
        {sybilCount > 0 && (
          <g>
            <line x1="150" y1="315" x2="400" y2="315" stroke="#ef4444" strokeWidth="2" strokeDasharray="4 4" />
            <rect x="38" y="290" width="142" height="50" rx="10" fill="#450a0a" stroke="#ef4444" />
            <text x="109" y="311" textAnchor="middle" fill="#fecaca" fontSize="11" fontWeight="600">
              Sybil Ring ({sybilCount} bots)
            </text>
            <text x="109" y="328" textAnchor="middle" fill="#f87171" fontSize="10">
              Blocked · Weight 0.0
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
                x="-82"
                y="-34"
                width="164"
                height="68"
                rx="12"
                fill="#0f172a"
                stroke={color}
                strokeWidth="2"
              />
              <text x="0" y="-10" textAnchor="middle" fill="#f8fafc" fontSize="13" fontWeight="700">
                {agent.name}
              </text>
              <text x="0" y="7" textAnchor="middle" fill="#94a3b8" fontSize="10">
                {agent.role.toUpperCase()} · {agent.status.toUpperCase()}
              </text>
              <text x="0" y="24" textAnchor="middle" fill={color} fontSize="11" fontWeight="600">
                Trust: {agent.trust_score.toFixed(1)} · Tasks: {agent.tasks_completed}
              </text>
            </g>
          );
        })}

        {/* Kill switch overlay */}
        {killSwitch && (
          <g>
            <rect x="260" y="15" width="280" height="32" rx="8" fill="#78350f" stroke="#f59e0b" />
            <text x="400" y="35" textAnchor="middle" fill="#fef3c7" fontSize="12" fontWeight="700">
              EMERGENCY KILL SWITCH ACTIVE — HALTED
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
