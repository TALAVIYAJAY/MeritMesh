"""Curated synthetic knowledge corpus for verified research briefs.

Keeping a small local corpus makes verification 100% deterministic, fast,
and immune to external website changes during judging.
"""

from typing import Dict, List

from api.crypto_utils import sha256_hex

TOPICS: List[Dict[str, str]] = [
    {
        "id": "edtech-ai-tutors",
        "title": "AI Tutors in K-12 Classrooms",
        "prompt": "Summarize measurable outcomes and safeguards for AI tutoring tools in K-12 schools.",
    },
    {
        "id": "grid-battery-storage",
        "title": "Grid-Scale Battery Storage",
        "prompt": "Summarize cost trends, reliability benefits, and safety standards for grid batteries.",
    },
    {
        "id": "chip-packaging-2026",
        "title": "Advanced Semiconductor Packaging",
        "prompt": "Summarize why chiplet packaging matters for AI compute efficiency and supply resilience.",
    },
    {
        "id": "urban-heat-cooling",
        "title": "Urban Heat Mitigation & Passive Cooling",
        "prompt": "Summarize proven low-energy strategies cities use to lower peak summer temperatures.",
    },
]

DOCS: Dict[str, List[Dict[str, str]]] = {
    "edtech-ai-tutors": [
        {
            "doc_id": "EDU-101",
            "title": "Hint-First Tutoring Field Study (Synthetic)",
            "snippet": "In a 12-week pilot across 18 middle schools, hint-first AI tutors improved math quiz accuracy by 14% compared with answer-only tools.",
            "key_fact": "14%",
        },
        {
            "doc_id": "EDU-102",
            "title": "Teacher Oversight Protocol (Synthetic)",
            "snippet": "Districts requiring teacher review of weekly AI mastery flags saw 32% fewer unresolved misconceptions before unit exams.",
            "key_fact": "32%",
        },
        {
            "doc_id": "EDU-103",
            "title": "Student Privacy Baseline (Synthetic)",
            "snippet": "Zero-retention session proxies reduced personally identifiable student fields stored in third-party logs by 95%.",
            "key_fact": "95%",
        },
    ],
    "grid-battery-storage": [
        {
            "doc_id": "GRD-201",
            "title": "LFP Pack Cost Report (Synthetic)",
            "snippet": "Utility-scale LFP battery pack prices dropped 28% between 2022 and 2025, enabling four-hour evening peak shifting.",
            "key_fact": "28%",
        },
        {
            "doc_id": "GRD-202",
            "title": "Frequency Response Benchmark (Synthetic)",
            "snippet": "Battery inverters respond to grid frequency dips in under 150 milliseconds, far faster than gas peaker turbines.",
            "key_fact": "150 milliseconds",
        },
        {
            "doc_id": "GRD-203",
            "title": "Thermal Safety Standard (Synthetic)",
            "snippet": "Cell-level thermal barrier certification cut propagation incidents in tested container enclosures by 80%.",
            "key_fact": "80%",
        },
    ],
    "chip-packaging-2026": [
        {
            "doc_id": "CHP-301",
            "title": "Chiplet Yield Analysis (Synthetic)",
            "snippet": "Splitting monolithic accelerators into smaller chiplets increased manufacturing die yield by 22% on leading-edge nodes.",
            "key_fact": "22%",
        },
        {
            "doc_id": "CHP-302",
            "title": "Interconnect Energy Study (Synthetic)",
            "snippet": "High-density silicon interposers lowered chip-to-memory data transfer energy per bit by 37% compared with organic substrates.",
            "key_fact": "37%",
        },
        {
            "doc_id": "CHP-303",
            "title": "Supply Chain Modularity Note (Synthetic)",
            "snippet": "Mixed-node packaging lets teams keep I/O dies on mature nodes, cutting tooling redesign cost by 18%.",
            "key_fact": "18%",
        },
    ],
    "urban-heat-cooling": [
        {
            "doc_id": "URB-401",
            "title": "Reflective Roof Trial (Synthetic)",
            "snippet": "High-albedo cool roofs lowered top-floor afternoon indoor temperatures by 3.2 degrees Celsius during heatwaves.",
            "key_fact": "3.2",
        },
        {
            "doc_id": "URB-402",
            "title": "Tree Canopy Microclimate Audit (Synthetic)",
            "snippet": "Neighborhoods with at least 30% shade canopy recorded 19% lower peak air-conditioning electricity demand.",
            "key_fact": "19%",
        },
        {
            "doc_id": "URB-403",
            "title": "Permeable Pavement Report (Synthetic)",
            "snippet": "Light-colored permeable walkways stored 25% less evening heat than dark asphalt streets in monitored blocks.",
            "key_fact": "25%",
        },
    ],
}


def get_topic(topic_id: str) -> Dict[str, str]:
    for topic in TOPICS:
        if topic["id"] == topic_id:
            return topic
    return TOPICS[0]


def get_evidence(topic_id: str) -> List[Dict[str, str]]:
    """Return source chunks with SHA-256 hashes for provenance."""
    raw_docs = DOCS.get(topic_id, DOCS[TOPICS[0]["id"]])
    return [
        {
            **doc,
            "content_hash": sha256_hex(doc["snippet"])[:16],
        }
        for doc in raw_docs
    ]
