"""Merge generated study materials into the site data and write the discipline index.

pipeline/study/<id>/<qid>.json  ->  public/data/<id>/study.json  ({qid: materials})
                                ->  public/data/<id>/tests.json  ([test items with ids])
pipeline/disciplines.json + content.json  ->  public/data/index.json

usage: python -I pipeline/build_study.py
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pdoc import *  # noqa
from validate_study import check  # noqa

utf8_stdout()
ROOT = os.path.dirname(HERE)
PUBLIC = os.path.join(ROOT, "public", "data")
STUDY = os.path.join(HERE, "study")


def main():
    cfg = json.load(open(os.path.join(HERE, "disciplines.json"), encoding="utf8"))
    index = []
    grand = {"questions": 0, "tickets": 0, "cards": 0, "tests": 0, "images": 0, "tables": 0}
    for d in cfg:
        disc = d["id"]
        content = json.load(open(os.path.join(PUBLIC, disc, "content.json"), encoding="utf8"))
        study, tests = {}, []
        n_cards = n_tests = n_fact = n_formulas = 0
        invalid = []
        type_counts = {}
        for q in content["questions"]:
            p = os.path.join(STUDY, disc, q["id"] + ".json")
            if not os.path.exists(p):
                continue
            obj = json.load(open(p, encoding="utf8"))
            errs = check(obj, q["id"])
            if errs:
                invalid.append(q["id"])
                continue
            items = obj.pop("tests", [])
            obj.pop("qid", None)
            obj["cards"] = [{"id": "%s#c%d" % (q["id"], k + 1), **c} for k, c in enumerate(obj.get("cards", []))]
            study[q["id"]] = obj
            n_cards += len(obj["cards"])
            n_fact += len(obj.get("factCheck") or [])
            n_formulas += len(obj.get("formulas") or [])
            for k, t in enumerate(items):
                t = dict(t)
                t["id"] = "%s#t%d" % (q["id"], k + 1)
                t["qid"] = q["id"]
                tests.append(t)
                type_counts[t["type"]] = type_counts.get(t["type"], 0) + 1
            n_tests += len(items)
        with open(os.path.join(PUBLIC, disc, "study.json"), "w", encoding="utf8") as f:
            json.dump(study, f, ensure_ascii=False, separators=(",", ":"))
        with open(os.path.join(PUBLIC, disc, "tests.json"), "w", encoding="utf8") as f:
            json.dump(tests, f, ensure_ascii=False, separators=(",", ":"))
        entry = {
            "id": disc,
            "title": d["title"],
            "short": d["short"],
            "icon": d["icon"],
            "color": d["color"],
            "description": d["description"],
            "structure": content["structure"],
            "tickets": len(content["tickets"]),
            "questions": len(content["questions"]),
            "images": sum(q["images"] for q in content["questions"]),
            "tables": sum(q["tables"] for q in content["questions"]),
            "cards": n_cards,
            "tests": n_tests,
            "studyCovered": len(study),
            "factChecks": n_fact,
            "formulas": n_formulas,
            "testTypes": type_counts,
        }
        index.append(entry)
        for k in grand:
            grand[k] += entry[k]
        print("%-15s study=%d/%d cards=%d tests=%d %s factChecks=%d formulas=%d invalid=%s" % (
            disc, len(study), len(content["questions"]), n_cards, n_tests, type_counts, n_fact, n_formulas, invalid))
    with open(os.path.join(PUBLIC, "index.json"), "w", encoding="utf8") as f:
        json.dump({"version": 1, "disciplines": index}, f, ensure_ascii=False, indent=1)
    print("TOTAL", grand)


if __name__ == "__main__":
    main()
