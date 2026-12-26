#!/usr/bin/env python3
"""Builds index.html from src/app.src.html by inlining the piece images."""
import base64, json, pathlib, subprocess
root = pathlib.Path(__file__).parent
src = (root / "src" / "app.src.html").read_text()
for mark, name in (("/*TRAIN*/", "train.js"), ("/*COURSE*/", "course.js"), ("/*ACCOUNT*/", "account.js"), ("/*GLASSCSS*/", "glass.css"), ("/*GLASSJS*/", "glass.js"), ("/*BACKJS*/", "back.js"), ("/*EXAMPLES*/[]", "examples.json")):
    assert src.count(mark) == 1, mark
    src = src.replace(mark, (root / "src" / name).read_text().replace("</", "<\\/") if name.endswith("json") else (root / "src" / name).read_text())
pieces = {c + p: "data:image/svg+xml;base64," + base64.b64encode((root / "assets" / "pieces" / f"{c}{p}.svg").read_bytes()).decode()
          for c in "wb" for p in "KQRBNP"}
try:
    build = subprocess.check_output(["git", "log", "-1", "--format=%h", "--", "src", "sw.js"], cwd=root, text=True).strip()
except Exception:
    build = "dev"
(root / "index.html").write_text(src.replace("/*PIECES*/{}", json.dumps(pieces)).replace("__BUILD__", build))
print("Wrote index.html")
