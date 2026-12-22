#!/usr/bin/env python3
"""Builds the animation preset (.ffx) that defines Null Snap's pseudo effect
and prints it as the JavaScript string literal embedded in Null Snap.jsx
(CONTROLS_PRESET_DATA).

An .ffx is a big-endian RIFF ("RIFX") file. The pseudo effect definition sits
in two lists: 'parT' (one 'pard' record per parameter: type, name, ranges,
plus a 'pdnm' record with popup items or a checkbox label) and 'tdgp' (one
'tdbs' list per parameter with its stream settings and default value). Fields
that aren't understood are copied from a template preset: by default the
preset already embedded in Null Snap.jsx, which contains a root, a checkbox,
a popup and a slider parameter.

Usage:
    python3 build_controls_preset.py [template.ffx | Null Snap.jsx] > literal.txt
    python3 build_controls_preset.py --ffx out.ffx [template]

After Effects caches a pseudo effect definition by its match name, so a
changed definition needs a new MATCH_NAME (and preset file name in the script).
"""
import os
import re
import struct
import sys

MATCH_NAME = "Pseudo/NullSnap_v1"
DISPLAY_NAME = "Null Snap"
ANCHOR_LABELS = ["Top Left", "Top Center", "Top Right",
                 "Mid Left", "Center", "Mid Right",
                 "Bottom Left", "Bottom Center", "Bottom Right"]
PARAMS = [
    ("check", "Show Stroke", {"default": 0}),
    ("popup", "Anchor Point", {"items": ANCHOR_LABELS, "default": 5}),
    ("slider", "Null Size", {"vmin": 0, "vmax": 100000, "smin": 0, "smax": 500,
                             "default": 100, "precision": 1}),
]
BUILTIN = "ADBE Effect Built In Params"
PARAM_TYPES = {"root": 0, "check": 4, "popup": 7, "slider": 10}


def load_template(path):
    data = open(path, "rb").read()
    if path.endswith(".jsx"):
        text = data.decode("utf-8")
        block = re.search(r"var CONTROLS_PRESET_DATA =(.*?);\n", text, re.S).group(1)
        literal = "".join(re.findall(r'"((?:[^"\\]|\\.)*)"', block))
        return re.sub(r"\\x([0-9A-Fa-f]{2})|\\(.)",
                      lambda m: chr(int(m.group(1), 16)) if m.group(1) else m.group(2),
                      literal).encode("latin-1")
    return data


def parse(b, off, end):
    nodes = []
    while off + 8 <= end:
        tag = b[off:off + 4]
        size = struct.unpack(">I", b[off + 4:off + 8])[0]
        if tag == b"LIST":
            nodes.append((b"LIST", b[off + 8:off + 12], parse(b, off + 12, off + 8 + size)))
        else:
            nodes.append((tag, b[off + 8:off + 8 + size]))
        off += 8 + size + (size & 1)
    return nodes


def serialize(nodes):
    out = b""
    for n in nodes:
        if n[0] == b"LIST":
            body = n[1] + serialize(n[2])
            out += b"LIST" + struct.pack(">I", len(body)) + body
        else:
            out += n[0] + struct.pack(">I", len(n[1])) + n[1] + (b"\0" if len(n[1]) & 1 else b"")
    return out


def tdmn(name):
    raw = name.encode("utf-8")
    assert len(raw) < 40, name
    return (b"tdmn", raw + b"\0" * (40 - len(raw)))


def utf8(text):
    raw = text.encode("utf-8")
    return b"Utf8" + struct.pack(">I", len(raw)) + raw


def name_of(node):
    return node[1].split(b"\0")[0].decode("utf-8")


def template_params(tree):
    """Returns the template's besc list, its sspc list, the parT and tdgp
    records of one parameter per kind (root, check, popup, slider), and the
    records of the trailing built-in parameters."""
    besc = tree[1][2]
    sspc = besc[4][2]
    part, tdgp = sspc[1][2], sspc[2][2]

    records, current = {}, None
    for n in part:
        if n[0] == b"tdmn":
            current = name_of(n)
            records[current] = {"part": []}
        elif n[0] != b"parn":
            records[current]["part"].append(n)
    builtin_part = [tdmn(BUILTIN)] + records.pop(BUILTIN)["part"]

    tail, current = [], None
    for n in tdgp:
        if n[0] == b"tdmn":
            current = name_of(n)
        if current == BUILTIN or tail:
            tail.append(n)
        elif n[0] == b"LIST" and current in records:
            records[current]["tdgp"] = n[2]

    kinds = dict((v, k) for k, v in PARAM_TYPES.items() if k != "root")
    templates = {}
    for mn, rec in records.items():
        kind = "root" if mn.endswith("-0000") else kinds.get(rec["part"][0][1][15])
        if kind and kind not in templates:
            templates[kind] = rec
    return besc, sspc, templates, builtin_part, tail


def build(template):
    tree = parse(template, 12, len(template))
    head = tree[0]
    besc, sspc, templates, builtin_part, tail = template_params(tree)
    beso, tdsp_effect, tdsp_end = besc[0], besc[1], besc[3]
    fnam, extra = sspc[0], sspc[3:]

    part = [(b"parn", struct.pack(">I", len(PARAMS) + 2))]
    tdgp = [(b"tdsb", struct.pack(">I", 1)), (b"tdsn", utf8(DISPLAY_NAME))]
    for index, (kind, name, opt) in enumerate([("root", "", {})] + PARAMS):
        param_mn = "%s-%04d" % (MATCH_NAME, index)
        tpl = templates[kind]
        pard = bytearray(tpl["part"][0][1])
        if kind != "root":
            raw = name.encode("utf-8")
            assert len(raw) <= 31, name
            pard[16:48] = raw + b"\0" * (32 - len(raw))
        if kind == "popup":
            struct.pack_into(">HH", pard, 60, len(opt["items"]), opt["default"])
        elif kind == "check":
            pard[60] = 1 if opt["default"] else 0
        elif kind == "slider":
            struct.pack_into(">fffff", pard, 104, opt["vmin"], opt["vmax"],
                             opt["smin"], opt["smax"], opt["default"])
            struct.pack_into(">HH", pard, 124, opt["precision"], 0)
        # Bytes past the used fields hold uninitialized memory in saved presets.
        clear_from = 128 if kind == "slider" else 64
        pard[clear_from:] = b"\0" * (148 - clear_from)
        part += [tdmn(param_mn), (b"pard", bytes(pard))]
        if kind == "popup":
            part.append((b"pdnm", utf8("|".join(opt["items"])) + b"\0"))
        elif kind == "check":
            part.append((b"pdnm", utf8("") + b"\0"))

        stream = []
        for n in tpl["tdgp"]:
            if n[0] == b"tdsn":
                n = (b"tdsn", utf8(DISPLAY_NAME if kind == "root" else name))
            elif n[0] == b"cdat":
                n = (b"cdat", struct.pack(">d", float(opt.get("default", 0))) + b"\0" * 32)
            elif n[0] == b"tdum" and kind == "slider":
                n = (b"tdum", struct.pack(">d", opt["smin"]))
            elif n[0] == b"tduM" and kind == "slider":
                n = (b"tduM", struct.pack(">d", opt["smax"]))
            stream.append(n)
        tdgp += [tdmn(param_mn), (b"LIST", b"tdbs", stream)]
    part += builtin_part
    tdgp += tail

    effect_items = list(tdsp_effect[2])
    effect_items[3] = (b"LIST", b"tdsi", [effect_items[3][2][0], tdmn(MATCH_NAME)])
    new_besc = (b"LIST", b"besc", [
        beso, (b"LIST", b"tdsp", effect_items), (b"tdsn", utf8(DISPLAY_NAME)), tdsp_end,
        (b"LIST", b"sspc", [fnam, (b"LIST", b"parT", part), (b"LIST", b"tdgp", tdgp)] + extra),
    ])
    body = b"FaFX" + serialize([head, new_besc])
    return b"RIFX" + struct.pack(">I", len(body)) + body


def js_literal(data):
    chars = [chr(c) if 0x20 <= c < 0x7F and chr(c) not in '\\"' else "\\x%02X" % c for c in data]
    lines, line = [], ""
    for ch in chars:
        if len(line) + len(ch) > 96:
            lines.append(line)
            line = ""
        line += ch
    lines.append(line)
    return "    var CONTROLS_PRESET_DATA =\n" + " +\n".join('        "%s"' % l for l in lines) + ";\n"


if __name__ == "__main__":
    args = sys.argv[1:]
    out_ffx = None
    if args[:1] == ["--ffx"]:
        out_ffx, args = args[1], args[2:]
    default_template = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "Null Snap.jsx")
    preset = build(load_template(args[0] if args else default_template))
    if out_ffx:
        open(out_ffx, "wb").write(preset)
    else:
        sys.stdout.write(js_literal(preset))
