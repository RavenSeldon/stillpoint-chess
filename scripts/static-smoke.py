"""Verify that the production build works beneath a GitHub Pages-style subpath."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.request import urlopen
from urllib.parse import urljoin
from tempfile import TemporaryDirectory
import shutil
import re
import json

root = Path(__file__).resolve().parents[1]
with TemporaryDirectory() as temp:
    target = Path(temp) / "sample-repository"
    shutil.copytree(root / "dist", target)

    class Handler(SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=temp, **kwargs)

        def log_message(self, *args):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    base = f"http://127.0.0.1:{server.server_address[1]}/sample-repository/"

    def fetch(path):
        with urlopen(urljoin(base, path)) as response:
            body = response.read()
            assert response.status == 200, path
            return body

    try:
        # Vite keeps dist between builds. Reject leftover rehearsals and archives
        # even if the service worker has correctly omitted them from its cache.
        for item in target.rglob("*"):
            name = item.name.lower()
            assert name != "arena" and not name.endswith(".zip"), item
            if name.endswith((".htm", ".html")):
                assert item == target / "index.html", item
        html = fetch("").decode()
        assert not re.search(r'(?:src|href)="[^"]*\barena(?:/|")', html, re.I)

        scripts = re.findall(r'<script[^>]+src="([^"]+)"', html)
        links = re.findall(r'<link(?![^>]*rel="canonical")[^>]+href="([^"]+)"', html)
        for path in scripts + links:
            fetch(path)
        manifest = json.loads(fetch("manifest.webmanifest"))
        for icon in manifest["icons"]:
            fetch(icon["src"])
        sw = fetch("sw.js").decode()
        items = json.loads(re.search(r"const ASSETS=(\[.*?\]);", sw).group(1))
        assert not any(path.startswith("./arena/") for path in items)
        assert all(path in items for path in scripts), "Offline entry script missing"
        vite = json.loads((target / ".vite" / "manifest.json").read_text())
        bundles = {"./" + file for chunk in vite.values()
                   for file in [chunk["file"], *chunk.get("css", []), *chunk.get("assets", [])]}
        assert {path for path in items if path.startswith("./assets/")} == bundles, "Stale or missing offline bundle"
        for path in items:
            fetch(path)
        scenes = {"./art/" + name + ".webp" for name in ("eclipse", "rook", "grove", "queen")}
        scenes.update(
            f"./art/{theme}/{room}.webp"
            for theme in ("indigo", "paper", "forest", "ember", "cosmos")
            for room in ("hero", "pixy", "openings", "masters")
        )
        missing = (scenes | {"./board-access.css", "./controls.css", "./index.html"}) - set(items)
        assert not missing, f"Missing offline trainer assets: {sorted(missing)}"
        for scene in scenes:
            header = (target / scene).read_bytes()[:12]
            assert header[:4] == b"RIFF" and header[8:] == b"WEBP", scene
        assert any(path.endswith("stockfish-19-lite-single.wasm") for path in items)
        print(
            "STATIC HTTP SMOKE: PASS at /sample-repository/; "
            f"{len(items)} precached assets, Stockfish WASM, and manifest icons served"
        )
    finally:
        server.shutdown()
        server.server_close()
        thread.join()
