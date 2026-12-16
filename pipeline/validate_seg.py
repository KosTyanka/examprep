"""Validate a segmentation map pipeline/seg/<disc>.json against the document AST.

Segmentation format:
{
  "id": "toponymics",
  "title": "Основы топонимики",
  "structure": "tickets" | "list",
  "exclude": [{"from": 0, "to": 0, "kind": "marker|preamble|personal|artifact|footer", "reason": "..."}],
  "questions": [
     {"ticket": 1, "n": 1, "title": "Предмет и место ...", "start": 1, "end": 5,
      "section": null, "titleBlock": true}
  ]
}
- Each question covers blocks start..end inclusive.
- titleBlock=true (default): the first block of the range carries the question title
  (an ordered-list item / heading / paragraph) and will not be repeated in the answer body.
  If that block is an ordered list with nested blocks, the nested blocks stay in the answer.
- Every block must be covered exactly once by a question or an exclude range.

usage: python -I validate_seg.py <disc>
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pdoc import *  # noqa

utf8_stdout()


def first_text(b):
    t = b["t"]
    if t == "OrderedList":
        it = b["c"][1][0]
        return block_text(it[0]) if it else ""
    if t == "BlockQuote":
        return block_text(b["c"][0]) if b["c"] else ""
    return block_text(b)


def main(disc):
    blocks = load_ast(disc)["blocks"]
    seg = json.load(open(os.path.join(SEG_DIR, disc + ".json"), encoding="utf8"))
    n = len(blocks)
    owner = [None] * n
    errors, warns = [], []

    def claim(a, b, who):
        if a > b or a < 0 or b >= n:
            errors.append("bad range %s: %d..%d" % (who, a, b))
            return
        for i in range(a, b + 1):
            if owner[i] is not None:
                errors.append("block %d claimed twice: %s and %s" % (i, owner[i], who))
            owner[i] = who

    for e in seg.get("exclude", []):
        claim(e["from"], e["to"], "exclude:%s" % e.get("kind"))
    qs = seg["questions"]
    for k, q in enumerate(qs):
        who = "q%d(t%s.%s)" % (k + 1, q.get("ticket"), q.get("n"))
        claim(q["start"], q["end"], who)
        if q.get("titleBlock", True):
            ft = norm(first_text(blocks[q["start"]]))
            tt = norm(q["title"])
            if tt not in ft and ft not in tt:
                warns.append("%s title mismatch:\n    seg: %s\n    doc: %s" % (who, q["title"], first_text(blocks[q["start"]])[:200]))
        if q["end"] == q["start"] and q.get("titleBlock", True):
            b = blocks[q["start"]]
            nested = b["t"] == "OrderedList" and len(b["c"][1][0]) > 1
            if not nested:
                warns.append("%s has empty answer (only title block)" % who)
    gaps = [i for i in range(n) if owner[i] is None]
    if gaps:
        # compress
        rng, s = [], gaps[0]
        for a, b in zip(gaps, gaps[1:] + [None]):
            if b != a + 1:
                rng.append("%d..%d" % (s, a) if s != a else str(s))
                s = b
        errors.append("uncovered blocks: " + ", ".join(rng))
    # order / numbering
    if seg["structure"] == "tickets":
        tickets = {}
        for q in qs:
            tickets.setdefault(q["ticket"], []).append(q["n"])
        tn = sorted(tickets)
        if tn != list(range(1, len(tn) + 1)):
            errors.append("ticket numbers not sequential: %s" % tn)
        for t, ns in tickets.items():
            if ns != list(range(1, len(ns) + 1)):
                warns.append("ticket %s question numbers %s" % (t, ns))
        sizes = {}
        for t, ns in tickets.items():
            sizes.setdefault(len(ns), []).append(t)
        print("tickets:", len(tn), "questions:", len(qs), "sizes:", {k: len(v) for k, v in sizes.items()})
    else:
        nums = [q["n"] for q in qs]
        if nums != list(range(1, len(nums) + 1)):
            warns.append("question numbers not 1..N sequential: %s" % nums)
        print("questions:", len(qs))
    starts = [q["start"] for q in qs]
    if starts != sorted(starts):
        errors.append("questions not in document order")
    for w in warns:
        print("WARN", w)
    for e in errors:
        print("ERROR", e)
    print("OK" if not errors else "FAILED", "(%d warnings)" % len(warns))
    return not errors


if __name__ == "__main__":
    sys.exit(0 if main(sys.argv[1]) else 1)
