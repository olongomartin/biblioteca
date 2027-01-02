"""Google Drive, con un Google de mentira: entrar, guardar, traer y lo que puede ir mal."""
import json, re
from urllib.parse import parse_qs, urlparse
import pytest
from test_copias import datos, va
from test_app import abre

LIBROS = [dict(id="b-1", titulo="Nemo", autor="X", sinopsis="s", added=1), dict(id="b-2", titulo="Rayo", autor="Y", sinopsis="s", added=2)]
H = {"Access-Control-Allow-Origin": "*", "Access-Control-Expose-Headers": "Location", "Access-Control-Allow-Headers": "*, Authorization, Content-Type, X-Upload-Content-Type, X-Upload-Content-Length", "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT"}


class Google:
    def __init__(s): s.f, s.idas, s.modo, s.reloj, s.permisos = {}, [], "", 0, 0

    def pon(s, c, conID=True):
        def js(r): x = r.fetch(); t = x.text(); assert "const DRIVE='" in t; r.fulfill(response=x, body=re.sub(r"const DRIVE='[^']*'", "const DRIVE='%s'" % ("cliente-de-prueba" if conID else ""), t))
        c.route("**/datos.js", js); c.route("https://accounts.google.com/**", s.entra); c.route("https://www.googleapis.com/**", s.api)

    def entra(s, r):
        q = {k: v[0] for k, v in parse_qs(urlparse(r.request.url).query).items()}; s.idas.append(q); s.permisos += 1
        fin = "error=access_denied" if s.modo == "niega" else f"access_token=T{s.permisos}&token_type=Bearer&expires_in=3600&scope={q['scope']}"
        r.fulfill(content_type="text/html", body=f"<script>location.replace({json.dumps(q['redirect_uri'] + '#state=' + ('otro' if s.modo == 'falso' else q['state']) + '&' + fin)})</script>")

    def api(s, r):
        q, u = r.request, urlparse(r.request.url); a = {k: v[0] for k, v in parse_qs(u.query).items()}; di = lambda j, st=200, **h: r.fulfill(status=st, json=j, headers={**H, **h})
        if q.method == "OPTIONS": return r.fulfill(status=204, headers=H)
        if "sesion" in a:
            f = s.f[a["sesion"]]; f["datos"] = q.post_data_buffer; f["size"] = str(len(f["datos"])); s.reloj += 1; f["modifiedTime"] = f"2027-01-02T10:{s.reloj:02d}:00.000Z"; return di({})
        assert q.headers["authorization"].startswith("Bearer T")
        if s.modo == "caduca": s.modo = ""; return di(dict(error=dict(code=401)), 401)
        if s.modo == "lleno" and "upload" in u.path: return di(dict(error=dict(errors=[dict(reason="storageQuotaExceeded")])), 403)
        if u.path.endswith("/about"): return di(dict(user=dict(emailAddress="ana@example.com")))
        if a.get("alt") == "media": return r.fulfill(body=s.f[u.path.split("/")[-1]]["datos"], headers=H)
        if q.method == "GET":
            v = re.search(r"value='(\w+)'", a["q"])[1]; return di(dict(files=sorted([{k: x for k, x in f.items() if k != "datos"} for f in s.f.values() if f["appProperties"]["biblioteca"] == v], key=lambda f: f.get("modifiedTime", ""), reverse=True)))
        i = u.path.split("/")[-1] if q.method == "PATCH" else f"f{len(s.f)}"; s.f.setdefault(i, dict(id=i)).update(q.post_data_json)
        return di(dict(id=i), Location=f"https://www.googleapis.com/upload/drive/v3/files?sesion={i}") if "upload" in u.path else di(dict(id=i))

    def copias(s): return [f for f in s.f.values() if f["appProperties"]["biblioteca"] == "copia"]


@pytest.fixture
def g(): return Google()


def guarda(p, web):
    p.goto(web); p.click("#copiaBtn"); p.click("[data-copia=guarda]")


def segundo(nav, g):
    c = nav.new_context(viewport=dict(width=390, height=844), reduced_motion="reduce"); g.pon(c); return c, c.new_page()


def test_sin_id_no_se_ve_nada(ctx, web, g):
    g.pon(ctx, False); p = abre(ctx, web, LIBROS); p.click("#copiaBtn"); assert p.locator("[data-copia=guarda]").count() == 0; p.goto(web + "copia.html?drive=guarda"); p.wait_for_selector("#xTodo"); assert not p.is_visible("text=Google Drive") and not g.idas


def test_de_un_dispositivo_a_otro_y_vuelta(ctx, nav, web, g):
    g.pon(ctx); p = abre(ctx, web, LIBROS); guarda(p, web); p.fill("#dNom", "Móvil de Ana"); p.click("#dVa"); p.wait_for_selector("text=Guardado en Drive como «Copia de Móvil de Ana»")
    assert g.idas[0]["scope"] == "https://www.googleapis.com/auth/drive.file" and g.idas[0]["redirect_uri"] == web + "copia.html" and "#" not in p.url and "T1" not in p.evaluate("JSON.stringify([{...localStorage},{...sessionStorage}])")
    c, q = segundo(nav, g); q.goto(web + "copia.html?drive=trae"); q.click("#dVa"); q.wait_for_selector("text=Esto trae la copia"); assert q.inner_text("#va") == "Importar 2"; va(q); assert len(datos(q)["libros"]) == 2
    q.goto(web + "copia.html?drive=guarda"); q.wait_for_selector("text=Guardado en Drive"); assert len(g.copias()) == 2 and g.idas[-1]["login_hint"] == "ana@example.com"          # cada uno la suya, y ya sin preguntar
    guarda(p, web); p.wait_for_selector("text=Guardado en Drive"); assert len(g.copias()) == 2 and len(g.f) == 3
    q.goto(web + "copia.html?drive=trae"); q.wait_for_selector("text=Copias en tu Drive"); assert q.locator(".filas input:checked").count() == 1 and q.is_visible("text=este dispositivo"); q.click("#va"); q.wait_for_selector("text=Ya lo tienes todo igual"); assert q.is_disabled("#va")
    q.goto(web + "copia.html?drive=trae"); q.wait_for_selector("text=ya la trajiste"); assert q.locator(".filas input:checked").count() == 0; c.close()


def test_no_pisa_una_copia_buena_con_una_casi_vacia(ctx, web, g):
    g.pon(ctx); p = abre(ctx, web, [dict(id=f"b-{i}", titulo=f"Libro {i}", autor="X", sinopsis="s", added=i + 1) for i in range(12)]); guarda(p, web); p.click("#dVa"); p.wait_for_selector("text=Guardado en Drive"); antes = g.copias()[0]["datos"]
    p.evaluate("async()=>{const d=await Datos.abrePapel();await Datos.tx(d,['libros'],L=>{for(let i=1;i<12;i++)L.delete('b-'+i)})}"); guarda(p, web); p.wait_for_selector("text=Aquí hay mucho menos"); assert g.copias()[0]["datos"] == antes; p.click("#dPisa"); p.wait_for_selector("text=Guardado en Drive"); assert g.copias()[0]["datos"] != antes


def test_lo_que_puede_ir_mal(ctx, web, g):
    g.pon(ctx); p = abre(ctx, web, LIBROS); g.modo = "niega"; guarda(p, web); p.click("#dVa"); p.wait_for_selector("text=No has dado permiso")
    g.modo = "falso"; p.goto(web + "copia.html?drive=guarda"); p.click("#dVa"); p.wait_for_selector("text=ha caducado"); assert not g.f
    g.modo = ""; p.goto(web + "copia.html#access_token=MALO&state=x&scope=https://www.googleapis.com/auth/drive.file"); p.reload(); p.wait_for_selector("#xTodo"); assert not g.f          # un enlace preparado por otro
    p.goto(web + "copia.html?drive=trae"); p.click("#dVa"); p.wait_for_selector("text=Aún no hay copias en tu Drive")
    g.modo = "lleno"; p.goto(web + "copia.html?drive=guarda"); p.wait_for_selector("text=No queda espacio"); assert p.evaluate("!Datos.prefs().copia")
    g.f.clear(); g.modo = "caduca"; n = len(g.idas); p.goto(web + "copia.html?drive=guarda"); p.wait_for_selector("text=Guardado en Drive"); assert len(g.idas) == n + 2; p.click("#dSal"); p.wait_for_selector("text=ya no recuerda"); assert p.evaluate("!JSON.parse(localStorage.biblioteca_drive).correo")
