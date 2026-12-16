"""Report single/multiple-choice test items whose correct option(s) can be guessed by length.
usage: python -I pipeline/option_bias.py <disc> [--list]"""
import glob, json, os, sys

sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__))


def biased(t):
    L = [len(o) for o in t["options"]]
    if t["type"] == "single":
        a = t["answer"]
        others = [l for i, l in enumerate(L) if i != a]
        # correct is the unique longest AND clearly longer (>=25%) than the mean distractor
        return L[a] == max(L) and L.count(max(L)) == 1 and L[a] > 1.25 * (sum(others) / len(others))
    if t["type"] == "multiple":
        c = [L[i] for i in t["answer"]]
        w = [l for i, l in enumerate(L) if i not in t["answer"]]
        return bool(w) and min(c) > max(w)
    return False


def main():
    disc = sys.argv[1]
    total = bad = 0
    for f in sorted(glob.glob(os.path.join(HERE, "study", disc, "*.json"))):
        for k, t in enumerate(json.load(open(f, encoding="utf8"))["tests"]):
            if t["type"] in ("single", "multiple"):
                total += 1
                if biased(t):
                    bad += 1
                    if "--list" in sys.argv:
                        print("%s tests[%d] %s" % (os.path.basename(f), k, t["type"]))
    print("%s: %d of %d choice items guessable by length (%.0f%%)" % (disc, bad, total, 100.0 * bad / max(total, 1)))


if __name__ == "__main__":
    main()
