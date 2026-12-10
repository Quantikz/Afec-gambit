#!/usr/bin/env python3
"""Builds index.html from src/app.src.html by inlining the piece images."""
import base64, json, pathlib
root = pathlib.Path(__file__).parent
src = (root / "src" / "app.src.html").read_text()
pieces = {c + p: "data:image/svg+xml;base64," + base64.b64encode((root / "assets" / "pieces" / f"{c}{p}.svg").read_bytes()).decode()
          for c in "wb" for p in "KQRBNP"}
(root / "index.html").write_text(src.replace("/*PIECES*/{}", json.dumps(pieces)))
print("Wrote index.html")
