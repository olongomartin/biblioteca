"""Pruebas de Mi biblioteca:  pip install pytest playwright pillow && playwright install chromium && pytest -q tests"""
import functools, http.server, json, threading
from pathlib import Path
import pytest
from PIL import Image, ImageDraw, ImageFilter
from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).parent.parent
PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
VIEJOS = [
    dict(id="seed-nemo", titulo="Nemo", autor="Gonzalo Hidalgo Bayal", generos=["Novela"], temas=["silencio"], estado="leyendo", valoracion=0, isbn="978-84-9066-209-0", color="#123456", portada=PNG, paginas=288, added=2),
    dict(id="b-1", titulo="Cien años de soledad", autor="Gabriel García Márquez", generos=["Novela"], temas=[], estado="leido", valoracion=5, portada="", added=1),
]


def ean(cod, m=3, alto=160):
    L = "0001101 0011001 0010011 0111101 0100011 0110001 0101111 0111011 0110111 0001011".split()
    P = "LLLLLL LLGLGG LLGGLG LLGGGL LGLLGG LGGLLG LGGGLL LGLGLG LGLGGL LGGLGL".split()
    inv = lambda s: "".join("10"[int(c)] for c in s)
    b = "101" + "".join(L[int(c)] if p == "L" else inv(L[int(c)])[::-1] for c, p in zip(cod[1:7], P[int(cod[0])])) + "01010" + "".join(inv(L[int(c)]) for c in cod[7:]) + "101"
    im = Image.new("L", (1280, 960), 205); d = ImageDraw.Draw(im)
    x0, y0 = (1280 - 95 * m) // 2, (960 - alto) // 2
    d.rectangle([x0 - 12 * m, y0 - 20, x0 + 107 * m, y0 + alto + 40], fill=235)
    for i, c in enumerate(b):
        if c == "1": d.rectangle([x0 + i * m, y0, x0 + i * m + m - 1, y0 + alto], fill=35)
    return im.convert("RGB")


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
    c.route("https://www.googleapis.com/**", lambda r: r.fulfill(json=dict(items=[dict(volumeInfo=dict(title="Nemo", authors=["Gonzalo Hidalgo Bayal"], publisher="Tusquets", publishedDate="2016-02-02", pageCount=288, language="es", description="<p>Un hombre <b>calla</b>.</p>", industryIdentifiers=[dict(identifier="9788490662090")]))]), headers=H))
    c.route("https://openlibrary.org/**", lambda r: r.fulfill(json={}, headers=H))
    yield c
    assert c.errores == []
    c.close()


def abre(ctx, web, viejos=None):
    p = ctx.new_page()
    if viejos is not None:
        p.goto(web + "manifest.json")
        p.evaluate("v=>localStorage.setItem('biblioteca_v1',JSON.stringify(v))", viejos)
    p.goto(web)
    p.wait_for_function("document.querySelector('#lista').children.length>0")
    return p


def libros(p):
    return p.evaluate("books")


def test_migra_version_1(ctx, web):
    p = abre(ctx, web, VIEJOS)
    assert len(libros(p)) == 2
    assert p.evaluate("fotoDe('seed-nemo').then(b=>b.type)") == "image/png"
    assert p.evaluate("!!localStorage.getItem('biblioteca_v1')")
    p.reload(); p.wait_for_selector(".ficha")
    assert p.locator(".ficha").count() == 2
    p.wait_for_function("document.querySelector('.tapa img').naturalWidth>0")


def test_vaciar_no_resucita_y_se_deshace(ctx, web):
    p = abre(ctx, web, VIEJOS); p.on("dialog", lambda d: d.accept())
    p.click("#menuBtn"); p.click("[data-hacer=vacia]"); p.wait_for_selector(".vacio")
    p.reload(); p.wait_for_selector(".vacio")
    p.click(".vacio [data-hacer=importa]"); p.fill("#tJson", json.dumps(VIEJOS)); p.click("#bImp"); p.wait_for_selector(".ficha")
    p.click("#menuBtn"); p.click("[data-hacer=vacia]"); p.wait_for_selector(".vacio")
    p.click("#tostada button"); p.wait_for_selector(".ficha")
    assert p.evaluate("fotoDe('seed-nemo').then(b=>b.size)") > 0


def test_busca_sin_tildes_y_varias_palabras(ctx, web):
    p = abre(ctx, web, VIEJOS)
    p.fill("#q", "marquez cien"); p.wait_for_function("document.querySelectorAll('.ficha').length==1")
    p.fill("#q", "zzz"); p.wait_for_selector(".vacio"); p.click("[data-hacer=nuevoBusca]")
    assert p.input_value("#f_titulo") == "zzz"


def test_editar_conserva_color_y_foto(ctx, web):
    p = abre(ctx, web, VIEJOS)
    p.click("[data-abre=seed-nemo]"); p.click("#edita"); p.fill("#f_notas", "Firmado"); p.click("#bGuarda")
    p.wait_for_selector("#velo", state="hidden")
    b = next(x for x in libros(p) if x["id"] == "seed-nemo")
    assert (b["color"], b["notas"], b["foto"]) == ("#123456", "Firmado", True)


def test_cerrar_con_cambios_pregunta(ctx, web):
    p = abre(ctx, web, VIEJOS); dijo = []
    p.on("dialog", lambda d: (dijo.append(d.message), d.dismiss()))
    p.click("#addBtn"); p.fill("#f_titulo", "A medias"); p.keyboard.press("Escape")
    assert dijo and p.is_visible("#f_titulo")


def test_prestar_estado_y_eliminar(ctx, web):
    p = abre(ctx, web, VIEJOS)
    p.click("[data-cicla=seed-nemo]"); p.wait_for_selector("[data-cicla=seed-nemo].leido")
    p.click("[data-abre=b-1]"); p.fill("#aquien", "Ana"); p.click("#presta button"); p.wait_for_selector("text=Me lo ha devuelto")
    p.click(".cerrar"); p.click("[data-estado=prestado]"); assert p.locator(".ficha").count() == 1
    p.click("[data-abre=b-1]"); p.click("#edita"); p.click("#bBorra"); p.wait_for_function("books.length==1")
    p.click("#tostada button"); p.wait_for_function("books.length==2")


def test_copia_ida_y_vuelta(ctx, web, tmp_path):
    p = abre(ctx, web, VIEJOS); p.evaluate("navigator.canShare=undefined")
    p.click("#menuBtn")
    with p.expect_download() as d: p.click("[data-hacer=copia]")
    f = tmp_path / "c.json"; d.value.save_as(f); j = json.loads(f.read_text("utf-8"))
    assert len(j) == 2 and any(x["portada"] == PNG for x in j)
    r = p.evaluate("t=>mete(leeJSON(t))", f.read_text("utf-8")); assert r == dict(nuevos=0, comp=0, igual=2)


def test_importar_ids_repetidos_codigo_y_completar(ctx, web):
    p = abre(ctx, web, VIEJOS)
    l = [dict(id="1", titulo="Uno", autor="A"), dict(id="1", titulo="Dos", autor="B", color='red"><img src=x onerror=window.MAL=1>', generos="<b>x</b>, y", portada="javascript:alert(1)"),
         dict(titulo="Cien anos de soledad", autor="Gabriel Garcia Marquez", sinopsis="Macondo")]
    r = p.evaluate("t=>mete(leeJSON(t))", "Claro:\n```json\n" + json.dumps(l) + "\n```"); assert r == dict(nuevos=2, comp=1, igual=0)
    p.evaluate("pinta()"); b = libros(p); assert len({x["id"] for x in b}) == 4
    assert next(x for x in b if x["titulo"] == "Dos")["portada"] == "" and p.evaluate("window.MAL") is None


def test_isbn(ctx, web):
    p = abre(ctx, web)
    assert p.evaluate("['978-84-9066-209-0','8490662098','84-9066-209-8','9788490662091','123'].map(isbn13)")[0] == "9788490662090"
    assert p.evaluate("isbn13('0306406152')") == "9780306406157"
    assert p.evaluate("isbn13('9788490662091')") == ""


def test_lector_en_imagenes_dificiles(ctx, web):
    p = abre(ctx, web); import base64, io
    def lee(im):
        b = io.BytesIO(); im.save(b, "JPEG", quality=70)
        return p.evaluate("""u=>new Promise(ok=>{const i=new Image();i.onload=()=>ok(leeImagen(aLienzo(i,i.width,i.height,1100)));i.src=u})""", "data:image/jpeg;base64," + base64.b64encode(b.getvalue()).decode())
    for cod in ["9788490662090", "9788420414072", "9780306406157"]:
        b = ean(cod, 4)
        casos = [b, b.rotate(7, fillcolor=(200,) * 3), b.rotate(180), b.rotate(90, expand=True), b.filter(ImageFilter.GaussianBlur(2)), b.filter(ImageFilter.GaussianBlur(1.5)).rotate(-5, fillcolor=(200,) * 3), ean(cod, 3), ean(cod, 8, 500),
                 Image.composite(b, Image.new("RGB", b.size, (20,) * 3), Image.linear_gradient("L").rotate(90).resize(b.size).point(lambda v: 110 + v // 2))]
        assert [lee(c) for c in casos] == [cod] * len(casos)
    assert lee(Image.effect_noise((1280, 960), 90).convert("RGB")) == ""


def test_escanear_con_camara(ctx, web):
    p = abre(ctx, web)
    p.click("#escaneaBtn"); p.wait_for_selector("text=Datos encontrados", timeout=15000)
    assert p.input_value("#f_titulo") == "Nemo" and p.input_value("#f_sinopsis") == "Un hombre calla."
    p.click("#bGuarda"); p.wait_for_selector(".ficha")
    p.click("#tostada button"); p.wait_for_selector("text=Ya tienes este libro", timeout=15000)


def test_sin_conexion(ctx, web):
    p = abre(ctx, web, VIEJOS)
    p.evaluate("navigator.serviceWorker.ready"); p.wait_for_function("navigator.serviceWorker.controller")
    ctx.unroute_all(); ctx.set_offline(True)
    p.reload(); p.wait_for_selector(".ficha"); assert p.locator(".ficha").count() == 2
    assert p.is_visible("text=Sin conexión")
    p.click("#addBtn"); p.fill("#f_titulo", "Sin red"); p.click("#bGuarda"); p.wait_for_function("books.length==3")
    p.reload(); p.wait_for_function("document.querySelectorAll('.ficha').length==3"); ctx.set_offline(False)


def test_avisa_si_no_puede_guardar(ctx, web):
    p = abre(ctx, web, VIEJOS)
    p.evaluate("IDBObjectStore.prototype.put=()=>{throw new DOMException('x','QuotaExceededError')};0")
    p.click("#addBtn"); p.fill("#f_titulo", "No cabe"); p.click("#bGuarda"); p.wait_for_selector(".aviso.mal", state="attached")
    assert p.is_visible("#f_titulo") and len(libros(p)) == 2


def test_no_se_desborda(ctx, web):
    p = abre(ctx, web, VIEJOS); p.click("#menuBtn"); p.click("[data-hacer=letra]"); p.keyboard.press("Escape")
    for w in (320, 390, 1280):
        p.set_viewport_size(dict(width=w, height=800))
        for v in ("#vShelf", "#vCards", "#addBtn"):
            p.click(v); assert p.evaluate("document.documentElement.scrollWidth<=innerWidth && document.querySelector('#velo').scrollWidth<=innerWidth"), (w, v)
        p.click(".cerrar")


def test_entrada_dura_tres_segundos_y_sale_una_vez(nav, web):
    c = nav.new_context(viewport=dict(width=390, height=844), reduced_motion="no-preference"); p = c.new_page()
    p.goto(web); assert p.is_visible("#intro"); p.wait_for_selector("#intro", state="hidden", timeout=3600)
    p.reload(); assert not p.is_visible("#intro"); c.close()
    c = nav.new_context(reduced_motion="no-preference"); p = c.new_page(); p.goto(web); p.click("#intro"); assert not p.is_visible("#intro"); c.close()
