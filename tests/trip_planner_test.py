"""AI trip planner (works without an AI key using the built-in parser).
    python tests/trip_planner_test.py http://127.0.0.1:8001
"""
import sys

import requests

ROOT = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8001"
B = ROOT + "/api"
fails = []


def check(name, cond, extra=""):
    print(("OK  " if cond else "BAD ") + name + ("" if cond else f"  {extra}"))
    if not cond:
        fails.append(name)


def ask(msg, previous=None, history=None):
    r = requests.post(B + "/ai/trip-plan", json={"message": msg, "previous": previous or {}, "history": history or []}, timeout=30)
    check(f"200 for '{msg[:30]}'", r.status_code == 200, r.text[:200])
    return r.json()


d = ask("Goa next weekend for 4 friends with pool")
p = d["params"]
check("location Goa", p.get("location") == "Goa", p)
check("4 guests", p.get("guests") == 4, p)
check("weekend dates (2 nights)", p.get("check_in") and p.get("check_out") and p["check_in"] < p["check_out"], p)
check("pool keyword", "pool" in (p.get("keyword") or ""), p)
check("results returned", d["total"] >= 1 and d["results"] and d["results"][0].get("id"), d)
check("cards have image/title/price", all(k in d["results"][0] for k in ("title", "price_per_night", "image")), d["results"][0])

d2 = ask("make it cheaper", previous=p)
check("refine keeps Goa", d2["params"].get("location") == "Goa", d2["params"])
check("refine sorts cheapest first", d2["params"].get("sort") == "price_asc", d2["params"])

d3 = ask("Goa with pool under 2000", previous={})
check("relaxes when nothing fits", d3["total"] >= 1 and "Nothing matched everything" in d3["reply"], d3["reply"])

h = ask("मनाली में फैमिली के लिए 3 दिन, 5000 तक")
check("Hindi: Manali", h["params"].get("location") == "Manali", h["params"])
check("Hindi: budget 5000", h["params"].get("max_price") == 5000, h["params"])
check("Hindi reply in Devanagari", any("ऀ" <= ch <= "ॿ" for ch in h["reply"]), h["reply"])

du = ask("day use in Jaipur tomorrow")
check("day use flag", (du["params"].get("flags") or {}).get("day_use") is True, du["params"])
check("day-use results have day price", du["total"] == 0 or all(r.get("day_use_price") for r in du["results"]), du["results"][:2])

c = ask("couple friendly stay in Udaipur on 24 dec for 2 nights")
check("couple flag + Udaipur", (c["params"].get("flags") or {}).get("couple_friendly") and c["params"].get("location") == "Udaipur", c["params"])
check("2 nights from 24 Dec", c["params"].get("check_in", "").endswith("-12-24") and c["params"].get("check_out", "").endswith("-12-26"), c["params"])

t = ask("Shimal trip for 3 people")
check("typo Shimal -> Shimla", t["params"].get("location") == "Shimla", t["params"])

e = ask("hello")
check("empty ask gets a helpful prompt", e["total"] == 0 and "where" in e["reply"].lower(), e)
check("ai flag false without key", d["ai"] is False)

r = requests.post(B + "/ai/trip-plan", json={"message": "x" * 700}, timeout=30)
check("very long message rejected", r.status_code == 422, r.status_code)

print("\nALL PASSED" if not fails else f"\nFAILED {fails}")
sys.exit(1 if fails else 0)
