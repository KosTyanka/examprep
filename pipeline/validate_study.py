"""Validate generated study materials pipeline/study/<disc>/<qid>.json.

Schema of one file (all strings in Russian; **bold** markdown allowed in text fields;
LaTeX only inside "tex" fields of formulas, written WITHOUT $ delimiters):
{
  "qid": "t1-q1",
  "summary": "Краткий конспект: 3–6 предложений",
  "keyPoints": ["тезис для устного ответа", ...],            # 4–8
  "terms": [{"term": "...", "definition": "..."}],             # 2–8
  "classifications": [{"title": "...", "items": ["..."]}],     # optional, 0–3
  "patterns": ["закономерность / причинно-следственная связь"], # optional, 0–4
  "examples": ["..."],                                         # 1–5
  "formulas": [{"name": "...", "tex": "...", "vars": [{"sym": "q_i", "desc": "..."}], "note": "..."}],  # optional
  "cards": [{"front": "...", "back": "..."}],                  # 3–8
  "selfCheck": [{"q": "...", "a": "..."}],                     # 2–5
  "factCheck": [{"original": "...", "comment": "...", "sources": ["..."]}],  # optional
  "tests": [                                                   # 4–7, at least 3 different types
    {"type": "single", "prompt": "...", "options": ["..",".."], "answer": 0, "explanation": "..."},
    {"type": "multiple", "prompt": "...", "options": [..], "answer": [0, 2], "explanation": "..."},
    {"type": "truefalse", "prompt": "утверждение", "answer": true, "explanation": "..."},
    {"type": "matching", "prompt": "...", "pairs": [["термин", "определение"], ...], "explanation": "..."},
    {"type": "short", "prompt": "...", "accept": ["вариант1", "вариант2"], "explanation": "..."}
  ]
}
usage: python -I pipeline/validate_study.py <disc> [qid ...]
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pdoc import *  # noqa

utf8_stdout()
STUDY = os.path.join(HERE, "study")
TEXT = os.path.join(HERE, "text")


def s(x):
    return isinstance(x, str) and x.strip() != ""


def check(obj, qid):
    e = []
    if obj.get("qid") != qid:
        e.append("qid field mismatch")
    if not s(obj.get("summary")) or len(obj["summary"]) < 120:
        e.append("summary missing/too short")
    kp = obj.get("keyPoints", [])
    if not (4 <= len(kp) <= 8) or not all(s(x) for x in kp):
        e.append("keyPoints must be 4-8 strings")
    terms = obj.get("terms", [])
    if not (2 <= len(terms) <= 8) or not all(s(t.get("term")) and s(t.get("definition")) for t in terms):
        e.append("terms must be 2-8 {term, definition}")
    for c in obj.get("classifications", []) or []:
        if not s(c.get("title")) or not c.get("items") or not all(s(i) for i in c["items"]):
            e.append("bad classification")
    if not all(s(p) for p in obj.get("patterns", []) or []):
        e.append("bad patterns")
    ex = obj.get("examples", [])
    if not (1 <= len(ex) <= 5) or not all(s(x) for x in ex):
        e.append("examples must be 1-5 strings")
    for f in obj.get("formulas", []) or []:
        if not s(f.get("tex")) or not s(f.get("name")):
            e.append("formula needs name+tex")
        if "$" in f.get("tex", ""):
            e.append("formula tex must not contain $")
        for v in f.get("vars", []):
            if not s(v.get("sym")) or not s(v.get("desc")):
                e.append("formula var needs sym+desc")
    cards = obj.get("cards", [])
    if not (3 <= len(cards) <= 8) or not all(s(c.get("front")) and s(c.get("back")) for c in cards):
        e.append("cards must be 3-8 {front, back}")
    sc = obj.get("selfCheck", [])
    if not (2 <= len(sc) <= 5) or not all(s(c.get("q")) and s(c.get("a")) for c in sc):
        e.append("selfCheck must be 2-5 {q, a}")
    for fc in obj.get("factCheck", []) or []:
        if not s(fc.get("original")) or not s(fc.get("comment")) or not fc.get("sources"):
            e.append("factCheck needs original, comment, sources")
    tests = obj.get("tests", [])
    if not (4 <= len(tests) <= 7):
        e.append("tests must be 4-7")
    types = set()
    for k, t in enumerate(tests):
        ty = t.get("type")
        types.add(ty)
        p = "test %d (%s): " % (k + 1, ty)
        if not s(t.get("prompt")):
            e.append(p + "prompt missing")
        if not s(t.get("explanation")):
            e.append(p + "explanation missing")
        if ty in ("single", "multiple"):
            opts = t.get("options", [])
            if not (3 <= len(opts) <= 6) or not all(s(o) for o in opts):
                e.append(p + "need 3-6 options")
            if len(set(o.strip().lower() for o in opts)) != len(opts):
                e.append(p + "duplicate options")
            a = t.get("answer")
            if ty == "single":
                if not isinstance(a, int) or not (0 <= a < len(opts)):
                    e.append(p + "answer must be an option index")
            else:
                if not isinstance(a, list) or len(a) < 2 or len(set(a)) != len(a) or not all(isinstance(i, int) and 0 <= i < len(opts) for i in a):
                    e.append(p + "answer must be list of >=2 distinct option indexes")
                elif len(a) == len(opts):
                    e.append(p + "not all options may be correct")
        elif ty == "truefalse":
            if not isinstance(t.get("answer"), bool):
                e.append(p + "answer must be true/false")
        elif ty == "matching":
            pairs = t.get("pairs", [])
            if not (3 <= len(pairs) <= 6) or not all(isinstance(x, list) and len(x) == 2 and s(x[0]) and s(x[1]) for x in pairs):
                e.append(p + "need 3-6 [left, right] pairs")
            elif len(set(x[0] for x in pairs)) != len(pairs) or len(set(x[1] for x in pairs)) != len(pairs):
                e.append(p + "pair sides must be unique")
        elif ty == "short":
            acc = t.get("accept", [])
            if not acc or not all(s(a) for a in acc):
                e.append(p + "accept list required")
            elif any(len(a.split()) > 4 for a in acc):
                e.append(p + "short answers must be <=4 words")
        else:
            e.append(p + "unknown type")
    if len(types) < 3:
        e.append("tests must use at least 3 different types")
    return e


def main():
    disc = sys.argv[1]
    want = sys.argv[2:]
    qids = sorted(f[:-4] for f in os.listdir(os.path.join(TEXT, disc)))
    if want:
        qids = [q for q in qids if q in want]
    missing, bad, ok = [], 0, 0
    for qid in qids:
        p = os.path.join(STUDY, disc, qid + ".json")
        if not os.path.exists(p):
            missing.append(qid)
            continue
        try:
            obj = json.load(open(p, encoding="utf8"))
        except Exception as ex:  # noqa
            print("ERROR", qid, "invalid JSON:", ex)
            bad += 1
            continue
        errs = check(obj, qid)
        if errs:
            bad += 1
            print("ERROR", qid, "; ".join(errs))
        else:
            ok += 1
    print("ok=%d bad=%d missing=%d %s" % (ok, bad, len(missing), ("missing: " + " ".join(missing)) if missing and len(missing) < 80 else ""))
    return bad == 0 and not missing


if __name__ == "__main__":
    sys.exit(0 if main() else 1)
