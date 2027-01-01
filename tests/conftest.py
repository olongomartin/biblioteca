"""Servidor, navegador con cámara simulada y contexto de móvil"""
import functools, http.server, threading
from pathlib import Path
import pytest
from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).parent.parent


class Mudo(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


@pytest.fixture(scope="session")
def web():
    s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Mudo, directory=str(RAIZ)))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{s.server_port}/"
    s.shutdown()


@pytest.fixture(scope="session")
def nav(tmp_path_factory):
    v = tmp_path_factory.mktemp("v") / "c.mjpeg"
    from test_app import ean
    im = ean("9788490662090", 4); im.save(v, "JPEG", quality=85)
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", f"--use-file-for-fake-video-capture={v}"])
        yield b
        b.close()


@pytest.fixture
def ctx(nav):
    c = nav.new_context(viewport=dict(width=390, height=844), has_touch=True, reduced_motion="reduce", permissions=["camera"])
    c.errores = []
    c.on("weberror", lambda e: c.errores.append(str(e.error)))
    H = {"Access-Control-Allow-Origin": "*"}
    c.route("https://openlibrary.org/**", lambda r: r.fulfill(json={}, headers=H))
    c.route("https://es.wikipedia.org/**", lambda r: r.fulfill(status=404, json={"error": "no"}, headers=H))
    E = {"inv:1": dict(claims={"wdt:P1476": ["Nemo"], "wdt:P407": ["wd:Q1321"], "wdt:P577": ["2016"], "wdt:P629": ["inv:2"]}, image={}), "inv:2": dict(claims={"wdt:P50": ["inv:3"]}), "inv:3": dict(labels={"en": "Gonzalo Hidalgo Bayal"}, claims={})}
    c.route("https://inventaire.io/**", lambda r: r.fulfill(json=dict(entities=E, redirects={"isbn:9788490662090": "inv:1"}) if "9788490662090" in r.request.url else dict(entities={}), headers=H))
    yield c
    assert c.errores == []
    c.close()


