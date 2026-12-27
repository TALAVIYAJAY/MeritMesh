import type { AttackReport, AuditIntegrity, OverviewResponse } from "@/types/mesh";

const BASE = "/api/py";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

export function fetchOverview(): Promise<OverviewResponse> {
  return request<OverviewResponse>("/overview");
}

export function runTask(topic_id: string) {
  return request<Record<string, unknown>>("/tasks/run", {
    method: "POST",
    body: JSON.stringify({ topic_id }),
  });
}

export function triggerAttack(name: "impersonation" | "fake_reviews" | "bad_work") {
  return request<AttackReport>(`/attacks/${name}`, { method: "POST" });
}

export function triggerAllAttacks() {
  return request<Record<string, AttackReport>>("/attacks/all", { method: "POST" });
}

export function setAgentStatus(agentId: string, status: "active" | "killed") {
  return request<{ agent_id: string; status: string }>(`/agents/${agentId}/status`, {
    method: "POST",
    body: JSON.stringify({ status }),
  });
}

export function setGlobalKillSwitch(active: boolean) {
  return request<{ kill_switch: boolean }>("/control/kill-switch", {
    method: "POST",
    body: JSON.stringify({ active }),
  });
}

export function triggerHeartbeat() {
  return request<Record<string, unknown>>("/cron/tick", { method: "POST" });
}

export function verifyAuditChain() {
  return request<AuditIntegrity>("/audit/verify");
}

export function resetDemo() {
  return request<{ status: string }>("/demo/reset", { method: "POST" });
}
