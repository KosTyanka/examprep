"""Shared helpers for working with pandoc JSON ASTs of the source documents."""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
AST_DIR = os.path.join(HERE, "ast")
SRC_DIR = os.path.join(HERE, "sources")
SEG_DIR = os.path.join(HERE, "seg")

DISCIPLINES = ["toponymics", "geoecology", "tourism", "population", "remote-sensing"]


def utf8_stdout():
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass


def load_ast(disc):
    with open(os.path.join(AST_DIR, disc + ".json"), encoding="utf8") as f:
        return json.load(f)


def inline_text(inl):
    out = []
    for x in inl:
        t = x["t"]
        if t == "Str":
            out.append(x["c"])
        elif t in ("Space", "SoftBreak", "LineBreak"):
            out.append(" ")
        elif t in ("Emph", "Strong", "Underline", "SmallCaps", "Strikeout", "Superscript", "Subscript"):
            out.append(inline_text(x["c"]))
        elif t == "Span":
            out.append(inline_text(x["c"][1]))
        elif t == "Link":
            out.append(inline_text(x["c"][1]))
        elif t == "Quoted":
            out.append("«" + inline_text(x["c"][1]) + "»")
        elif t == "Math":
            out.append(x["c"][1])
        elif t == "Image":
            out.append("[IMG]")
        elif t == "Code":
            out.append(x["c"][1])
        elif t == "Note":
            out.append("")
        elif t == "Cite":
            out.append(inline_text(x["c"][1]))
    return "".join(out)


def table_text(b):
    # pandoc >= 2.10 table: [attr, caption, colspecs, head, bodies, foot]
    rows = []

    def cells_of_rows(rs):
        for r in rs:
            cells = []
            for c in r[1]:
                cells.append(" ".join(block_text(bb) for bb in c[4]))
            rows.append(" | ".join(cells))

    _, caption, _, head, bodies, foot = b["c"]
    cells_of_rows(head[1])
    for body in bodies:
        cells_of_rows(body[2])
        cells_of_rows(body[3])
    cells_of_rows(foot[1])
    cap = " ".join(block_text(bb) for bb in caption[1])
    return ("[ТАБЛИЦА" + (": " + cap if cap else "") + "]\n" + "\n".join(rows))


def block_text(b):
    t = b["t"]
    if t in ("Para", "Plain"):
        return inline_text(b["c"])
    if t == "Header":
        return inline_text(b["c"][2])
    if t == "OrderedList":
        start = b["c"][0][0]
        return "\n".join("%d. %s" % (start + i, "\n".join(block_text(x) for x in it)) for i, it in enumerate(b["c"][1]))
    if t == "BulletList":
        return "\n".join("• " + "\n".join(block_text(x) for x in it) for it in b["c"])
    if t == "BlockQuote":
        return "\n".join(block_text(x) for x in b["c"])
    if t == "Div":
        return "\n".join(block_text(x) for x in b["c"][1])
    if t == "Table":
        return table_text(b)
    if t == "LineBlock":
        return "\n".join(inline_text(l) for l in b["c"])
    if t == "CodeBlock":
        return b["c"][1]
    if t == "Figure":
        return "[FIGURE] " + "\n".join(block_text(x) for x in b["c"][2])
    if t == "DefinitionList":
        return "\n".join(inline_text(term) + ": " + " ".join(block_text(x) for d in defs for x in d) for term, defs in b["c"])
    return ""


def block_summary(b):
    t = b["t"]
    if t == "Header":
        return "H%d %s" % (b["c"][0], inline_text(b["c"][2]))
    if t == "OrderedList":
        items = b["c"][1]
        first = block_text(items[0][0]) if items and items[0] else ""
        extra = sum(len(it) - 1 for it in items)
        return "OL start=%d items=%d nested_blocks=%d :: %s" % (b["c"][0][0], len(items), extra, first)
    if t == "BulletList":
        return "BL items=%d :: %s" % (len(b["c"]), block_text(b["c"][0][0]) if b["c"] and b["c"][0] else "")
    if t == "BlockQuote":
        return "BQ(%d) :: %s" % (len(b["c"]), " / ".join(block_text(x) for x in b["c"]))
    if t == "Table":
        return "TABLE :: " + table_text(b).replace("\n", " // ")
    return block_text(b)


def norm(s):
    s = s.lower().replace("ё", "е")
    s = re.sub(r"[^\w]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()
