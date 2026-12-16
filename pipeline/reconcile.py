"""Independent reconciliation of generated content against the source .docx.

Converts each source document to plain text with pandoc (independently of the
segmentation AST), tokenises it into words and compares the multiset with the
words of the published question titles + answers + explicitly excluded blocks.
Reports missing words (lost content) and surplus words (duplicated content).

usage: python -I pipeline/reconcile.py
"""
import collections
import json
import os
import re
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pdoc import *  # noqa

utf8_stdout()
ROOT = os.path.dirname(HERE)
WORD = re.compile(r"[0-9A-Za-zА-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі]+")


def words(s):
    return [w.lower().replace("ё", "е") for w in WORD.findall(s)]


def main():
    from lxml import html as lhtml
    cfg = json.load(open(os.path.join(HERE, "disciplines.json"), encoding="utf8"))
    summary = []
    ok_all = True
    for d in cfg:
        disc = d["id"]
        src = os.path.join(SRC_DIR, disc + ".docx")
        plain = subprocess.run(["pandoc", src, "-t", "plain", "--wrap=none"], capture_output=True).stdout.decode("utf8")
        src_words = collections.Counter(words(plain))
        content = json.load(open(os.path.join(ROOT, "public", "data", disc, "content.json"), encoding="utf8"))
        seg = json.load(open(os.path.join(SEG_DIR, disc + ".json"), encoding="utf8"))
        report = json.load(open(os.path.join(HERE, "reports", disc + ".json"), encoding="utf8"))
        out = collections.Counter()
        for q in content["questions"]:
            out.update(words(q["title"]))
            root = lhtml.fragment_fromstring(q["html"] or "<p></p>", create_parent="div")
            for fc in root.xpath('//figure[contains(@class,"fig-extra")]'):
                fc.getparent().remove(fc)
            # withheld third-party images: the note is ours, only the original caption (alt) counts
            for sp in root.xpath('//span[contains(@class,"src-label")]'):
                sp.drop_tree()  # our "Источник:" label on citation chips
            for sp in root.xpath('//span[contains(@class,"withheld")]'):
                m = re.search(r"Подпись: «(.*)»\.$", sp.text or "")
                if m:
                    out.update(words(m.group(1)))
                sp.drop_tree()
            out.update(words(root.text_content()))
            for img in root.iter("img"):
                if img.get("alt") and img.get("alt") != "Иллюстрация к вопросу" and img.get("data-alt") != "caption":
                    out.update(words(img.get("alt")))
        blocks = load_ast(disc)["blocks"]
        excl = collections.Counter()
        for e in seg.get("exclude", []):
            for i in range(e["from"], e["to"] + 1):
                excl.update(words(block_text(blocks[i])))
        # dropped artifact lines are stored redacted in the report, so recount them from the source:
        # file-name lines (…_Фамилия+И.+О._2025.pdf) are removed by build_content and must not be listed as missing
        for b in blocks:
            t = block_text(b)
            if re.search(r"\.(pdf|docx?|pptx?|xlsx?)\b", t) and len(t) < 200 and "\n" not in t.strip():
                excl.update(words(t))
        for line in report["dropped_artifact_lines"]:
            if "[" not in line:
                excl.update(words(line))
        accounted = out + excl
        missing = src_words - accounted
        surplus = out - src_words
        n_src = sum(src_words.values())
        n_miss = sum(missing.values())
        n_sur = sum(surplus.values())
        # question numbers stripped from titles are expected to be "missing"; ignore pure numbers 1-3 digits
        miss_alpha = {w: c for w, c in missing.items() if not w.isdigit()}
        sur_alpha = {w: c for w, c in surplus.items() if not w.isdigit()}
        ok = sum(miss_alpha.values()) <= max(10, n_src * 0.001) and sum(sur_alpha.values()) <= max(10, n_src * 0.001)
        ok_all &= ok
        summary.append({
            "id": disc, "source_words": n_src, "output_words": sum(out.values()), "excluded_words": sum(excl.values()),
            "missing_words": n_miss, "missing_non_numeric": sum(miss_alpha.values()),
            "surplus_words": n_sur, "surplus_non_numeric": sum(sur_alpha.values()),
            "missing_sample": sorted(miss_alpha.items(), key=lambda x: -x[1])[:25],
            "surplus_sample": sorted(sur_alpha.items(), key=lambda x: -x[1])[:25],
            "ok": ok,
        })
        print("%-15s src=%d out=%d excl=%d missing=%d (non-numeric %d) surplus=%d (non-numeric %d) %s" % (
            disc, n_src, sum(out.values()), sum(excl.values()), n_miss, sum(miss_alpha.values()), n_sur, sum(sur_alpha.values()), "OK" if ok else "CHECK"))
        if miss_alpha:
            print("   missing:", sorted(miss_alpha.items(), key=lambda x: -x[1])[:15])
        if sur_alpha:
            print("   surplus:", sorted(sur_alpha.items(), key=lambda x: -x[1])[:15])
    os.makedirs(os.path.join(HERE, "reports"), exist_ok=True)
    with open(os.path.join(HERE, "reports", "reconcile.json"), "w", encoding="utf8") as f:
        json.dump(summary, f, ensure_ascii=False, indent=1)
    print("ALL OK" if ok_all else "SOME CHECKS NEED ATTENTION")
    return ok_all


if __name__ == "__main__":
    sys.exit(0 if main() else 1)
