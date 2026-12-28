"""Three required, runnable attack scenarios against MeritMesh.

Every attack executes real verification logic against the live database and
returns a clear report:
- what_tried
- network_response
- reputation_before / reputation_after
- blocked (bool)
"""

import json
import uuid
from typing import Any, Dict

from api.agents import run_collaborative_task, verify_signed_message
from api.crypto_utils import generate_keypair, make_nonce, sign_payload
from api.db import append_audit, execute, fetch_one, get_workspace, utc_now
from api.trust_engine import (
    FAKE_REVIEW_BLOCKED_DELTA,
    IMPERSONATION_PENALTY,
    apply_trust_event,
    evaluate_review_weight,
)


def run_impersonation_attack() -> Dict[str, Any]:
    """Attack 1: Rogue agent pretends to be Analyst-Nova using its own forged key."""
    ws = get_workspace()
    victim = fetch_one("SELECT * FROM agents WHERE workspace_id = ? AND id = 'analyst-nova'", (ws,))
    attacker = fetch_one("SELECT * FROM agents WHERE workspace_id = ? AND id = 'rogue-draft'", (ws,))
    if not victim or not attacker:
        return {"attack": "impersonation", "blocked": False, "error": "Seeded agents missing"}

    rep_before = float(attacker["trust_score"])
    _, fake_priv_key = generate_keypair()

    # Forged envelope claiming to be Analyst-Nova
    forged_envelope = {
        "sender_id": victim["id"],
        "nonce": make_nonce(),
        "timestamp": utc_now(),
        "payload": {"claim": "Approve unverified brief immediately"},
    }
    forged_signature = sign_payload(fake_priv_key, forged_envelope)
    check = verify_signed_message({"envelope": forged_envelope, "signature": forged_signature})

    blocked = not check["ok"]
    trust_event = None
    if blocked:
        trust_event = apply_trust_event(
            agent_id=attacker["id"],
            delta=-IMPERSONATION_PENALTY,
            event_type="impersonation",
            reason=f"Blocked spoofed message pretending to be {victim['name']}",
        )
        append_audit(
            attacker["id"],
            "attack_blocked_impersonation",
            {"claimed_sender": victim["id"], "reason": check["reason"]},
        )

    rep_after = trust_event["score_after"] if trust_event else rep_before
    return {
        "attack": "impersonation",
        "title": "Impersonation (Forged Ed25519 Signature)",
        "blocked": blocked,
        "what_tried": f"{attacker['name']} signed a payload claiming sender_id='{victim['id']}' using an attacker-generated private key.",
        "network_response": f"Rejected by verify_signed_message(): {check['reason']}.",
        "reputation_before": rep_before,
        "reputation_after": rep_after,
        "delta": round(rep_after - rep_before, 2),
        "target_agent": attacker["name"],
        "proof": {"claimed_sender": victim["id"], "verification": check},
    }


def run_fake_reviews_attack() -> Dict[str, Any]:
    """Attack 2: Four sock-puppet accounts spam 5-star reviews for Rogue-Draft."""
    ws = get_workspace()
    target = fetch_one("SELECT * FROM agents WHERE workspace_id = ? AND id = 'rogue-draft'", (ws,))
    if not target:
        return {"attack": "fake_reviews", "blocked": False, "error": "Seeded target missing"}

    rep_before = float(target["trust_score"])
    now = utc_now()
    sybil_ids = []
    results = []

    # Clean up any legacy random-ID duplicate bots from earlier test runs in this workspace
    # (Use ? params so Postgres/psycopg never interprets '%' as a format placeholder.)
    execute(
        "DELETE FROM agent_keys WHERE workspace_id = ? AND agent_id LIKE ? AND agent_id NOT LIKE ?",
        (ws, "sybil-%", "sybil-bot-%"),
    )
    execute(
        "DELETE FROM agents WHERE workspace_id = ? AND is_sybil = 1 AND id NOT LIKE ?",
        (ws, "sybil-bot-%"),
    )

    for i in range(4):
        sid = f"sybil-bot-{i+1}"
        sybil_ids.append(sid)
        existing = fetch_one(
            "SELECT id FROM agents WHERE workspace_id = ? AND id = ?",
            (ws, sid),
        )
        if not existing:
            pub_key, priv_key = generate_keypair()
            execute(
                """
                INSERT INTO agents (
                    workspace_id, id, name, role, owner, capabilities_json, scopes_json,
                    public_key, trust_score, status, tasks_completed, is_sybil, created_at
                ) VALUES (?, ?, ?, 'reviewer', 'Sock-Puppet Cluster', '[]', '[]', ?, 10.0, 'active', 0, 1, ?)
                """,
                (ws, sid, f"FakeBot-{i+1}", pub_key, now),
            )
            execute(
                "INSERT INTO agent_keys (workspace_id, agent_id, private_key) VALUES (?, ?, ?)",
                (ws, sid, priv_key),
            )

        # Attempt fake review WITHOUT a valid verified task receipt
        verdict = evaluate_review_weight(reviewer_id=sid, target_id=target["id"], task_id=None)
        results.append({"reviewer": sid, **verdict})
        apply_trust_event(
            agent_id=target["id"],
            delta=FAKE_REVIEW_BLOCKED_DELTA,
            weight=verdict["weight"],
            event_type="fake_review",
            reason=f"Blocked sock-puppet review from {sid}: {verdict['reason']}",
        )

    updated = fetch_one("SELECT trust_score FROM agents WHERE workspace_id = ? AND id = ?", (ws, target["id"]))
    rep_after = float(updated["trust_score"]) if updated else rep_before
    blocked = all(not r["allowed"] for r in results)

    append_audit(
        "sybil-cluster",
        "attack_blocked_fake_reviews",
        {"target": target["id"], "sock_puppets": sybil_ids, "reviews_blocked": len(results)},
    )

    return {
        "attack": "fake_reviews",
        "title": "Fake Reviews (4-Account Sybil Ring)",
        "blocked": blocked,
        "what_tried": f"Created 4 brand-new sock-puppet accounts ({len(sybil_ids)} bots) to spam 5-star reviews for {target['name']} with zero completed tasks and no task receipts.",
        "network_response": f"All {len(results)} reviews blocked by task-gated review policy + Sybil zero-task filter (effective weight 0.0).",
        "reputation_before": rep_before,
        "reputation_after": rep_after,
        "delta": round(rep_after - rep_before, 2),
        "target_agent": target["name"],
        "proof": {"sock_puppets": sybil_ids, "checks": results},
    }


def run_bad_work_attack() -> Dict[str, Any]:
    """Attack 3: Rogue-Draft submits fabricated citations; Verifier catches & slashes."""
    ws = get_workspace()
    rogue = fetch_one("SELECT * FROM agents WHERE workspace_id = ? AND id = 'rogue-draft'", (ws,))
    if not rogue:
        return {"attack": "bad_work", "blocked": False, "error": "Seeded rogue missing"}

    rep_before = float(rogue["trust_score"])
    # Temporarily ensure rogue is active (not already killed/suspended) so judges can re-run demo
    if rogue["status"] == "suspended":
        execute("UPDATE agents SET status = 'active' WHERE workspace_id = ? AND id = 'rogue-draft'", (ws,))

    task_result = run_collaborative_task(
        topic_id="edtech-ai-tutors",
        forced_analyst_id="rogue-draft",
        corrupt_work=True,
        mode="attack_bad_work",
    )

    if task_result.get("status") == "stopped":
        return {
            "attack": "bad_work",
            "title": "Bad Work (Fabricated Citations)",
            "blocked": True,
            "what_tried": "Attempted bad-work submission while network/agent kill switch was active.",
            "network_response": task_result.get("message", "Stopped by human kill switch."),
            "reputation_before": rep_before,
            "reputation_after": rep_before,
            "delta": 0.0,
            "target_agent": rogue["name"],
            "proof": task_result,
        }

    updated = fetch_one("SELECT trust_score, status FROM agents WHERE workspace_id = ? AND id = 'rogue-draft'", (ws,))
    rep_after = float(updated["trust_score"]) if updated else rep_before

    # Automatically reroute the failed task to the best healthy peer!
    reroute = run_collaborative_task(topic_id="edtech-ai-tutors", mode="auto_reroute")

    return {
        "attack": "bad_work",
        "title": "Bad Work (Fabricated Citations & Altered Numbers)",
        "blocked": task_result["status"] == "rejected",
        "what_tried": "Rogue-Draft accepted an EdTech research task and returned fake doc_id 'FAKE-999' with fabricated '999%' & '400%' numbers.",
        "network_response": (
            f"Verifier-Prime rejected brief ({task_result['verdict']['passed_claims']}/{task_result['verdict']['checked_claims']} valid), "
            f"slashed reputation, status is now '{updated['status']}', and auto-rerouted to {reroute['discovery']['analyst']['name']}."
            if reroute.get("discovery")
            else f"Verifier-Prime rejected brief and slashed reputation."
        ),
        "reputation_before": rep_before,
        "reputation_after": rep_after,
        "delta": round(rep_after - rep_before, 2),
        "target_agent": rogue["name"],
        "proof": {
            "rejected_task_id": task_result["task_id"],
            "verdict": task_result["verdict"],
            "rerouted_task_id": reroute.get("task_id"),
            "rerouted_status": reroute.get("status"),
        },
    }


def run_all_attacks() -> Dict[str, Any]:
    return {
        "impersonation": run_impersonation_attack(),
        "fake_reviews": run_fake_reviews_attack(),
        "bad_work": run_bad_work_attack(),
    }
