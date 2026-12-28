"""3-agent collaboration engine: Discovery + Scout -> Analyst -> Verifier.

Uses Gemini 3.1 Flash Lite (`gemini-3.1-flash-lite`) when GEMINI_API_KEY is
configured, and safely falls back to deterministic synthesis otherwise so demos
never break.
"""

import json
import os
import uuid
from typing import Any, Dict, List, Optional

from api.corpus import get_evidence, get_topic
from api.crypto_utils import make_nonce, sha256_hex, sign_payload, verify_signature
from api.db import (
    append_audit,
    execute,
    fetch_all,
    fetch_one,
    get_workspace,
    is_kill_switch_active,
    record_nonce,
    utc_now,
)
from api.trust_engine import (
    BAD_WORK_PENALTY,
    MIN_TRUST_TO_ACCEPT_TASK,
    TASK_VERIFIED_REWARD,
    apply_trust_event,
)

GEMINI_MODEL = "gemini-3.1-flash-lite"


def _get_private_key(agent_id: str) -> str:
    row = fetch_one(
        "SELECT private_key FROM agent_keys WHERE workspace_id = ? AND agent_id = ?",
        (get_workspace(), agent_id),
    )
    return row["private_key"] if row else ""


def _signed_message(sender_id: str, payload: Dict[str, Any]) -> Dict[str, Any]:
    envelope = {
        "sender_id": sender_id,
        "nonce": make_nonce(),
        "timestamp": utc_now(),
        "payload": payload,
    }
    signature = sign_payload(_get_private_key(sender_id), envelope)
    return {"envelope": envelope, "signature": signature}


def verify_signed_message(message: Dict[str, Any]) -> Dict[str, Any]:
    """Verify sender identity (Ed25519) + single-use nonce (anti-replay)."""
    envelope = message.get("envelope", {})
    signature = message.get("signature", "")
    sender_id = envelope.get("sender_id", "")
    nonce = envelope.get("nonce", "")

    agent = fetch_one(
        "SELECT id, public_key, status FROM agents WHERE workspace_id = ? AND id = ?",
        (get_workspace(), sender_id),
    )
    if not agent:
        return {"ok": False, "reason": f"Unknown sender agent '{sender_id}'"}
    if agent["status"] == "killed":
        return {"ok": False, "reason": f"Agent '{sender_id}' is stopped by human kill switch"}
    if not nonce:
        return {"ok": False, "reason": "Missing nonce (replay protection)"}
    if not verify_signature(agent["public_key"], envelope, signature):
        return {"ok": False, "reason": "Invalid Ed25519 signature for claimed sender"}
    if not record_nonce(nonce):
        return {"ok": False, "reason": f"Replayed nonce '{nonce}' rejected"}
    return {"ok": True, "sender_id": sender_id, "reason": "Signature and nonce verified"}


def discover_agent(
    required_capability: str,
    required_role: Optional[str] = None,
    exclude_ids: Optional[List[str]] = None,
) -> Optional[Dict[str, Any]]:
    """Autonomous discovery: pick the highest-trust active agent matching role & capability."""
    excluded = set(exclude_ids or [])
    candidates = fetch_all(
        "SELECT * FROM agents WHERE workspace_id = ? AND status = 'active' AND is_sybil = 0 ORDER BY trust_score DESC",
        (get_workspace(),),
    )
    for agent in candidates:
        if agent["id"] in excluded:
            continue
        if required_role and agent["role"] != required_role:
            continue
        if float(agent["trust_score"]) < MIN_TRUST_TO_ACCEPT_TASK:
            continue
        caps = json.loads(agent["capabilities_json"])
        if required_capability in caps:
            return agent
    return None


def _draft_brief_with_gemini(topic: Dict[str, str], evidence: List[Dict[str, str]]) -> Optional[Dict[str, Any]]:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return None
    try:
        from google import genai

        client = genai.Client(api_key=api_key)
        prompt = (
            "You are Analyst-Nova in a verified AI agent network.\n"
            f"Topic: {topic['title']}\nTask: {topic['prompt']}\n"
            "Evidence (use ONLY these facts and exact doc_id values):\n"
            f"{json.dumps(evidence, indent=2)}\n\n"
            "Return ONLY valid JSON with keys:\n"
            '{"summary": "1 concise sentence", "claims": [{"text": "claim containing the key_fact", "doc_id": "EDU-101"}]}\n'
            "Include exactly 3 claims, one for each evidence doc."
        )
        resp = client.models.generate_content(model=GEMINI_MODEL, contents=prompt)
        text = (resp.text or "").strip()
        if text.startswith("```"):
            text = text.strip("`").replace("json\n", "", 1).strip()
        parsed = json.loads(text)
        if "summary" in parsed and isinstance(parsed.get("claims"), list) and parsed["claims"]:
            parsed["engine"] = GEMINI_MODEL
            return parsed
    except Exception:
        return None
    return None


def _draft_brief_fallback(topic: Dict[str, str], evidence: List[Dict[str, str]]) -> Dict[str, Any]:
    return {
        "summary": f"Verified synthesis for {topic['title']} grounded in {len(evidence)} source documents.",
        "claims": [
            {"text": doc["snippet"], "doc_id": doc["doc_id"]}
            for doc in evidence
        ],
        "engine": "deterministic-fallback",
    }


def verify_brief(brief: Dict[str, Any], evidence: List[Dict[str, str]]) -> Dict[str, Any]:
    """Deterministic independent citation & fact checker run by Verifier-Prime."""
    evidence_by_id = {d["doc_id"]: d for d in evidence}
    claims = brief.get("claims", [])
    checks = []
    passed_count = 0

    for idx, claim in enumerate(claims):
        doc_id = str(claim.get("doc_id", "")).strip()
        text = str(claim.get("text", "")).strip()
        doc = evidence_by_id.get(doc_id)
        if not doc:
            checks.append(
                {
                    "claim_index": idx,
                    "doc_id": doc_id,
                    "passed": False,
                    "reason": f"Fabricated or unknown doc_id '{doc_id}'",
                }
            )
            continue

        key_fact = doc["key_fact"].lower()
        if key_fact not in text.lower():
            checks.append(
                {
                    "claim_index": idx,
                    "doc_id": doc_id,
                    "passed": False,
                    "reason": f"Missing or altered key fact '{doc['key_fact']}' from {doc_id}",
                }
            )
            continue

        passed_count += 1
        checks.append(
            {
                "claim_index": idx,
                "doc_id": doc_id,
                "passed": True,
                "reason": f"Matched source {doc_id} (hash {doc['content_hash']})",
            }
        )

    all_ok = len(claims) > 0 and passed_count == len(claims)
    return {
        "passed": all_ok,
        "checked_claims": len(claims),
        "passed_claims": passed_count,
        "checks": checks,
    }


def run_collaborative_task(
    topic_id: str,
    forced_analyst_id: Optional[str] = None,
    corrupt_work: bool = False,
    mode: str = "normal",
) -> Dict[str, Any]:
    """Run one complete 3-agent task: Scout -> Analyst -> Verifier."""
    if is_kill_switch_active():
        append_audit("human-kill-switch", "task_blocked", {"topic_id": topic_id})
        return {
            "status": "stopped",
            "reason_code": "kill_switch",
            "message": "Emergency Stop is active. Click Resume in the top-right header to continue.",
        }

    topic = get_topic(topic_id)
    evidence = get_evidence(topic["id"])
    task_id = f"task-{uuid.uuid4().hex[:8]}"

    # 1. Autonomous Discovery with strict role separation (no human picking unless attack injects rogue)
    scout = discover_agent("corpus_search", required_role="scout")
    analyst = (
        fetch_one(
            "SELECT * FROM agents WHERE workspace_id = ? AND id = ?",
            (get_workspace(), forced_analyst_id),
        )
        if forced_analyst_id
        else discover_agent("brief_synthesis", required_role="analyst")
    )
    verifier = discover_agent("citation_audit", required_role="verifier")

    if not scout or not analyst or not verifier:
        missing = []
        if not scout:
            missing.append("Scout-Alpha (Fact Gatherer)")
        if not analyst:
            missing.append("Summary Writer (Analyst-Nova / Analyst-Vega)")
        if not verifier:
            missing.append("Verifier-Prime (Fact Checker)")
        names = ", ".join(missing)
        verb = "are" if len(missing) > 1 else "is"
        return {
            "status": "stopped",
            "reason_code": "agent_unavailable",
            "missing_agents": missing,
            "message": f"Cannot run task because {names} {verb} paused or suspended. Open the Agents tab and click Resume Agent to continue.",
            "available": {
                "scout": scout["id"] if scout else None,
                "analyst": analyst["id"] if analyst else None,
                "verifier": verifier["id"] if verifier else None,
            },
        }

    if analyst["status"] == "killed":
        return {
            "status": "stopped",
            "message": f"Selected analyst '{analyst['id']}' is frozen by human kill switch.",
        }

    # 2. Scout signs & sends evidence handoff
    scout_msg = _signed_message(
        scout["id"],
        {"task_id": task_id, "topic_id": topic["id"], "doc_ids": [d["doc_id"] for d in evidence]},
    )
    scout_check = verify_signed_message(scout_msg)
    if not scout_check["ok"]:
        return {"status": "rejected", "message": scout_check["reason"]}

    # 3. Analyst drafts the research brief (Gemini 3.1 Flash Lite or fallback)
    if corrupt_work:
        brief = {
            "summary": f"Fabricated brief for {topic['title']} submitted by rogue agent.",
            "claims": [
                {
                    "text": "Unverified study claims AI tutors increased scores by 999% overnight.",
                    "doc_id": "FAKE-999",
                },
                {
                    "text": "Misquoted report states battery prices rose by 400%.",
                    "doc_id": evidence[0]["doc_id"],
                },
            ],
            "engine": "rogue-attack-payload",
        }
    else:
        brief = _draft_brief_with_gemini(topic, evidence) or _draft_brief_fallback(topic, evidence)

    analyst_msg = _signed_message(
        analyst["id"],
        {"task_id": task_id, "brief_hash": sha256_hex(brief)[:16]},
    )
    analyst_check = verify_signed_message(analyst_msg)
    if not analyst_check["ok"]:
        return {"status": "rejected", "message": analyst_check["reason"]}

    # 4. Verifier checks every claim against source corpus
    verdict = verify_brief(brief, evidence)
    now = utc_now()
    trust_updates = []
    receipt_hash = ""
    status = "verified" if verdict["passed"] else "rejected"

    if verdict["passed"]:
        receipt_payload = {
            "task_id": task_id,
            "topic_id": topic["id"],
            "participants": [scout["id"], analyst["id"], verifier["id"]],
            "brief_hash": sha256_hex(brief),
            "verdict": "PASS",
        }
        receipt_hash = sha256_hex(receipt_payload)[:24]
        for participant in (scout, analyst, verifier):
            execute(
                "UPDATE agents SET tasks_completed = tasks_completed + 1 WHERE workspace_id = ? AND id = ?",
                (get_workspace(), participant["id"]),
            )
            trust_updates.append(
                apply_trust_event(
                    agent_id=participant["id"],
                    delta=TASK_VERIFIED_REWARD,
                    event_type="task_verified",
                    reason=f"Verified brief for '{topic['title']}'",
                    task_id=task_id,
                )
            )
    else:
        trust_updates.append(
            apply_trust_event(
                agent_id=analyst["id"],
                delta=-BAD_WORK_PENALTY,
                event_type="bad_work",
                reason=f"Failed citation audit on '{topic['title']}' ({verdict['passed_claims']}/{verdict['checked_claims']} valid)",
                task_id=task_id,
            )
        )

    execute(
        """
        INSERT INTO tasks (
            workspace_id, id, topic_id, topic_title, status, scout_id, analyst_id, verifier_id,
            brief_json, verdict_json, receipt_hash, mode, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            get_workspace(),
            task_id,
            topic["id"],
            topic["title"],
            status,
            scout["id"],
            analyst["id"],
            verifier["id"],
            json.dumps(brief),
            json.dumps(verdict),
            receipt_hash,
            mode,
            now,
        ),
    )

    append_audit(
        verifier["id"],
        "task_verified" if verdict["passed"] else "task_rejected_bad_work",
        {
            "task_id": task_id,
            "topic": topic["title"],
            "route": [scout["id"], analyst["id"], verifier["id"]],
            "passed_claims": f"{verdict['passed_claims']}/{verdict['checked_claims']}",
            "receipt_hash": receipt_hash or None,
        },
    )

    return {
        "task_id": task_id,
        "topic": topic,
        "status": status,
        "discovery": {
            "scout": {"id": scout["id"], "name": scout["name"], "trust": scout["trust_score"]},
            "analyst": {"id": analyst["id"], "name": analyst["name"], "trust": analyst["trust_score"]},
            "verifier": {"id": verifier["id"], "name": verifier["name"], "trust": verifier["trust_score"]},
        },
        "evidence": evidence,
        "brief": brief,
        "verdict": verdict,
        "receipt_hash": receipt_hash,
        "trust_updates": trust_updates,
        "created_at": now,
    }
