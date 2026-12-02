"""FarmBrain's conservative rules and optional OpenAI-compatible language layer."""
from __future__ import annotations

import json
import os
import re
import urllib.error
import urllib.request
from typing import Any


def assess_farm_question(question: str, readings: list[dict[str, Any]]) -> dict[str, Any]:
    """Return a conservative, traceable answer from current reading snapshots."""
    latest_by_zone: dict[str, dict[str, Any]] = {}
    for reading in readings:
        latest_by_zone.setdefault(str(reading["zone"]), reading)
    selected = sorted(
        latest_by_zone.values(),
        key=lambda item: (item.get("quality") == "suspect", item.get("temperature", 0) >= 30 and item.get("moisture", 100) < 40,
                          item.get("humidity", 0) >= 82, item.get("observed_at", "")),
        reverse=True,
    )[:4]
    normalized = re.sub(r"[^a-z0-9]+", " ", question.lower()).strip()
    candidates = [item for item in latest_by_zone.values()
                  if " " + re.sub(r"[^a-z0-9]+", " ", item["zone"].lower()).strip() + " " in " " + normalized + " "]
    greenhouse = re.search(r"\bgh\s*0*([0-9]+)\b", normalized)
    if not candidates and greenhouse:
        candidates = [item for item in latest_by_zone.values()
                      if (match := re.search(r"\bgh\s*0*([0-9]+)\b", re.sub(r"[^a-z0-9]+", " ", item["zone"].lower())))
                      and match[1] == greenhouse[1]]
    if len(candidates) > 1 or (greenhouse and not candidates):
        return {"answer": "Please name one complete greenhouse and zone from the available readings: " + ", ".join(item["zone"] for item in candidates or latest_by_zone.values()),
                "mode": "rules", "model": None, "evidence": [], "actions": ["Name the complete greenhouse and zone."],
                "uncertainty": "No zone-specific assessment has been made.", "provider_disclosure": None}
    if candidates:
        selected = candidates
    evidence = [
        f"{item['zone']}: {item['temperature']:.1f}°C, RH {item['humidity']:.0f}%, substrate moisture {item['moisture']:.0f}%, EC {item['ec']:.2f} mS/cm; quality {item['quality']}; observed {item['observed_at']} ({item['source']})."
        for item in selected
    ]
    if not selected:
        answer = "I don’t have any sensor readings recorded for this organisation yet. Add or refresh readings, then ask again. I can’t assess crop condition from missing data."
        actions = ["Collect a current reading and inspect the affected plants."]
    else:
        focus = selected[0]
        if focus.get("quality") != "valid":
            answer = f"The latest reading for {focus['zone']} is marked suspect, so treat it as untrusted. A sensor issue is plausible; this does not establish the crop condition. Compare a second instrument and inspect the substrate manually before changing irrigation."
            actions = ["Check probe placement, calibration and connection.", "Take an independent manual measurement before adjusting equipment."]
        elif focus.get("temperature", 0) >= 30 and focus.get("moisture", 100) < 40:
            answer = f"{focus['zone']} has a simulated/recorded combination of elevated temperature and low substrate moisture. Heat or water stress is plausible, but these readings do not confirm a diagnosis. Verify the probe, inspect plants and check irrigation flow before choosing an intervention."
            actions = ["Manually verify substrate moisture and check irrigation flow.", "Inspect plants and confirm sensor placement/calibration.", "Record the inspection in RootTrace before changing a setpoint."]
        elif focus.get("humidity", 0) >= 82:
            answer = f"Relative humidity in {focus['zone']} is high in the latest available reading. Ventilation, sensor placement and local air movement are possible explanations. Humidity alone cannot diagnose disease; inspect leaves and verify the sensor."
            actions = ["Check sensor location and compare with a second hygrometer.", "Inspect leaves and ventilation; record observations without labelling disease as confirmed."]
        else:
            answer = f"The latest available reading for {focus['zone']} does not cross the demo watch rules for heat with low moisture or high humidity. These generic checks are not validated tomato thresholds. Review crop stage, zone baselines and plant observations before concluding conditions are safe."
            actions = ["Compare with a calibrated local instrument and crop-stage guidance.", "Record plant observations and monitor the next readings."]
    result = {
        "answer": answer,
        "mode": "rules",
        "model": None,
        "evidence": evidence,
        "actions": actions,
        "uncertainty": "Readings can be simulated or stale; generic rules are not validated diagnoses. No yield, cost or causal estimate is supported here.",
        "provider_disclosure": None,
    }
    if os.environ.get("CULTIVAIQ_AI_PROVIDER_BASE_URL") and os.environ.get("CULTIVAIQ_AI_MODEL"):
        return _optional_language_response(question, result)
    return result


def _optional_language_response(question: str, rules_result: dict[str, Any]) -> dict[str, Any]:
    """Use a configured OpenAI-compatible endpoint to phrase, not replace, rule results."""
    base_url = os.environ["CULTIVAIQ_AI_PROVIDER_BASE_URL"].rstrip("/")
    model = os.environ["CULTIVAIQ_AI_MODEL"]
    api_key = os.environ.get("CULTIVAIQ_AI_API_KEY", "")
    if not api_key:
        return rules_result
    body = {
        "model": model,
        "temperature": 0.1,
        "max_tokens": 350,
        "messages": [
            {"role": "system", "content": (
                "You are CultivaIQ FarmBrain, a cautious greenhouse tomato farm assistant. "
                "Use only the supplied FarmGuardian rule assessment and evidence. Do not diagnose disease, "
                "invent thresholds, yields, costs, supplier facts, probabilities or causal claims. "
                "Keep uncertainty and human verification explicit. Never issue equipment commands or chemical treatment instructions. "
                "Return concise plain text."
            )},
            {"role": "user", "content": json.dumps({"question": question, "rule_assessment": rules_result}, ensure_ascii=False)},
        ],
    }
    request = urllib.request.Request(
        f"{base_url}/chat/completions",
        data=json.dumps(body).encode(),
        headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=12) as response:
            payload = json.loads(response.read(256_000))
        content = payload["choices"][0]["message"]["content"]
        if not isinstance(content, str) or not content.strip() or len(content) > 3000:
            return rules_result
        return {**rules_result, "answer": content.strip(), "mode": "rules+language-model", "model": model,
                "provider_disclosure": "A brief evidence summary and your question were sent to the configured AI provider."}
    except (OSError, urllib.error.URLError, TimeoutError, ValueError, KeyError, IndexError, TypeError):
        return rules_result
