"""Validate toponym associations pipeline/mnemonics/<disc>/<qid>.json (see MNEMONICS_GUIDE.md).
usage: python -I pipeline/validate_mnemonics.py <disc> [qid ...]"""
import glob
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.stdout.reconfigure(encoding="utf-8")

KINDS = {"true", "sound", "image"}
PARTS = {"Европа", "Азия", "Африка", "Северная Америка", "Южная Америка", "Австралия и Океания", "Антарктида", "Мировой океан", "Весь мир"}
LIMITS = {"toponym": 60, "country": 40, "meaning": 160, "hook": 180}


def norm(s):
    s = s.lower().replace("ё", "е")
    return re.sub(r"[^a-zа-я0-9]+", "", s)


def variant_in_text(v, text_n):
    v = norm(v)
    if not v:
        return False
    if v in text_n:
        return True
    # allow inflection: match a stem (drop up to 2 trailing letters)
    stem = v[: max(4, len(v) - 2)]
    if stem in text_n:
        return True
    return False


def phrase_in_text(raw, text_n):
    """A multi-word name in nominative may appear inflected (Южная Америка -> Южной Америке):
    accept when every word's stem (word minus 3 letters, at least 3) occurs in the text."""
    if variant_in_text(raw, text_n):
        return True
    words = [norm(w) for w in re.split(r"[\s\-]+", raw) if len(norm(w)) >= 3]
    return len(words) > 1 and all(w[: max(3, len(w) - 3)] in text_n for w in words)


def check(obj, qid, text):
    errs = []
    if obj.get("qid") != qid:
        errs.append("qid mismatch")
    items = obj.get("items")
    if not isinstance(items, list) or not (4 <= len(items) <= 12):
        return errs + ["items must be a list of 4-12"]
    text_n = norm(text)
    seen = set()
    for i, it in enumerate(items):
        p = "items[%d] " % i
        for f, lim in LIMITS.items():
            v = it.get(f)
            if not isinstance(v, str) or not v.strip():
                errs.append(p + "missing " + f)
            elif len(v) > lim:
                errs.append(p + "%s longer than %d (%d)" % (f, lim, len(v)))
        if it.get("kind") not in KINDS:
            errs.append(p + "kind must be one of " + "/".join(sorted(KINDS)))
        if it.get("part") not in PARTS:
            errs.append(p + "part must be one of the fixed list")
        extra = set(it) - set(LIMITS) - {"kind", "part"}
        if extra:
            errs.append(p + "unknown fields " + ",".join(sorted(extra)))
        top = it.get("toponym") or ""
        variants = [v for v in re.split(r"\s*/\s*", top) if v.strip()]
        for v in variants:
            if not phrase_in_text(v, text_n):
                errs.append(p + "toponym '%s' not found in the original answer" % v)
        k = norm(top)
        if k in seen:
            errs.append(p + "duplicate toponym")
        seen.add(k)
    return errs


def main():
    disc = sys.argv[1]
    only = set(sys.argv[2:])
    files = sorted(glob.glob(os.path.join(HERE, "mnemonics", disc, "*.json")))
    ok = bad = total = 0
    across = {}
    for f in files:
        qid = os.path.basename(f)[:-5]
        if only and qid not in only:
            continue
        text = open(os.path.join(HERE, "text", disc, qid + ".txt"), encoding="utf8").read()
        try:
            obj = json.load(open(f, encoding="utf8"))
        except Exception as e:  # noqa
            print(qid, "INVALID JSON", e)
            bad += 1
            continue
        errs = check(obj, qid, text)
        for it in obj.get("items") or []:
            across.setdefault(norm(it.get("toponym", "")), []).append(qid)
        total += len(obj.get("items") or [])
        if errs:
            bad += 1
            print(qid, "\n  " + "\n  ".join(errs))
        else:
            ok += 1
    dups = {k: v for k, v in across.items() if len(v) > 1}
    for k, v in dups.items():
        print("note: same toponym in several questions:", k, v)
    print("ok=%d bad=%d items=%d" % (ok, bad, total))


if __name__ == "__main__":
    main()
