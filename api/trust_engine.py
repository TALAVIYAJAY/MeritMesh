"""Simple, transparent reputation & Sybil-resistance engine.

All tunable trust rules sit right at the top so they are easy to explain
and modify live during the final round.
"""

from typing import Any, Dict, Optional

from api.db import execute, fetch_one, utc_now

# --- Tunable Reputation Constants (edit here during live demo) ---
MIN_TRUST_SCORE = 0.0
MAX_TRUST_SCORE = 100.0
SUSPEND_THRESHOLD = 30.0
MIN_TRUST_TO_ACCEPT_TASK = 35.0

TASK_VERIFIED_REWARD = 4.0
BAD_WORK_PENALTY = 15.0
IMPERSONATION_PENALTY = 10.0
FAKE_REVIEW_BLOCKED_DELTA = 0.0
SYBIL_REVIEW_WEIGHT = 0.01


def _clamp(score: float) -> float:
    return round(max(MIN_TRUST_SCORE, min(MAX_TRUST_SCORE, score)), 2)


def apply_trust_event(
    agent_id: str,
    delta: float,
    event_type: str,
    reason: str,
    task_id: Optional[str] = None,
    weight: float = 1.0,
) -> Dict[str, Any]:
    """Update an agent's trust score and write an immutable ledger row."""
    agent = fetch_one("SELECT id, trust_score, status FROM agents WHERE id = ?", (agent_id,))
    if not agent:
        return {"error": f"Unknown agent: {agent_id}"}

    score_before = float(agent["trust_score"])
    effective_delta = round(delta * weight, 2)
    score_after = _clamp(score_before + effective_delta)

    new_status = agent["status"]
    if new_status != "killed" and score_after < SUSPEND_THRESHOLD:
        new_status = "suspended"

    execute(
        "UPDATE agents SET trust_score = ?, status = ? WHERE id = ?",
        (score_after, new_status, agent_id),
    )
    execute(
        """
        INSERT INTO trust_events (
            agent_id, task_id, delta, score_before, score_after,
            weight, event_type, reason, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            agent_id,
            task_id,
            effective_delta,
            score_before,
            score_after,
            weight,
            event_type,
            reason,
            utc_now(),
        ),
    )
    return {
        "agent_id": agent_id,
        "score_before": score_before,
        "score_after": score_after,
        "delta": effective_delta,
        "weight": weight,
        "status": new_status,
        "event_type": event_type,
        "reason": reason,
    }


def evaluate_review_weight(
    reviewer_id: str,
    target_id: str,
    task_id: Optional[str],
) -> Dict[str, Any]:
    """Determine if a review is allowed and how much weight it should carry.

    Rules (why fake reviews are hard to cheat):
    1. No self-reviews.
    2. Must reference a verified task receipt linking reviewer and target.
    3. New accounts (tasks_completed == 0) or flagged Sybil accounts get ~0 weight.
    """
    if reviewer_id == target_id:
        return {"allowed": False, "weight": 0.0, "reason": "Self-review blocked"}

    reviewer = fetch_one(
        "SELECT id, trust_score, tasks_completed, is_sybil FROM agents WHERE id = ?",
        (reviewer_id,),
    )
    if not reviewer:
        return {"allowed": False, "weight": 0.0, "reason": "Unknown reviewer"}

    if not task_id:
        return {
            "allowed": False,
            "weight": 0.0,
            "reason": "Missing verified task receipt (task-gated review policy)",
        }

    task = fetch_one(
        "SELECT id, status, receipt_hash, scout_id, analyst_id, verifier_id FROM tasks WHERE id = ?",
        (task_id,),
    )
    if not task or task["status"] != "verified" or not task["receipt_hash"]:
        return {
            "allowed": False,
            "weight": 0.0,
            "reason": "Referenced task has no verified receipt",
        }

    participants = {task["scout_id"], task["analyst_id"], task["verifier_id"]}
    if reviewer_id not in participants or target_id not in participants:
        return {
            "allowed": False,
            "weight": 0.0,
            "reason": "Reviewer and target did not collaborate on this task",
        }

    if reviewer["is_sybil"] or reviewer["tasks_completed"] == 0:
        return {
            "allowed": False,
            "weight": SYBIL_REVIEW_WEIGHT,
            "reason": "Reviewer flagged as unverified/Sybil account (zero prior completed tasks)",
        }

    weight = round(min(1.0, max(0.1, float(reviewer["trust_score"]) / 100.0)), 2)
    return {"allowed": True, "weight": weight, "reason": "Verified receipt & trusted reviewer"}
