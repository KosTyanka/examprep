"""Build the site's static content from the source .docx files and segmentation maps.

For each discipline listed in pipeline/disciplines.json:
  sources/<id>.docx + seg/<id>.json  ->  public/data/<id>/content.json   (original answers, HTML)
                                     ->  public/data/<id>/img/*.webp      (optimised images)
                                     ->  pipeline/text/<id>/<qid>.txt     (plain text, input for study generation)
                                     ->  pipeline/reports/<id>.json      (reconciliation report)

usage: python -I pipeline/build_content.py [disc ...]
"""
import copy
import hashlib
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pdoc import *  # noqa

from lxml import html as lhtml
from lxml import etree
from PIL import Image

utf8_stdout()

ROOT = os.path.dirname(HERE)
PUBLIC = os.path.join(ROOT, "public", "data")
TEXT_DIR = os.path.join(HERE, "text")
REPORT_DIR = os.path.join(HERE, "reports")
MAX_W = 1600
WITH_THIRD_PARTY = "--with-third-party" in sys.argv
_wh_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "withheld_images.json")
WITHHELD = {i["sha1"]: i for i in json.load(open(_wh_path, encoding="utf8"))["items"]} if os.path.exists(_wh_path) else {}

FILENAME_ARTIFACT = re.compile(r"^\S*\+\S*\.(pdf|docx?|pptx?)$", re.I)


NAME_RE = re.compile(r"[А-ЯЁӘҚҢӨҰҮІ][а-яёәіңғүұқөһ]+[\s+_]*[А-ЯЁ]\.[\s+_]*([А-ЯЁ]\.)?")


def redact(s):
    return NAME_RE.sub("[ФИО]", s)


def qid_of(q, structure):
    if structure == "tickets":
        return "t%d-q%d" % (q["ticket"], q["n"])
    return "q%d" % q["n"]


def strip_title(block):
    """Return blocks of the title block that belong to the answer (nested content)."""
    t = block["t"]
    if t == "OrderedList":
        rest = []
        items = block["c"][1]
        rest.extend(items[0][1:])
        if len(items) > 1:  # should not happen for a title list, keep the rest just in case
            attrs = copy.deepcopy(block["c"][0])
            attrs[0] = attrs[0] + 1
            rest.append({"t": "OrderedList", "c": [attrs, items[1:]]})
        return rest
    if t == "BlockQuote":
        return block["c"][1:]
    return []


def strip_inline_prefix(inlines, title):
    """Remove the leading inlines whose text equals the question title (bold lead-in titles)."""
    target = norm(title)
    if not target:
        return inlines, False
    # title inside a leading Strong/Emph together with the start of the answer
    if inlines and inlines[0]["t"] in ("Strong", "Emph", "Underline"):
        inner_txt = norm(inline_text(inlines[0]["c"]))
        if inner_txt.startswith(target) and inner_txt != target:
            sub, ok = strip_inline_prefix(inlines[0]["c"], title)
            if ok:
                return [{"t": inlines[0]["t"], "c": sub}] + inlines[1:], True
    for k in range(1, len(inlines) + 1):
        pre = norm(inline_text(inlines[:k]))
        if pre == target:
            rest = inlines[k:]
            while rest and (rest[0]["t"] in ("Space", "SoftBreak", "LineBreak") or
                            (rest[0]["t"] == "Str" and rest[0]["c"].strip() in (".", ":", "—", "-", "–", "?"))):
                rest = rest[1:]
            return rest, True
        if len(pre) > len(target) + 5:
            break
    return inlines, False


def unwrap_lead_in(block, title, ctx):
    """For titleBlock=false: the title is a lead-in at the start of the first paragraph."""
    t = block["t"]
    if t == "OrderedList":
        items = block["c"][1]
        first = items[0]
        out = []
        if first and first[0]["t"] in ("Para", "Plain"):
            rest, ok = strip_inline_prefix(first[0]["c"], title)
            if ok:
                ctx["stripped_leadins"] += 1
                if rest:
                    out.append({"t": "Para", "c": rest})
                out.extend(first[1:])
                if len(items) > 1:
                    attrs = copy.deepcopy(block["c"][0])
                    attrs[0] = attrs[0] + 1
                    out.append({"t": "OrderedList", "c": [attrs, items[1:]]})
                return out
        return [block]
    if t in ("Para", "Plain"):
        rest, ok = strip_inline_prefix(block["c"], title)
        if ok:
            ctx["stripped_leadins"] += 1
            return [{"t": "Para", "c": rest}] if rest else []
    return [block]


CITE_PILL = re.compile(r"^[\w .,«»\"'()\-–—]{2,80}\+\d{1,2}$")
FILE_TAIL = re.compile(r"^(.*[.!?»])\s+([^.!?]{1,80}\.(?:pdf|docx?|pptx?))$", re.I)


def plain_inlines(text):
    """Rebuild a simple pandoc inline list (Str/Space) from plain text."""
    out = []
    for i, w in enumerate(text.split()):
        if i:
            out.append({"t": "Space"})
        out.append({"t": "Str", "c": w})
    return out
UI_ARTIFACTS = {"копировать", "копировать где", "формула для копирования в word"}


def transform(blocks, ctx):
    out = []
    for b in blocks:
        t = b["t"]
        if t == "BlockQuote":
            out.extend(transform(b["c"], ctx))
            continue
        if t == "Div":
            out.extend(transform(b["c"][1], ctx))
            continue
        if t == "Header":
            txt = inline_text(b["c"][2]).strip()
            if not txt or txt == "[IMG]":
                out.append({"t": "Para", "c": b["c"][2]})
                continue
            if len(txt) > 110 or (txt.endswith(".") and len(txt) > 60):
                out.append({"t": "Para", "c": b["c"][2]})
                ctx["demoted_headers"] += 1
                continue
            nb = copy.deepcopy(b)
            nb["c"][0] = 3 if b["c"][0] <= 2 else 4
            nb["c"][1] = ["", [], []]
            out.append(nb)
            continue
        if t in ("Para", "Plain"):
            txt = inline_text(b["c"]).strip()
            if FILENAME_ARTIFACT.match(txt) or (re.search(r"\.(pdf|docx?|pptx?)$", txt, re.I) and len(txt) < 140 and len(txt.split()) <= 14 and not FILE_TAIL.match(txt)):
                ctx["artifacts"].append(txt)
                continue
            m = FILE_TAIL.match(txt)
            if m:
                # a sentence followed by an attached file name (chat attachment): keep the sentence only
                ctx["artifacts"].append(m.group(2))
                out.append({"t": "Para", "c": plain_inlines(m.group(1))})
                continue
            if norm(txt) in UI_ARTIFACTS:
                ctx["artifacts"].append(txt)
                continue
            if CITE_PILL.match(txt):
                # chat citation chip "Name+N" ("+N" = N more sources in the chat UI): show as a source note
                ctx["cite_pills"].append(txt)
                name = re.sub(r"\+\d{1,2}$", "", txt).strip()
                para = {"t": "Para", "c": [{"t": "Span", "c": [["", ["src-label"], []], [{"t": "Str", "c": "Источник:"}]]}, {"t": "Space"}] + plain_inlines(name)}
                out.append({"t": "Div", "c": [["", ["src-cite"], []], [para]]})
                continue
        if t == "OrderedList":
            nb = copy.deepcopy(b)
            nb["c"][1] = [transform(it, ctx) for it in b["c"][1]]
            out.append(nb)
            continue
        if t == "BulletList":
            nb = copy.deepcopy(b)
            nb["c"] = [transform(it, ctx) for it in b["c"]]
            out.append(nb)
            continue
        out.append(b)
    return out


def run_pandoc_html(doc_json, media_cwd):
    p = subprocess.run(
        ["pandoc", "-f", "json", "-t", "html5", "--wrap=none"],
        input=json.dumps(doc_json).encode("utf8"),
        capture_output=True,
        cwd=media_cwd,
    )
    if p.returncode != 0:
        raise SystemExit(p.stderr.decode("utf8", "replace"))
    return p.stdout.decode("utf8")


def save_image(src_path, out_dir, name, cache):
    with open(src_path, "rb") as f:
        raw = f.read()
    h = hashlib.sha1(raw).hexdigest()[:10]
    if h in WITHHELD and not WITH_THIRD_PARTY:
        return ("withheld", WITHHELD[h]["reason"])
    if h in cache:
        return cache[h]
    im = Image.open(io.BytesIO(raw))
    if im.size[0] <= 2 and im.size[1] <= 2:
        cache[h] = None
        return None
    if im.mode in ("P", "LA", "RGBA"):
        im = im.convert("RGBA")
        bg = Image.new("RGBA", im.size, (255, 255, 255, 255))
        bg.alpha_composite(im)
        im = bg.convert("RGB")
    else:
        im = im.convert("RGB")
    if im.size[0] > MAX_W:
        im = im.resize((MAX_W, round(im.size[1] * MAX_W / im.size[0])), Image.LANCZOS)
    fn = "%s-%s.webp" % (name, h)
    im.save(os.path.join(out_dir, fn), "WEBP", quality=82, method=6)
    cache[h] = (fn, im.size[0], im.size[1])
    return cache[h]


CAPTION_START = re.compile(r"^(Карта|Рис(\.|унок)|Схема|Диаграмма|График|Пример|Иллюстрация)\b", re.I)


def nearby_caption(img):
    """Use a caption-like paragraph right after (or before) the image's paragraph as its alt text."""
    p = img.getparent()
    while p is not None and p.tag not in ("p", "figure", "div"):
        p = p.getparent()
    if p is None:
        return None
    for sib in (p.getnext(), p.getprevious()):
        if sib is not None and sib.tag == "p":
            t = re.sub(r"\s+", " ", sib.text_content()).strip()
            if t and len(t) < 200 and CAPTION_START.match(t):
                return t.rstrip(".")
    return None


def normalize_table(tb):
    """Some source tables mark every row as a header row and wrap cells in quotes.
    Keep the first row as the header and move the rest into <tbody> as ordinary cells."""
    for bq in list(tb.iter("blockquote")):
        bq.drop_tag()
    thead = tb.find("thead")
    if thead is None:
        return
    rows = thead.findall("tr")
    tbody = tb.find("tbody")
    if len(rows) <= 1 or (tbody is not None and len(tbody)):
        return
    if tbody is None:
        tbody = etree.SubElement(tb, "tbody")
    for tr in rows[1:]:
        thead.remove(tr)
        tbody.append(tr)
        for th in tr.findall("th"):
            th.tag = "td"
    # zebra classes from pandoc (odd/even) become meaningless after the move
    for i, tr in enumerate(tbody.findall("tr")):
        tr.set("class", "odd" if i % 2 == 0 else "even")


def postprocess(fragment, disc, qid, media_root, img_dir, cache, stats):
    root = lhtml.fragment_fromstring(fragment, create_parent="div")
    # images
    k = 0
    for img in list(root.iter("img")):
        src = img.get("src", "")
        path = os.path.join(media_root, src) if not os.path.isabs(src) else src
        if not os.path.exists(path):
            stats["missing_images"].append(src)
            img.getparent().remove(img)
            continue
        k += 1
        res = save_image(path, img_dir, qid, cache)
        if res is None:
            parent = img.getparent()
            tail = img.tail
            parent.remove(img)
            if tail:
                parent.text = (parent.text or "") + tail
            stats["dropped_placeholder_images"] += 1
            continue
        if res[0] == "withheld":
            alt = img.get("alt") or ""
            note = etree.Element("span")
            note.set("class", "withheld")
            note.set("role", "note")
            note.text = "Иллюстрация из исходного конспекта не опубликована: %s — права на публичное распространение не подтверждены." % res[1]
            if alt and not alt.startswith("image") and alt != "Иллюстрация к вопросу":
                note.text += " Подпись: «%s»." % alt
            note.tail = img.tail
            img.getparent().replace(img, note)
            stats["withheld_images"] = stats.get("withheld_images", 0) + 1
            continue
        fn, w, h = res
        for a in list(img.attrib):
            if a not in ("alt",):
                del img.attrib[a]
        img.set("src", "data/%s/img/%s" % (disc, fn))
        img.set("width", str(w))
        img.set("height", str(h))
        img.set("loading", "lazy")
        img.set("decoding", "async")
        if not img.get("alt") or img.get("alt").startswith("image"):
            cap = nearby_caption(img)
            img.set("alt", cap or "Иллюстрация к вопросу")
            if cap:
                img.set("data-alt", "caption")  # alt copied from the neighbouring caption
        img.set("class", "zoomable")
        stats["images"] += 1
    # tables: wrap for horizontal scroll
    for tb in list(root.iter("table")):
        parent = tb.getparent()
        if parent is not None and parent.get("class") == "table-wrap":
            continue
        wrap = etree.Element("div")
        wrap.set("class", "table-wrap")
        parent.replace(tb, wrap)
        wrap.append(tb)
        for el in tb.iter():
            if "style" in el.attrib:
                del el.attrib["style"]
        normalize_table(tb)
        stats["tables"] += 1
    for col in list(root.iter("colgroup")):
        col.getparent().remove(col)
    # links
    for a in root.iter("a"):
        href = a.get("href", "")
        if href.startswith("http://") or href.startswith("https://"):
            a.set("target", "_blank")
            a.set("rel", "noopener noreferrer nofollow")
        else:
            a.attrib.pop("href", None)
    # strip ids / data attributes from pandoc
    for el in root.iter():
        if not isinstance(el.tag, str):
            continue
        for a in list(el.attrib):
            if (a.startswith("data-") and a != "data-alt") or a == "id":
                del el.attrib[a]
        if el.tag == "figure":
            el.set("class", "fig")
    inner = (root.text or "") + "".join(lhtml.tostring(c, encoding="unicode") for c in root)
    if re.search(r"\\\(|\\\[", inner):
        stats["math"] = True
    return inner


def plain_text_from_html(h):
    root = lhtml.fragment_fromstring(h or "<p></p>", create_parent="div")
    for el in root.xpath('//*[contains(@class,"src-cite") or contains(@class,"withheld")]'):
        el.drop_tree()  # source notes and placeholders are not answer text (search, snippets)
    for br in root.iter("br"):
        br.tail = "\n" + (br.tail or "")
    parts = []
    for el in root.iter():
        if el.tag in ("p", "li", "h3", "h4", "tr", "figcaption", "caption"):
            el.tail = "\n" + (el.tail or "")
        if el.tag in ("td", "th"):
            el.tail = " | " + (el.tail or "")
    txt = root.text_content()
    txt = re.sub(r"[ \t]+", " ", txt)
    txt = re.sub(r"\n\s*\n+", "\n", txt)
    return txt.strip()


def build(disc, meta, orphans):
    seg = json.load(open(os.path.join(SEG_DIR, disc + ".json"), encoding="utf8"))
    src = os.path.join(SRC_DIR, disc + ".docx")
    tmp = tempfile.mkdtemp(prefix="examprep-")
    try:
        p = subprocess.run(["pandoc", src, "-t", "json", "--extract-media=."], capture_output=True, cwd=tmp)
        if p.returncode != 0:
            raise SystemExit(p.stderr.decode("utf8", "replace"))
        ast = json.loads(p.stdout.decode("utf8"))
        blocks = ast["blocks"]
        ref = load_ast(disc)["blocks"]
        assert len(blocks) == len(ref), "AST block count changed"
        structure = seg["structure"]
        out_dir = os.path.join(PUBLIC, disc)
        img_dir = os.path.join(out_dir, "img")
        shutil.rmtree(out_dir, ignore_errors=True)
        os.makedirs(img_dir)
        tdir = os.path.join(TEXT_DIR, disc)
        shutil.rmtree(tdir, ignore_errors=True)
        os.makedirs(tdir)
        # wrap each question into a Div so the whole document converts in one pandoc call
        ctx = {"demoted_headers": 0, "artifacts": [], "cite_pills": [], "stripped_leadins": 0}
        divs = []
        qmeta = []
        for q in seg["questions"]:
            qid = qid_of(q, structure)
            rng = blocks[q["start"]: q["end"] + 1]
            body = []
            if q.get("titleBlock", True):
                body.extend(strip_title(rng[0]))
                rng = rng[1:]
            else:
                body.extend(unwrap_lead_in(rng[0], q["title"], ctx))
                rng = rng[1:]
            body.extend(rng)
            body = transform(body, ctx)
            divs.append({"t": "Div", "c": [[qid, ["q"], []], body]})
            qmeta.append((qid, q))
        doc = {"pandoc-api-version": ast["pandoc-api-version"], "meta": {}, "blocks": divs}
        full = run_pandoc_html(doc, tmp)
        root = lhtml.fragment_fromstring(full, create_parent="div")
        by_id = {}
        for d in root:
            if d.tag == "div" and d.get("id"):
                inner = (d.text or "") + "".join(lhtml.tostring(c, encoding="unicode") for c in d)
                by_id[d.get("id")] = inner
        cache = {}
        questions = []
        totals = {"images": 0, "tables": 0, "missing_images": [], "dropped_placeholder_images": 0, "withheld_images": 0}
        orphan_map = orphans.get(disc, {})
        media_used = set()
        for idx, (qid, q) in enumerate(qmeta):
            stats = {"images": 0, "tables": 0, "missing_images": [], "dropped_placeholder_images": 0, "withheld_images": 0, "math": False}
            h = postprocess(by_id.get(qid, ""), disc, qid, tmp, img_dir, cache, stats)
            # orphan images (present in the .docx package but not placed in the text)
            extra = [o for o in orphan_map.get("items", []) if o["qid"] == qid]
            for o in extra:
                import zipfile
                path = os.path.join(tmp, "orphans", o["file"])
                if not os.path.exists(path):
                    os.makedirs(os.path.dirname(path), exist_ok=True)
                    with zipfile.ZipFile(src) as zf, open(path, "wb") as f:
                        f.write(zf.read("word/media/" + o["file"]))
                res = save_image(path, img_dir, qid + "-extra", cache)
                if res and res[0] != "withheld":
                    fn, w, hh = res
                    h += ('<figure class="fig fig-extra"><img class="zoomable" src="data/%s/img/%s" width="%d" height="%d" '
                          'loading="lazy" decoding="async" alt="%s"><figcaption>%s <span class="fig-note">'
                          '(иллюстрация из файла документа, не размещённая в тексте)</span></figcaption></figure>'
                          % (disc, fn, w, hh, o["caption"], o["caption"]))
                    stats["images"] += 1
                    stats.setdefault("extra_images", 0)
                    stats["extra_images"] += 1
            text = plain_text_from_html(h)
            for k in ("images", "tables", "dropped_placeholder_images", "withheld_images"):
                totals[k] += stats[k]
            totals["missing_images"] += stats["missing_images"]
            qo = {
                "id": qid,
                "order": idx + 1,
                "ticket": q.get("ticket"),
                "n": q["n"],
                "title": q["title"].strip(),
                "section": q.get("section"),
                "html": h,
                "math": stats["math"],
                "images": stats["images"],
                "tables": stats["tables"],
                "chars": len(text),
            }
            questions.append(qo)
            with open(os.path.join(tdir, qid + ".txt"), "w", encoding="utf8") as f:
                f.write("ВОПРОС: %s\n\n%s\n" % (qo["title"], text))
        tickets = []
        if structure == "tickets":
            tmap = {}
            for qo in questions:
                tmap.setdefault(qo["ticket"], []).append(qo["id"])
            tickets = [{"n": t, "questions": tmap[t]} for t in sorted(tmap)]
        sections = []
        for qo in questions:
            if qo["section"] and (not sections or sections[-1]["title"] != qo["section"]):
                sections.append({"title": qo["section"], "questions": []})
            if qo["section"]:
                sections[-1]["questions"].append(qo["id"])
        content = {
            "id": disc,
            "title": meta["title"],
            "structure": structure,
            "tickets": tickets,
            "sections": sections,
            "questions": questions,
        }
        with open(os.path.join(out_dir, "content.json"), "w", encoding="utf8") as f:
            json.dump(content, f, ensure_ascii=False, separators=(",", ":"))
        search = [{"id": q["id"], "title": q["title"], "text": open(os.path.join(tdir, q["id"] + ".txt"), encoding="utf8").read().split("\n", 2)[-1]} for q in questions]
        with open(os.path.join(out_dir, "search.json"), "w", encoding="utf8") as f:
            json.dump(search, f, ensure_ascii=False, separators=(",", ":"))
        # reconciliation report
        img_refs = json.dumps(blocks).count('"t": "Image"') or json.dumps(blocks).count('"t":"Image"')
        tbl_refs = json.dumps(blocks).count('"t": "Table"') or json.dumps(blocks).count('"t":"Table"')
        excluded = []
        for e in seg.get("exclude", []):
            excluded.append({"from": e["from"], "to": e["to"], "kind": e.get("kind"), "reason": e.get("reason", ""),
                             "text": ("[скрыто: персональные данные]" if e.get("kind") == "personal" else
                                      " / ".join(block_text(blocks[i])[:80] for i in range(e["from"], e["to"] + 1))[:300])})
        excluded_imgs = sum(json.dumps(blocks[e["from"]:e["to"] + 1]).count('"Image"') for e in seg.get("exclude", []))
        excluded_tbls = sum(json.dumps(blocks[e["from"]:e["to"] + 1]).count('"Table"') for e in seg.get("exclude", []))
        report = {
            "id": disc,
            "structure": structure,
            "tickets": len(tickets),
            "questions": len(questions),
            "source_blocks": len(blocks),
            "source_image_refs": img_refs,
            "source_table_refs": tbl_refs,
            "excluded_image_refs": excluded_imgs,
            "excluded_table_refs": excluded_tbls,
            "output_images": totals["images"],
            "output_unique_image_files": len([v for v in cache.values() if v]),
            "output_tables": totals["tables"],
            "dropped_placeholder_images": totals["dropped_placeholder_images"],
            "withheld_third_party_images": totals["withheld_images"],
            "missing_images": totals["missing_images"],
            "demoted_long_headings": ctx["demoted_headers"],
            "dropped_artifact_lines": [redact(a) for a in ctx["artifacts"]],
            "citation_pill_lines": ctx["cite_pills"],
            "title_leadins_stripped": ctx["stripped_leadins"],
            "title_block_false": sum(1 for q in seg["questions"] if not q.get("titleBlock", True)),
            "excluded_ranges": excluded,
            "empty_answers": [q["id"] for q in questions if q["chars"] < 80],
            "chars_total": sum(q["chars"] for q in questions),
            "seg_notes": seg.get("notes", []),
        }
        os.makedirs(REPORT_DIR, exist_ok=True)
        with open(os.path.join(REPORT_DIR, disc + ".json"), "w", encoding="utf8") as f:
            json.dump(report, f, ensure_ascii=False, indent=1)
        print("%-15s tickets=%-3d questions=%-3d images=%d/%d(src, excl %d, placeholders %d) tables=%d/%d chars=%d artifacts=%d empty=%s missing=%s"
              % (disc, len(tickets), len(questions), totals["images"], img_refs, excluded_imgs, totals["dropped_placeholder_images"],
                 totals["tables"], tbl_refs, report["chars_total"], len(ctx["artifacts"]), report["empty_answers"], totals["missing_images"]))
        return content
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def main():
    cfg = json.load(open(os.path.join(HERE, "disciplines.json"), encoding="utf8"))
    orphans_path = os.path.join(HERE, "orphan_images.json")
    orphans = json.load(open(orphans_path, encoding="utf8")) if os.path.exists(orphans_path) else {}
    wanted = [a for a in sys.argv[1:] if not a.startswith("--")] or [d["id"] for d in cfg]
    for d in cfg:
        if d["id"] in wanted:
            build(d["id"], d, orphans)


if __name__ == "__main__":
    main()
