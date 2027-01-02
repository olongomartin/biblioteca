"""Importar y exportar, documentos digitales y altas rápidas."""
import io, json, os, zipfile
import pytest
from PIL import Image, ImageDraw
from test_app import PNG, VIEJOS, abre, ean, listo


def pdf(ruta, texto="Hola", n=2):
    l = []
    for i in range(n):
        im = Image.new("RGB", (400, 560), "white"); ImageDraw.Draw(im).text((60, 60), f"{texto} {i + 1}", fill="black"); l.append(im)
    l[0].save(ruta, save_all=True, append_images=l[1:]); return str(ruta)


@pytest.fixture
def fich(tmp_path):
    (tmp_path / "apuntes.txt").write_text("Un texto de prueba.\n\nCon dos párrafos.", "utf-8")
    return [pdf(tmp_path / "Manual de la caldera.pdf"), str(tmp_path / "apuntes.txt")]


def sube(p, web, fich):
    p.goto(web + "digital/"); p.wait_for_selector("#shelf > *")
    p.set_input_files("#pick", fich); p.wait_for_function(f"document.querySelectorAll('.file').length>={len(fich)}")


def exporta(p, web, ruta, elegir=None):
    p.goto(web + "copia.html"); p.wait_for_selector("#xTodo")
    if elegir is None: p.click("#xTodo")
    else:
        p.click("#xElige")
        for t in elegir: p.locator(".filas label", has_text=t).click()
        p.click("#va")
    p.wait_for_selector("text=Comprobada")
    with p.expect_download() as d: p.click("#guarda")
    d.value.save_as(ruta); return str(ruta)


def otro(nav, web):
    c = nav.new_context(viewport=dict(width=390, height=844), reduced_motion="reduce"); p = c.new_page(); p.goto(web + "copia.html"); p.wait_for_selector("#xTodo"); return c, p


def importa(p, f, web=None):
    if web: p.goto(web + "copia.html")
    p.wait_for_selector("#abre", state="attached"); p.set_input_files("#abre", f); p.wait_for_selector("#va")


def va(p):
    for s in p.locator("select[data-que]").all():          # lo que quede en duda, fuera
        if not s.input_value(): s.select_option("no")
    p.click("#va"); p.wait_for_selector(".listo")


datos = lambda p: p.evaluate("Copia.datos()")


def test_todo_pasa_a_otro_dispositivo(ctx, nav, web, fich, tmp_path):
    p = abre(ctx, web, VIEJOS); sube(p, web, fich)
    f = exporta(p, web, tmp_path / "c.zip")
    z = zipfile.ZipFile(f); assert z.testzip() is None
    assert {"Libros/Manual de la caldera.pdf", "Libros/apuntes.txt", "biblioteca.json", "visor-copia.json"} <= set(z.namelist()) and any(n.startswith("Portadas/Nemo") for n in z.namelist())
    assert z.read("Libros/Manual de la caldera.pdf") == open(fich[0], "rb").read()
    c, q = otro(nav, web); importa(q, f); assert q.inner_text("#va") == "Importar 4"; va(q)
    a, b = datos(p), datos(q)
    limpio = lambda l: sorted((json.dumps({k: v for k, v in x.items() if k not in ("id", "opened", "peek")}, sort_keys=True) for x in l))
    assert limpio(a["libros"]) == limpio(b["libros"]) and limpio(a["docs"]) == limpio(b["docs"])
    q.goto(web); q.wait_for_function("document.querySelector('.tapa img')?.naturalWidth>0")
    q.goto(web + "digital/"); q.click(".file .go"); q.wait_for_selector(".pbox canvas, .rtext")
    importa(q, f, web); assert q.is_disabled("#va") and q.is_visible("text=Ya lo tienes todo igual"); c.close()


def test_exportar_solo_lo_elegido(ctx, nav, web, fich, tmp_path):
    p = abre(ctx, web, VIEJOS); sube(p, web, fich)
    f = exporta(p, web, tmp_path / "u.zip", ["Nemo", "Manual"])
    c, q = otro(nav, web); importa(q, f); va(q); d = datos(q)
    assert [x["titulo"] for x in d["libros"]] == ["Nemo"] and [x["name"] for x in d["docs"]] == ["Manual de la caldera.pdf"]; c.close()
    p.goto(web); p.click("[data-abre=b-1]"); p.click("#hoja a:has-text('Exportar')"); p.wait_for_selector("#va"); assert p.inner_text("#va") == "Exportar 1"


def test_gana_lo_mas_reciente_y_no_borra(ctx, nav, web, fich, tmp_path):
    p = abre(ctx, web, VIEJOS); sube(p, web, fich); f1 = exporta(p, web, tmp_path / "1.zip")
    c, q = otro(nav, web); importa(q, f1); va(q)
    q.goto(web); q.click("[data-cicla=seed-nemo]"); q.wait_for_selector("[data-cicla=seed-nemo].leido")          # cambia en el segundo
    q.goto(web + "digital/"); q.evaluate("""()=>new Promise(ok=>{const r=indexedDB.open('visor',1);r.onsuccess=()=>{const t=r.result.transaction('meta','readwrite'),s=t.objectStore('meta');s.getAll().onsuccess=e=>{const m=e.target.result.find(x=>x.ext==='pdf');s.put({...m,done:100,mod:Date.now(),marks:[{sheet:1,at:77}]})};t.oncomplete=ok}})""")
    f2 = exporta(q, web, tmp_path / "2.zip")
    p.goto(web); p.click("[data-abre=b-1]"); p.click("#edita"); p.fill("#f_notas", "mía"); p.click("#bGuarda"); p.wait_for_selector("#velo", state="hidden")      # y otro en el primero
    importa(p, f2, web); assert p.is_visible("text=Más recientes en la copia") and p.is_visible("text=Más recientes en este dispositivo"); assert p.inner_text("#va") == "Importar 2"; va(p)
    d = datos(p); L = {x["id"]: x for x in d["libros"]}; D = {x["ext"]: x for x in d["docs"]}
    assert L["seed-nemo"]["estado"] == "leido" and L["b-1"]["notas"] == "mía" and len(L) == 2
    assert D["pdf"]["done"] == 100 and D["pdf"]["marks"][0]["at"] == 77 and len(d["docs"]) == 2; c.close()


def test_lo_borrado_no_vuelve_solo(ctx, web, tmp_path):
    p = abre(ctx, web, VIEJOS); f = exporta(p, web, tmp_path / "c.zip")
    p.goto(web); p.click("[data-abre=b-1]"); p.click("#edita"); p.click("#bBorra"); p.wait_for_function("books.length==1")
    importa(p, f, web); assert p.is_visible("text=Los eliminaste aquí") and p.is_disabled("#va")
    p.locator(".filas label", has_text="Cien años").click(); va(p); assert len(datos(p)["libros"]) == 2


def test_json_de_la_primera_version(ctx, nav, web, tmp_path):
    """La lista que exportaba la versión 1, con la portada incrustada y sin los campos nuevos"""
    v1 = [dict(id="b-x1", titulo="Platero y yo", autor="Juan Ramón Jiménez", editorial="", coleccion="", anio=1914, paginas=None, idioma="", generos=["Poesía"], temas=[], sinopsis="", estado="leyendo", valoracion=4, ubicacion="", isbn="", color="", portada=PNG, added=1700000000000),
          dict(id="b-x2", titulo="Solo título", portada=""), dict(titulo="Sin id", autor=None, generos=None, portada=None)]
    f = tmp_path / "biblioteca-2026-05-01.json"; f.write_text(json.dumps(v1), "utf-8")
    c, q = otro(nav, web); importa(q, str(f)); assert q.inner_text("#va") == "Importar 3"; va(q); L = {x["titulo"]: x for x in datos(q)["libros"]}
    assert L["Platero y yo"]["foto"] and L["Platero y yo"]["valoracion"] == 4 and L["Platero y yo"]["estado"] == "leyendo" and L["Platero y yo"]["added"] == 1700000000000
    s = L["Solo título"]; assert [s[k] for k in ("autor", "idioma", "notas", "prestado", "isbn", "sinopsis")] == [""] * 6 and s["anio"] is None and s["digital"] is None
    q.goto(web); q.wait_for_selector(".ficha"); assert q.locator(".ficha").count() == 3
    q.click("[data-abre=b-x2]"); q.click("#edita"); q.click("#bGuarda"); q.wait_for_selector("#velo", state="hidden"); c.close()


@pytest.mark.skipif(not os.environ.get("V1"), reason="V1=ruta de una exportación real")
def test_json_real(nav, web):
    c, q = otro(nav, web); j = json.load(open(os.environ["V1"])); importa(q, os.environ["V1"]); va(q); L = datos(q)["libros"]
    assert len(L) == len(j)
    for v in j:
        n = next(x for x in L if x["id"] == v["id"])
        for k in v:
            if k == "portada": assert n["foto"] == v["portada"].startswith("data:")
            else: assert (n[k] or None) == (v[k] or None), k
    c.close()


def test_copia_del_visor_antiguo(ctx, nav, web, fich, tmp_path):
    p = abre(ctx, web); sube(p, web, fich); f = exporta(p, web, tmp_path / "c.zip"); g = tmp_path / "visor.zip"
    with zipfile.ZipFile(f) as a, zipfile.ZipFile(g, "w", zipfile.ZIP_DEFLATED) as b:
        for n in a.namelist():
            if n != "biblioteca.json":
                d = a.read(n)
                if n == "visor-copia.json": j = json.loads(d); [x.pop("mod", None) for x in j["documents"]]; d = json.dumps(j).encode()
                b.writestr("carpeta/" + n, d)
    c, q = otro(nav, web); importa(q, str(g)); va(q); assert len(datos(q)["docs"]) == 2
    q.goto(web + "digital/"); q.wait_for_selector(".file"); q.set_input_files("#pick", str(g)); q.wait_for_selector("#va"); assert "copia.html" in q.url; c.close()


def test_archivos_malos(ctx, web, tmp_path):
    p = abre(ctx, web, VIEJOS); f = exporta(p, web, tmp_path / "c.zip"); b = bytearray(open(f, "rb").read())
    (tmp_path / "corto.zip").write_bytes(b[: len(b) // 2]); i = b.index(b'"Nemo"'); b[i + 1] = ord("X"); (tmp_path / "roto.zip").write_bytes(b)
    for n in ("corto.zip", "roto.zip"):
        p.goto(web + "copia.html"); p.wait_for_selector("#abre", state="attached"); p.set_input_files("#abre", str(tmp_path / n)); p.wait_for_selector("#mal:visible"); assert "dañad" in p.inner_text("#mal")
    assert len(datos(p)["libros"]) == 2


def test_si_se_llena_lo_dice_y_sigue_lo_anterior(ctx, nav, web, fich, tmp_path):
    p = abre(ctx, web, VIEJOS); sube(p, web, fich); f = exporta(p, web, tmp_path / "c.zip")
    c, q = otro(nav, web); importa(q, f)
    q.evaluate("()=>{const o=IDBObjectStore.prototype.put;let n=0;IDBObjectStore.prototype.put=function(...a){if(this.name==='data')throw new DOMException('x','QuotaExceededError');return o.apply(this,a)}}")
    va(q); assert q.is_visible("text=Se ha llenado el espacio") and len(datos(q)["libros"]) == 2 and not datos(q)["docs"]; c.close()


def test_subir_desde_papel_y_unir(ctx, web, fich):
    p = abre(ctx, web, VIEJOS); p.click("[data-abre=seed-nemo]"); p.set_input_files("#fDig", fich[0]); p.wait_for_url("**/digital/**"); p.wait_for_selector(".pbox canvas")
    p.goto(web); p.click("[data-abre=seed-nemo]"); assert p.is_visible("text=Leer el PDF")
    p.click(".cerrar"); p.fill("#q", "caldera"); p.wait_for_selector(".endig a"); p.click(".endig a"); p.wait_for_selector(".pbox canvas")
    p.goto(web + "digital/"); sube(p, web, fich[1:])
    p.goto(web); p.click("#addBtn"); p.set_input_files("#fSube", fich); p.wait_for_url("**/digital/**")


def test_buscar_en_digital_encuentra_papel(ctx, web, tmp_path):
    p = abre(ctx, web, VIEJOS); l = []
    for i in range(4): (tmp_path / f"nota{i}.txt").write_text(f"hola {i}"); l.append(str(tmp_path / f"nota{i}.txt"))
    sube(p, web, l); p.fill("#find", "marquez"); p.click(".paper a"); p.wait_for_selector("#edita"); assert "Cien años" in p.inner_text("#hoja h2")


def test_exportar_original(ctx, web, fich):
    p = abre(ctx, web); sube(p, web, fich[:1]); p.goto(web + "digital/"); p.click("[data-a=menu]"); p.click("#menu [data-a=export]"); p.click("[data-x=make]"); p.wait_for_selector("text=Fichero listo")
    with p.expect_download() as d: p.click("[data-x=save]")
    assert d.value.suggested_filename == "Manual de la caldera.pdf" and open(d.value.path(), "rb").read() == open(fich[0], "rb").read()


def test_lote_con_ia(ctx, web, tmp_path):
    p = abre(ctx, web, VIEJOS); fs = []
    for i in range(8): r = tmp_path / f"{i}.jpg"; Image.new("RGB", (900, 1300), (30 * i, 60, 90)).save(r); fs.append(str(r))
    p.click("#addBtn"); p.click("[data-hacer=fotos]"); p.fill("#lSitio", "Salón"); p.set_input_files("#fLote", fs); p.wait_for_selector("text=las 2 imágenes")
    assert "de la 1 a la 8" in p.evaluate("Lote.instrucciones()") and p.evaluate("Lote.laminas().then(l=>l.length)") == 2
    p.reload(); p.wait_for_selector(".ficha"); p.click("#addBtn"); p.click("[data-hacer=lote]")          # se puede salir y volver
    r = [dict(foto=n, titulo=f"Libro {n}", autor="A") for n in (3, 1, 2, 5, 6, 7)] + [dict(foto=8, titulo="Nemo", autor="Gonzalo Hidalgo Bayal")]
    p.fill("#lResp", "Aquí tienes:\n```json\n" + json.dumps(r) + "\n```"); p.click("#lLee"); p.wait_for_selector(".lote li")
    assert p.is_visible("text=la foto 4") and p.inner_text("#lMete") == "Añadir 6"
    p.click("#lMete"); p.wait_for_function("books.length==8")
    assert p.evaluate("""async()=>{const b=books.find(x=>x.titulo==='Libro 3');const i=await createImageBitmap(await fotoDe(b.id));const c=document.createElement('canvas').getContext('2d');c.drawImage(i,0,0);return [Math.abs(c.getImageData(5,5,1,1).data[0]-60)<6,b.ubicacion,Lote.lote().fotos.map(f=>f.n)]}""") == [True, "Salón", [4]]


def test_varios_codigos_seguidos(ctx, web, tmp_path):
    p = abre(ctx, web); p.click("#addBtn"); p.click("[data-hacer=serie]"); p.locator("#sCam").click() if p.locator("#sCam").count() else None; p.wait_for_selector("#sLista >> text=Nemo", timeout=15000)
    r = tmp_path / "c.jpg"; ean("9788420414072", 4).save(r); p.set_input_files("#fSerie", str(r)); p.wait_for_selector("text=Sin datos"); assert p.inner_text("#sGuarda") == "Guardar 2"
    p.fill("#sSitio", "Pasillo"); p.click("#sGuarda"); p.wait_for_function("books.length==2")
    assert {(b["titulo"], b["ubicacion"]) for b in p.evaluate("books")} == {("Nemo", "Pasillo"), ("Libro 9788420414072", "Pasillo")}


def test_todo_sin_conexion(ctx, web, fich, tmp_path):
    p = abre(ctx, web, VIEJOS); sube(p, web, fich); listo(p); ctx.unroute_all(); ctx.set_offline(True)
    p.goto(web + "digital/"); p.click(".file:has-text('Manual') .go"); p.wait_for_selector(".pbox canvas")
    f = exporta(p, web, tmp_path / "c.zip"); importa(p, f, web); p.goto(web); p.wait_for_selector(".ficha"); ctx.set_offline(False)


def test_paginas_no_se_desbordan(ctx, web, fich):
    p = abre(ctx, web, VIEJOS); sube(p, web, fich); p.evaluate("Datos.pref({letra:'grande'})")
    for w in (320, 390, 1280):
        p.set_viewport_size(dict(width=w, height=800))
        for u in ("", "digital/", "digital/#gratis", "copia.html", "guia.html"):
            p.goto("about:blank"); p.goto(web + u); p.wait_for_timeout(250); assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), (w, u)


def test_ordenador_con_fotos_del_movil(nav, web, tmp_path):
    c = nav.new_context(viewport=dict(width=1200, height=800), reduced_motion="reduce"); c.route("https://**", lambda r: r.abort()); p = c.new_page(); p.goto(web); p.wait_for_selector(".vacio")
    l = []
    for i, k in enumerate(["9788420414072", "9780306406157"]): im = ean(k, 4); l.append(str(tmp_path / f"IMG-{i}.jpg")); im.save(l[-1], quality=60)
    h = tmp_path / "IMG_9.heic"; h.write_bytes(b"no"); p.click("#addBtn"); p.click("[data-hacer=serie]"); assert not p.is_visible("#visor")
    p.set_input_files("#fSerie", l + [str(h)]); p.wait_for_selector("text=IMG_9.heic"); assert "WhatsApp" in p.inner_text("#nCam") and p.inner_text("#sGuarda") == "Guardar 2"; c.close()


def json_ia(ruta, *libros):
    ruta.write_text(json.dumps(dict(formato="biblioteca-lote", version=1, libros=list(libros)), ensure_ascii=False), "utf-8"); return str(ruta)


def test_plantilla_para_la_ia(ctx, web, tmp_path):
    p = abre(ctx, web, VIEJOS); p.click("#addBtn"); p.click("[data-hacer=plantilla]"); p.wait_for_selector("#pBaja")
    with p.expect_download() as d: p.click("#pBaja")
    j = json.loads(open(d.value.path(), encoding="utf-8").read()); assert d.value.suggested_filename.startswith("plantilla-biblioteca-") and len(j["instrucciones"]) > 8
    assert dict(titulo="Nemo", autor="Gonzalo Hidalgo Bayal", isbn="9788490662090") in j["ya_tengo"]
    f = tmp_path / "x.json"; f.write_text(json.dumps(j), "utf-8"); p.set_input_files("#abre", str(f)); p.wait_for_selector("text=Eso es la plantilla")
    f.write_text('{"libros":[{"titulo":"Na', "utf-8"); p.set_input_files("#abre", str(f)); p.wait_for_selector("text=puede estar cortado"); assert len(datos(p)["libros"]) == 2


def test_la_ia_no_pisa_ni_repite(ctx, web, tmp_path):
    p = abre(ctx, web, [VIEJOS[0], {**VIEJOS[1], "valoracion": 5, "notas": "de la abuela"}]); p.evaluate("consulta")
    a = json_ia(tmp_path / "libros-1.json", dict(titulo="CIEN ANOS DE SOLEDAD", autor="García Márquez, Gabriel", editorial="Cátedra", sinopsis="Macondo", portada=PNG), dict(titulo="Nada", autor="Carmen Laforet", portada="data:image/jpeg;base64,aW52ZW50YWRv"),
                dict(titulo="Nemo: una novela", autor="G. Hidalgo"), dict(titulo="Patria", autor="Fernando Aramburu", isbn=""))
    b = json_ia(tmp_path / "libros-total.json", dict(titulo="Nada", autor="Carmen Laforet", editorial="Destino"), dict(titulo="Patria", autor="Aramburu, Fernando", portada=PNG))
    importa(p, [a, b], web); assert p.is_visible("text=2 repetidos") and p.is_visible("text=Tienes «Nemo»"); assert p.inner_text("#va") == "Importar 2" and not p.locator("#mTot").count()
    p.locator("li", has_text="CIEN ANOS").locator("select").select_option("mismo"); assert p.inner_text("#va") == "Importar 3"; va(p)
    L = {x["titulo"]: x for x in datos(p)["libros"]}; assert len(L) == 4
    c = L["Cien años de soledad"]; assert (c["editorial"], c["valoracion"], c["estado"], c["foto"], c["id"]) == ("Cátedra", 5, "leido", True, "b-1") and c["autor"] == "Gabriel García Márquez"
    assert L["Nada"]["editorial"] == "Destino" and not L["Nada"]["foto"] and L["Patria"]["foto"]
    importa(p, [a, b], web); [s.select_option("no") for s in p.locator("select[data-que]").all()]; assert p.is_disabled("#va")          # otra vez los mismos: nada que hacer
    p.goto(web); p.click("h3 button:has-text('Patria')"); p.click("#edita"); p.click("#bBorra"); p.wait_for_function("books.length==3")
    importa(p, b, web); assert p.is_visible("text=Los eliminaste aquí") and p.is_disabled("#va")


def test_copias_que_se_solapan(ctx, nav, web, fich, tmp_path):
    p = abre(ctx, web, VIEJOS); sube(p, web, fich); f1 = exporta(p, web, tmp_path / "1.zip")
    p.goto(web); p.click("[data-cicla=seed-nemo]"); p.wait_for_selector("[data-cicla=seed-nemo].leido"); f2 = exporta(p, web, tmp_path / "2.zip")
    for orden in ([f1, f2], [f2, f1]):
        c, q = otro(nav, web); importa(q, orden); assert q.inner_text("#va") == "Importar 4"; va(q); d = datos(q)
        assert len(d["libros"]) == 2 and len(d["docs"]) == 2 and next(x for x in d["libros"] if x["id"] == "seed-nemo")["estado"] == "leido"; c.close()


def test_dos_ejemplares_se_respetan(nav, web, tmp_path):
    f = tmp_path / "v1.json"; f.write_text(json.dumps([dict(id="b-a1", titulo="Nada", autor="C", added=5), dict(id="b-a2", titulo="Nada", autor="C", added=6)]))
    c, q = otro(nav, web); importa(q, str(f)); assert q.inner_text("#va") == "Importar 2"; va(q); importa(q, str(f), web); assert q.is_disabled("#va") and len(datos(q)["libros"]) == 2; c.close()


def test_total_deja_igual_que_la_copia(ctx, nav, web, fich, tmp_path):
    p = abre(ctx, web, VIEJOS); sube(p, web, fich[:1]); f = exporta(p, web, tmp_path / "c.zip")
    c, q = otro(nav, web); q.on("dialog", lambda d: d.accept()); importa(q, json_ia(tmp_path / "x.json", dict(titulo="Sobra", autor="Z"), dict(titulo="Nemo", autor="Gonzalo Hidalgo Bayal", notas="local"))); va(q); sube(q, web, fich[1:])
    importa(q, f, web); q.click("#mTot"); assert q.is_visible("text=Se eliminan, porque no están")
    q.click("#antes"); q.wait_for_selector("#antes:has-text('Guardar'):not([disabled])")
    with q.expect_download() as d: q.click("#antes")
    d.value.save_as(tmp_path / "antes.zip"); va(q); d = datos(q)
    assert sorted(x["titulo"] for x in d["libros"]) == ["Cien años de soledad", "Nemo"] and [x["ext"] for x in d["docs"]] == ["pdf"] and not any(x["notas"] for x in d["libros"])
    importa(q, str(tmp_path / "antes.zip"), web); q.click("#mTot"); va(q); assert sorted(x["titulo"] for x in datos(q)["libros"]) == ["Nemo", "Sobra"]
    u = exporta(q, web, tmp_path / "u.zip", ["Sobra"]); importa(q, u, web); assert not q.locator("#mTot").count(); c.close()          # una copia parcial no puede borrar


def test_total_no_borra_si_algo_falla(ctx, nav, web, tmp_path):
    p = abre(ctx, web, VIEJOS); f = exporta(p, web, tmp_path / "c.zip")
    c, q = otro(nav, web); q.on("dialog", lambda d: d.accept()); importa(q, json_ia(tmp_path / "x.json", dict(titulo="Mío", autor="Z"))); va(q); importa(q, f, web); q.click("#mTot")
    q.evaluate("()=>{const o=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...a){if(a[0].titulo==='Nemo')throw new DOMException('x','QuotaExceededError');return o.apply(this,a)}}"); va(q)
    assert "Mío" in [x["titulo"] for x in datos(q)["libros"]]; c.close()


def test_solo_los_cambios(ctx, nav, web, fich, tmp_path):
    p = abre(ctx, web, VIEJOS); sube(p, web, fich[:1]); f = exporta(p, web, tmp_path / "c.zip"); c, q = otro(nav, web); importa(q, f); va(q)
    p.goto(web); p.click("[data-cicla=b-1]"); p.wait_for_selector("[data-cicla=b-1].porleer"); sube(p, web, fich[1:])
    p.goto(web + "copia.html"); p.click("#xCambios"); p.wait_for_selector("text=Comprobada")
    with p.expect_download() as d: p.click("#guarda")
    d.value.save_as(tmp_path / "i.zip"); assert "cambios" in d.value.suggested_filename
    importa(q, str(tmp_path / "i.zip"), web); assert q.inner_text("#va") == "Importar 2"; va(q); d = datos(q)
    assert len(d["docs"]) == 2 and next(x for x in d["libros"] if x["id"] == "b-1")["estado"] == "porleer"; c.close()


def test_copiar_todo_y_pegar_la_respuesta(ctx, web):
    ctx.grant_permissions(["clipboard-read", "clipboard-write", "camera"]); p = abre(ctx, web, VIEJOS)
    p.goto(web + "copia.html?plantilla"); p.click("[data-modo=texto]"); p.click("#pCopia"); p.wait_for_selector("text=Copiado. Pégalo")
    s = p.evaluate("navigator.clipboard.readText()"); j = json.loads(s[s.index("{"):]); assert "instrucciones" in j and "formato" in j and any(x["titulo"] == "Nemo" for x in j["ya_tengo"]) and "bloque de código" in " ".join(j["instrucciones"])
    p.click("#pPega"); p.fill("#tx", s); p.click("#tVa"); assert p.is_visible("text=Eso es la plantilla")
    r = "Aquí va la tanda 1:\n```json\n" + json.dumps(dict(formato="biblioteca-lote", libros=[dict(titulo="Nada", autor="Carmen Laforet", sinopsis='Con {llaves} y "comillas"')])) + "\n```\nY la 2:\n```json\n[" + json.dumps(dict(titulo="Patria", autor="Fernando Aramburu")) + ', {"titulo": "Cort'
    p.evaluate("t=>navigator.clipboard.writeText(t)", r); p.fill("#tx", ""); p.click("#tPega"); p.wait_for_selector("text=2 libros encontrados"); assert "cortada" in p.inner_text("#tNota")
    p.click("#tVa"); p.wait_for_selector("#va"); assert p.inner_text("#va") == "Importar 2" and p.is_visible("text=estaba cortada"); va(p)
    assert {"Nada", "Patria"} < {x["titulo"] for x in datos(p)["libros"]}


def test_pegar_con_comillas_tipograficas(ctx, web):
    p = abre(ctx, web); assert p.evaluate("t=>leeJSON(t)[0].titulo", "[{“titulo”:“Nada”,“autor”:“C”}]") == "Nada"


def test_buscadores(ctx, web):
    p = abre(ctx, web); H = {"Access-Control-Allow-Origin": "*"}
    p.evaluate("consulta('9788408315179')"); assert p.evaluate("consulta('9788408315179')") is None          # nadie lo tiene: no es un fallo
    ctx.route("https://es.wikipedia.org/**", lambda r: r.fulfill(json=[dict(itemType="book", title="T", author=[["Ana", "Ruiz"]], date="2020", numPages="100")], headers=H))
    d = p.evaluate("consulta('9788408315179')"); assert (d["titulo"], d["autor"], d["anio"], d["paginas"]) == ("T", "Ana Ruiz", "2020", 100)
    for u in ("openlibrary.org", "inventaire.io", "es.wikipedia.org"): ctx.route(f"https://{u}/**", lambda r: r.abort())
    assert p.evaluate("consulta('9788408315179')") == {"error": 1}


def test_clave_de_google_y_completar(ctx, web, tmp_path):
    H = {"Access-Control-Allow-Origin": "*"}; pedidas = []
    def g(r):
        pedidas.append(r.request.url)
        if "key=buena" not in r.request.url: return r.fulfill(status=400, json=dict(error=dict(message="API key not valid", details=[dict(reason="API_KEY_INVALID")])), headers=H)
        i = "9788408315179" if "9788408315179" in r.request.url else "0"
        r.fulfill(json=dict(items=[dict(volumeInfo=dict(title="Lo que oculta la tierra", authors=["Leticia Sierra"], description="<p>Una <b>novela</b>.</p>", industryIdentifiers=[dict(identifier=i)]))]), headers=H)
    ctx.route("https://www.googleapis.com/**", g)
    p = abre(ctx, web, VIEJOS + [dict(id="b-9", titulo="Libro 9788408315179", isbn="9788408315179", notas="mía", added=3)])
    p.evaluate("consulta('9788408315179')"); assert not pedidas          # sin clave no se molesta a Google
    p.click("#menuBtn"); p.click("[data-hacer=fuentes]"); p.fill("#kG", "mala"); p.click("#kVa"); p.wait_for_selector("text=no reconoce esa clave"); assert not p.evaluate("P.google||''")
    p.fill("#kG", "buena"); p.click("#kVa"); p.wait_for_selector("text=Funciona."); p.click("#kC"); p.wait_for_selector("#kCN:has-text('completado')")
    b = next(x for x in p.evaluate("books") if x["id"] == "b-9"); assert (b["titulo"], b["autor"], b["sinopsis"], b["notas"]) == ("Lo que oculta la tierra", "Leticia Sierra", "Una novela.", "mía")
    f = exporta(p, web, tmp_path / "c.zip"); assert all(b"buena" not in zipfile.ZipFile(f).read(n) for n in zipfile.ZipFile(f).namelist())


def fotos(tmp_path):
    l = []
    for i, k in enumerate(["9788420414072", "9788490662090"]): r = tmp_path / f"c{i}.jpg"; ean(k, 4).save(r); l.append(str(r))
    for i in range(3): r = tmp_path / f"p{i}.jpg"; Image.new("RGB", (600, 900), (70 * i, 90, 120)).save(r); l.append(str(r))
    return [l[2], l[0], l[3], l[1], l[4]]


def test_fotos_mezcladas_se_separan_solas(ctx, web, tmp_path):
    p = abre(ctx, web); p.click("#addBtn"); p.click("[data-hacer=fotos]"); p.fill("#lSitio", "Salón"); p.set_input_files("#fLote", fotos(tmp_path))
    p.wait_for_selector("text=3 fotos sin código"); assert p.inner_text("#sGuarda") == "Guardar 2 y seguir"; p.wait_for_selector("#sLista >> text=Nemo")
    p.click("#sGuarda"); p.wait_for_selector("h2:has-text('3 portadas')"); assert len(libros(p)) == 2 and all(b["ubicacion"] == "Salón" for b in libros(p)) and p.evaluate("Lote.lote().sitio") == "Salón"
    p.reload(); p.wait_for_selector(".ficha"); p.click("#addBtn"); p.wait_for_selector("text=Seguir con 3 fotos pendientes")          # el lote espera
    p.click("[data-hacer=fotos]"); p.set_input_files("#fLote", fotos(tmp_path)[:1]); p.wait_for_selector("h2:has-text('4 portadas')"); assert p.evaluate("Lote.lote().fotos.map(f=>f.n)") == [1, 2, 3, 4]


def libros(p): return p.evaluate("books")


def suelta(p, fs):
    import base64
    l = [dict(n=f.split("/")[-1], t="image/jpeg" if f.endswith("jpg") else "application/json", b=base64.b64encode(open(f, "rb").read()).decode()) for f in fs]
    p.evaluate("l=>{const d=new DataTransfer();l.forEach(f=>d.items.add(new File([Uint8Array.from(atob(f.b),c=>c.charCodeAt(0))],f.n,{type:f.t})));window.dispatchEvent(new DragEvent('drop',{dataTransfer:d,bubbles:true,cancelable:true}))}", l)


def test_arrastrar_y_pegar_en_cualquier_sitio(ctx, web, tmp_path):
    p = abre(ctx, web); suelta(p, fotos(tmp_path)); p.wait_for_selector("text=3 fotos sin código"); p.goto(web); p.wait_for_selector(".vacio")
    suelta(p, [json_ia(tmp_path / "x.json", dict(titulo="Nada", autor="C"))]); p.wait_for_selector("#va"); va(p)
    p.goto(web); p.wait_for_selector(".ficha"); p.evaluate("t=>{const d=new DataTransfer();d.setData('text',t);document.body.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true}))}", '[{"titulo":"Patria","autor":"F"}]'); p.wait_for_selector("#va"); assert p.inner_text("#va") == "Importar 1"


def test_deshacer_la_importacion(ctx, nav, web, fich, tmp_path):
    p = abre(ctx, web, VIEJOS); sube(p, web, fich); f = exporta(p, web, tmp_path / "c.zip")
    c, q = otro(nav, web); importa(q, json_ia(tmp_path / "m.json", dict(titulo="Cien años de soledad", autor="Gabriel García Márquez"))); va(q); antes = datos(q)
    importa(q, [f, json_ia(tmp_path / "y.json", dict(titulo="Cien años de soledad", autor="Gabriel García Márquez", portada=PNG, editorial="E"))], web); q.wait_for_selector("#va"); q.locator(".filas input:not([disabled])").evaluate_all("l=>l.forEach(x=>x.checked||x.click())"); va(q); assert len(datos(q)["docs"]) == 2
    q.click("#deshaz"); q.wait_for_selector("text=Importación deshecha"); assert datos(q) == antes and q.evaluate("async()=>{const d=await Datos.abrePapel();return (await Datos.pide(d.transaction('fotos').objectStore('fotos').getAllKeys())).length}") == 0; c.close()


def test_completar_huecos_con_la_ia(ctx, web, tmp_path):
    p = abre(ctx, web, [dict(id="b-h1", titulo="Libro 9788408315179", isbn="9788408315179", ubicacion="Salón", added=1), dict(id="b-h2", titulo="Nada", estado="leido", added=2), dict(id="b-h3", titulo="Patria", added=3)])
    p.goto(web + "copia.html?completar"); p.wait_for_selector("text=Copiar 3 libros"); j = p.evaluate("Copia.creaCompletar(Copia.datos().libros)"); assert {x["ref"] for x in j["por_completar"]} == {"b-h1", "b-h2", "b-h3"}
    p.click("#pPega"); p.fill("#tx", json.dumps(j)); p.click("#tVa"); assert p.is_visible("text=Eso es la plantilla")
    p.fill("#tx", json.dumps(dict(libros=[dict(ref="b-h1", isbn="9788408315179", titulo="Lo que oculta la tierra", autor="Leticia Sierra", generos=["Intriga"]), dict(ref="b-h2", titulo="Nada", autor="Carmen Laforet"), dict(ref="b-h3", titulo="Otro libro", autor="Z")])))
    p.click("#tVa"); p.wait_for_selector("#va"); assert p.inner_text("#va") == "Importar 3"; va(p); L = {x["id"]: x for x in datos(p)["libros"]}
    assert (L["b-h1"]["titulo"], L["b-h1"]["autor"], L["b-h1"]["ubicacion"]) == ("Lo que oculta la tierra", "Leticia Sierra", "Salón") and (L["b-h2"]["autor"], L["b-h2"]["estado"]) == ("Carmen Laforet", "leido") and L["b-h3"]["autor"] == "" and len(L) == 4


def test_guia(ctx, web):
    p = abre(ctx, web); p.click("#menuBtn"); p.click("[data-hacer=guia]"); p.wait_for_selector("h1:has-text('Guía')")
    assert p.evaluate("[...document.querySelectorAll('.gui a[href^=\"#\"]')].filter(a=>!document.querySelector(a.getAttribute('href'))).length") == 0


def lentos(ctx, seg):
    """Open Library contesta al momento sin autor; Inventaire tarda"""
    import time
    H = {"Access-Control-Allow-Origin": "*"}
    ctx.route("https://openlibrary.org/**", lambda r: r.fulfill(json={"ISBN:9788490662090": dict(title="Nemo")}, headers=H))
    E = {"inv:1": dict(claims={"wdt:P1476": ["Nemo"], "wdt:P629": ["inv:2"]}, image={}), "inv:2": dict(claims={"wdt:P50": ["inv:3"]}), "inv:3": dict(labels={"es": "Gonzalo Hidalgo Bayal"}, claims={})}
    ctx.route("https://inventaire.io/**", lambda r: (time.sleep(seg), r.fulfill(json=dict(entities=E, redirects={"isbn:9788490662090": "inv:1"}), headers=H)))


def test_barra_y_datos_segun_llegan(ctx, web):
    p = abre(ctx, web)
    p.evaluate("""()=>{consulta=(i,a)=>new Promise(ok=>{setTimeout(()=>a({titulo:'Nemo'},'datos'),300);setTimeout(()=>ok({titulo:'Nemo',autor:'G. H. Bayal'}),1500)})}""")
    p.click("#addBtn"); p.click("#hoja [data-hacer=nuevo]"); assert not p.is_visible("#bIsbn"); p.fill("#f_isbn", "9788490662090"); p.click("#bDatos"); assert p.is_visible("#bIsbn")
    p.wait_for_function("document.querySelector('#f_titulo').value==='Nemo'"); assert p.is_visible("#bIsbn") and p.input_value("#f_autor") == ""          # el título sale sin esperar al autor
    p.fill("#f_titulo", "Nemo, mi edición"); p.wait_for_selector("text=Datos encontrados"); assert p.input_value("#f_autor") == "G. H. Bayal" and p.input_value("#f_titulo") == "Nemo, mi edición" and not p.is_visible("#bIsbn")


def test_guardar_sin_esperar_y_se_completa_solo(ctx, web, tmp_path):
    p = abre(ctx, web); p.evaluate("""()=>{consulta=(i,a)=>new Promise(ok=>setTimeout(()=>ok({titulo:'Nemo',autor:'G. H. Bayal'}),1500))}""")
    f = tmp_path / "c.jpg"; ean("9788490662090", 4).save(f); p.evaluate("Lote.serie({files:[]})"); p.set_input_files("#fSerie", str(f)); p.wait_for_selector("#sLista .prog"); p.fill("#sSitio", "Salón"); p.click("#sGuarda")
    p.wait_for_function("books.length==1"); assert p.evaluate("books[0].titulo") == "Libro 9788490662090"
    p.wait_for_function("books[0].titulo==='Nemo'"); b = p.evaluate("books[0]"); assert (b["autor"], b["ubicacion"]) == ("G. H. Bayal", "Salón"); p.wait_for_selector("h3:has-text('Nemo')")


def test_el_lento_no_frena_al_rapido(ctx, web):
    p = abre(ctx, web); lentos(ctx, 1.2)
    l = p.evaluate("async()=>{const l=[],t=Date.now();const d=await consulta('9788490662090',d=>l.push([d.titulo,d.autor]));return [l,d.autor]}"); assert l[0][0] == ["Nemo", ""] and l[1] == "Gonzalo Hidalgo Bayal"


def test_sinopsis_y_detalles(ctx, web):
    H = {"Access-Control-Allow-Origin": "*"}; I = "9788437604947"
    def ol(r):
        u = r.request.url
        if "jscmd=details" in u: return r.fulfill(json={f"ISBN:{I}": dict(details=dict(number_of_pages=550, series=["Letras hispánicas -- 215"], languages=[dict(key="/languages/spa")], genres=["Fiction."], subjects=["América Latina -- Historia -- Novela."], works=[dict(key="/works/OL274505W")]))}, headers=H)
        if "/works/" in u: return r.fulfill(json=dict(description="*Cien años* narra la historia de la familia Buendía a lo largo de siete generaciones en el pueblo de Macondo.\r\n\r\n----------\r\n\r\nThis is the story of the family and the town of Macondo, in the mythic land of his imagination.", subjects=["Epic poems"]), headers=H)
        r.fulfill(json={f"ISBN:{I}": dict(title="Cien años de soledad", authors=[dict(name="Gabriel García Márquez")], publish_date="2004")}, headers=H)
    ctx.route("https://openlibrary.org/**", ol)
    W = {"wd:1": dict(claims={"wdt:P629": ["wd:2"]}), "wd:2": dict(claims={"wdt:P577": ["1967"], "wdt:P7937": ["wd:Q8261"]}, sitelinks=dict(eswiki=dict(title="Cien años de soledad")))}
    ctx.route("https://inventaire.io/**", lambda r: r.fulfill(json=dict(entities=W, redirects={f"isbn:{I}": "wd:1"}), headers=H))
    p = abre(ctx, web); d = p.evaluate(f"consulta('{I}')")
    assert (d["coleccion"], d["primera"], d["paginas"], d["generos"], d["idioma"]) == ("Letras hispánicas, 215", "1967", 550, ["Novela"], "Español")
    assert d["sinopsis"].startswith("Cien años narra") and "story" not in d["sinopsis"]
    p.click("#addBtn"); p.click("#hoja [data-hacer=nuevo]"); p.fill("#f_isbn", I); p.click("#bDatos"); p.wait_for_selector("text=Datos encontrados"); p.click("#bGuarda"); p.wait_for_function("books.length==1")
    b = p.evaluate("books[0]"); assert (b["primera"], b["generos"], b["coleccion"]) == (1967, ["Novela"], "Letras hispánicas, 215") and "Macondo" in b["sinopsis"]


def test_wikipedia_solo_si_es_ese_libro(ctx, web):
    H = {"Access-Control-Allow-Origin": "*"}; T = "es una novela del escritor Fernando Aramburu, publicada en 2016, sobre dos familias vascas separadas por el terrorismo."
    ctx.route("https://es.wikipedia.org/w/**", lambda r: r.fulfill(json=dict(query=dict(pages={"1": dict(title="Patria", extract="Patria es la tierra natal o adoptiva de una persona, obra del tiempo y la costumbre."), "2": dict(title="Patria (novela)", extract="Patria " + T)})), headers=H))
    p = abre(ctx, web); f = lambda t, a: p.evaluate("([t,a])=>sinopsisWiki({titulo:t,autor:a})", [t, a])
    assert f("Patria", "Fernando Aramburu") == "Patria " + T + " (Wikipedia)" and f("Patria", "Otro Autor") == "" and f("Nada", "Fernando Aramburu") == ""


def test_ediciones_al_importar(ctx, web, tmp_path):
    p = abre(ctx, web, [dict(id="b-e1", titulo="Nada", autor="Carmen Laforet", editorial="Destino", anio=2001, sinopsis="", added=1), dict(id="b-e2", titulo="Patria", autor="Fernando Aramburu", isbn="9788490663196", added=2)])
    f = json_ia(tmp_path / "x.json", dict(titulo="Nada", autor="Laforet, Carmen", editorial="Ediciones Cátedra", anio=2020, paginas=300), dict(titulo="Nada", autor="Carmen Laforet", editorial="Ed. Destino", anio=2001, paginas=275), dict(titulo="Patria", autor="Fernando Aramburu", sinopsis="Dos familias."))
    importa(p, f, web); assert p.is_visible("text=Otra edición de libros que tienes") and p.is_visible("text=¿Son los mismos que ya tienes?") and p.inner_text("#va") == "Importar 2"
    p.fill("[data-nota=p0]", "Crítica, con prólogo"); p.locator("select[data-que]").select_option("nueva"); p.fill("[data-nota=p2]", "Bolsillo"); assert p.inner_text("#va") == "Importar 3"; va(p)
    L = datos(p)["libros"]; n = {x["editorial"]: x for x in L if x["titulo"] == "Nada"}; assert len(L) == 4 and n["Destino"]["paginas"] == 275 and (n["Ediciones Cátedra"]["paginas"], n["Ediciones Cátedra"]["edicion"]) == (300, "Crítica, con prólogo")
    assert {(x["edicion"], x["sinopsis"]) for x in L if x["titulo"] == "Patria"} == {("", ""), ("Bolsillo", "Dos familias.")}
    importa(p, f, web); assert p.locator("select[data-que]").count() == 0 and p.is_disabled("#va")
    p.goto(web); p.click("[data-abre=b-e1]"); assert p.is_visible("text=También tienes") and p.is_visible("text=Ediciones Cátedra, 2020")


def test_escanear_otra_edicion_y_duda(ctx, web, tmp_path):
    p = abre(ctx, web, [dict(id="b-1", titulo="Nemo", autor="Gonzalo Hidalgo Bayal", isbn="9780306406157", added=1)]); f = tmp_path / "c.jpg"; ean("9788490662090", 4).save(f)
    p.evaluate("Lote.serie({files:[]})"); p.set_input_files("#fSerie", str(f)); p.wait_for_selector("text=Esta es otra edición"); p.fill("[data-nota]", "Andanzas"); p.click("#sGuarda"); p.wait_for_function("books.length==2")
    assert p.evaluate("books.find(b=>b.edicion==='Andanzas').isbn") == "9788490662090"
    p.evaluate("books.forEach(b=>{b.isbn='';b.anio=null;b.edicion=''})"); p.evaluate("Lote.serie({files:[]})"); p.set_input_files("#fSerie", str(f)); p.wait_for_selector("text=No sé si es la misma edición"); p.click("#sGuarda"); assert p.is_visible("text=Falta elegir")
    p.select_option("[data-que]", "no"); p.click("#sGuarda"); p.wait_for_selector("text=Nada que añadir"); assert p.evaluate("books.length") == 2


def test_eliminar_desde_el_libro_y_sinopsis_sola(ctx, web):
    p = abre(ctx, web, [dict(id="b-1", titulo="Nemo", autor="G. H. Bayal", added=1), dict(id="b-2", titulo="Otro", autor="X", added=2)]); p.evaluate("sinopsisDe=async()=>{await new Promise(r=>setTimeout(r,400));return {sinopsis:'Un hombre calla.',generos:['Novela']}}")
    p.click("[data-abre=b-1]"); assert p.is_visible("#bSinB"); p.click("[data-pon=leido]"); p.wait_for_selector("text=Un hombre calla."); b = p.evaluate("books.find(b=>b.id==='b-1')"); assert (b["estado"], b["generos"], b["titulo"]) == ("leido", ["Novela"], "Nemo")
    p.click("#elimina"); p.wait_for_function("books.length==1"); p.click("#tostada button"); p.wait_for_function("books.length==2")


def test_estanteria_con_placas_y_ficha(ctx, web):
    p = abre(ctx, web, [dict(id=f"b-{i}", titulo=f"Libro {i}", autor=a, added=i + 1) for i, a in enumerate(["Ana Ruiz", "Ana Ruiz", "Luis Gil", "Luis Gil", "Luis Gil", ""])])
    p.click("#vShelf"); assert p.locator(".placa").count() == 0; p.select_option("#sort", "author"); assert p.locator(".placa").all_inner_texts() == ["Ana Ruiz", "Luis Gil", "Sin autor"]
    p.hover("[data-abre=b-3]"); assert p.is_visible("#globo") and "Luis Gil" in p.inner_text("#globo"); p.mouse.move(2, 2); assert not p.is_visible("#globo")
    p.tap("[data-abre=b-0]"); assert p.is_visible("text=Toca otra vez") and not p.is_visible("#velo"); p.tap("[data-abre=b-0]"); p.wait_for_selector("#edita"); assert not p.is_visible("#globo")
    p.set_viewport_size(dict(width=320, height=700)); p.evaluate("guarda([1,2,3,4,5,6,7,8].map(i=>({libro:Datos.normaliza({id:'z'+i,titulo:'Tomo '+i,autor:'Ana Ruiz',paginas:600})}))).then(pinta)"); p.wait_for_selector(".placa.sigue"); a, b = p.locator(".placa").nth(0).bounding_box(), p.locator(".placa.sigue").nth(0).bounding_box(); assert round(b["y"] - a["y"]) == 296


def test_sinopsis_sin_red_no_dice_que_no_existe(ctx, web):
    p = abre(ctx, web, [dict(id="b-1", titulo="Nemo", autor="G. H. Bayal", added=1)]); p.evaluate("pideJSON=async()=>{throw Error('red')};0"); p.click("[data-abre=b-1]"); p.wait_for_selector("text=no responden ahora"); assert p.evaluate("localStorage.getItem('biblioteca_buscados3')") is None


def test_inicio_siempre_a_la_vista_y_lista(ctx, web):
    p = abre(ctx, web, [dict(id=f"b-{i}", titulo=f"Libro {i}", autor=f"Autor {i % 3}", added=i + 1) for i in range(30)])
    p.click("#vList"); assert p.locator(".linea-l").count() == 30; p.select_option("#sort", "author"); assert p.locator(".tit-l").count() == 3
    p.locator("[data-cicla=b-0]").click(); p.wait_for_function("books.find(b=>b.id==='b-0').estado==='leyendo'"); p.reload(); p.wait_for_selector(".linea-l"); assert p.get_attribute("#vList", "aria-pressed") == "true"
    p.fill("#q", "libro"); p.evaluate("scrollTo(0,1200)"); p.wait_for_timeout(200); c, b = p.locator(".inicio").bounding_box(), p.locator(".barra").bounding_box(); assert -1 <= c["y"] and c["y"] + c["height"] <= b["y"] + 4
    p.click(".inicio"); p.wait_for_function("scrollY===0"); assert p.input_value("#q") == ""
    for u in ("digital/", "copia.html", "guia.html"):
        p.goto(web + u); p.wait_for_timeout(300); p.evaluate("scrollTo(0,9999)"); p.wait_for_timeout(150); assert p.locator(".inicio").bounding_box()["y"] >= -1; p.click(".inicio"); p.wait_for_selector(".linea-l")


def test_digitales_en_lista_e_inicio_desde_el_lector(ctx, web):
    p = ctx.new_page(); p.goto(web + "digital/"); p.set_input_files("#pick", dict(name="Cuento.txt", mimeType="text/plain", buffer=("Érase una vez un texto de prueba. " * 200).encode())); p.click("[data-r=close]")
    p.click("[data-a=lista]"); assert p.locator(".lineas .file").count() == 1; p.reload(); p.wait_for_selector(".lineas .file"); p.click(".lineas .go"); p.wait_for_selector("[data-r=look]")
    p.click("[data-r=look]"); p.click(".rsheet [data-r=home]"); p.wait_for_selector("#addBtn"); assert "digital" not in p.url


def img(color, n="f.png", t=(300, 450)):
    import io; from PIL import Image
    b = io.BytesIO(); Image.new("RGB", t, color).save(b, "PNG"); return dict(name=n, mimeType="image/png", buffer=b.getvalue())


def test_cambiar_la_foto_y_que_llegue_al_otro(ctx, nav, web, tmp_path):
    p = abre(ctx, web, [dict(id="b-1", titulo="Nemo", autor="X", sinopsis="s", added=1)])
    px = "async()=>{const b=await fotoDe('b-1');if(!b)return null;const i=await createImageBitmap(b),c=document.createElement('canvas');c.width=c.height=1;const g=c.getContext('2d');g.drawImage(i,0,0,1,1);return [...g.getImageData(0,0,1,1).data].map(x=>x>128?1:0).slice(0,3).join('')}"
    p.click("[data-abre=b-1]"); p.set_input_files("#fTapa", img("red")); p.click(".rec .si"); p.wait_for_selector("text=Portada cambiada"); assert p.evaluate(px) == "100" and p.is_visible("text=Cambiar foto")
    f = exporta(p, web, tmp_path / "a.zip"); c = nav.new_context(accept_downloads=True); q = abre(c, web); importa(q, f, web); va(q); q.goto(web); assert q.evaluate(px) == "100"
    p.goto(web); p.click("[data-abre=b-1]"); p.set_input_files("#fTapa", img("blue")); p.click(".rec .si"); p.wait_for_function("books[0].fotoEl>0"); p.wait_for_selector("text=Portada cambiada"); assert p.evaluate(px) == "001"
    p.click("#tostada button"); p.wait_for_timeout(400); assert p.evaluate(px) == "100"; p.set_input_files("#fTapa", img("blue")); p.click(".rec .si"); p.wait_for_selector("text=Portada cambiada"); p.wait_for_timeout(200)
    p.set_input_files("#fTapa", dict(name="x.jpg", mimeType="image/jpeg", buffer=b"no")); p.wait_for_selector("text=No se ha podido leer"); assert p.evaluate(px) == "001"
    f = exporta(p, web, tmp_path / "b.zip"); importa(q, f, web); va(q); q.goto(web); assert q.evaluate(px) == "001"; c.close()


def test_cambiar_la_portada_de_un_digital(ctx, nav, web, tmp_path):
    p = ctx.new_page(); p.goto(web + "digital/"); p.set_input_files("#pick", dict(name="Cuento.txt", mimeType="text/plain", buffer=b"Hola mundo. " * 99)); p.click("[data-r=close]")
    f0 = exporta(p, web, tmp_path / "a.zip"); c = nav.new_context(accept_downloads=True); q = c.new_page(); importa(q, f0, web); va(q)
    p.goto(web + "digital/"); p.click("[data-a=menu]"); assert not p.locator("[data-a=tapa0]").count()
    with p.expect_file_chooser() as e: p.click(".op-tapa [data-a=tapa]")
    e.value.set_files(img("red")); p.click(".rec .si"); p.wait_for_selector("text=Portada cambiada"); assert p.locator(".file .tapa img").count() == 1; p.reload(); p.wait_for_selector(".file .tapa img")
    f = exporta(p, web, tmp_path / "b.zip"); importa(q, f, web); va(q); q.goto(web + "digital/"); q.wait_for_selector(".file .tapa img")
    p.goto(web + "digital/"); p.click("[data-a=menu]"); p.click("[data-a=tapa0]"); p.wait_for_selector("text=Vuelve a tener"); p.click("[data-a=menu]"); assert not p.locator("[data-a=tapa0]").count(); p.keyboard.press("Escape"); assert p.locator(".file .tapa img").count() == 0
    importa(q, exporta(p, web, tmp_path / "c.zip"), web); va(q); q.goto(web + "digital/"); q.wait_for_selector(".file"); assert q.locator(".file .tapa img").count() == 0; c.close()


def test_varios_a_la_vez(ctx, nav, web, tmp_path):
    p = abre(ctx, web, [dict(id=f"b-{i}", titulo=f"Libro {i}", autor="X", genre=["Novela"], added=i + 1) for i in range(6)])
    p.click("#bSel"); assert p.is_disabled("#selC"); p.click(".ficha:has([data-abre=b-1])"); p.click("[data-cicla=b-2]"); assert p.inner_text("#selN") == "2 elegidos" and p.evaluate("books.every(b=>b.estado==='porleer')")
    p.click("#vShelf"); p.click("[data-abre=b-3]"); assert p.locator(".marcado").count() == 3; p.click("#vList"); p.fill("#q", "Libro 1"); p.wait_for_selector("text=2 no se ven ahora"); p.fill("#q", "")
    p.click("#selC"); p.fill("#f_ubicacion", "Salón, 2"); p.fill("#f_mas", "Ensayo"); p.select_option("#f_menos", "Novela"); p.select_option("#f_estado", "leido"); p.click("#vG"); p.wait_for_selector("text=3 libros cambiados")
    L = {b["id"]: b for b in p.evaluate("books")}; assert all((L[f"b-{i}"]["ubicacion"], L[f"b-{i}"]["generos"], L[f"b-{i}"]["estado"], L[f"b-{i}"]["leidoEl"]) == ("Salón, 2", ["Ensayo"], "leido", "") for i in (1, 2, 3)) and L["b-0"]["ubicacion"] == ""
    p.click("#tostada button"); p.wait_for_function("books.every(b=>!b.ubicacion&&b.estado==='porleer')"); p.click("#bSel"); p.click("[data-abre=b-4]"); p.click("[data-abre=b-5]"); p.click("#selX"); p.wait_for_selector("text=Comprobada"); assert p.is_visible("text=2 libros en papel")
    p.goto(web); p.click("#bSel"); p.click("#selT"); assert p.inner_text("#selN") == "6 elegidos"; p.click("[data-abre=b-0]"); p.once("dialog", lambda d: d.accept()); p.click("#selE"); p.wait_for_function("books.length===1"); p.click("#tostada button"); p.wait_for_function("books.length===6"); assert not p.is_visible("#selB")


def test_recorte_endereza(ctx, web):
    p = abre(ctx, web, [dict(id="b-1", titulo="Nemo", autor="X", sinopsis="s", added=1)]); im = Image.new("RGB", (900, 1200), (230, 225, 215)); d = ImageDraw.Draw(im)
    d.polygon([(200, 180), (690, 240), (660, 1010), (160, 950)], fill=(150, 20, 20)); d.polygon([(200, 180), (445, 210), (410, 980), (160, 950)], fill=(20, 40, 150)); b = io.BytesIO(); im.save(b, "JPEG", quality=92)
    p.click("[data-abre=b-1]"); p.set_input_files("#fTapa", dict(name="a.jpg", mimeType="image/jpeg", buffer=b.getvalue())); p.wait_for_selector("text=He buscado los bordes"); p.click(".rec .si"); p.wait_for_selector("text=Portada cambiada")
    w, h, px = p.evaluate("""async()=>{const i=await createImageBitmap(await fotoDe('b-1')),c=document.createElement('canvas');c.width=i.width;c.height=i.height;const g=c.getContext('2d');g.drawImage(i,0,0);return [i.width,i.height,[[.03,.03],[.03,.97],[.44,.5],[.56,.5],[.97,.03],[.97,.97]].map(([x,y])=>[...g.getImageData(x*i.width|0,y*i.height|0,1,1).data])]}""")
    assert .58 < w / h < .7 and all(q[2] > 100 and q[0] < 70 for q in px[:3]) and all(q[0] > 100 and q[2] < 70 for q in px[3:]), (w, h, px)
    p.click("#bRec"); p.wait_for_selector(".rec"); p.focus(".rec .pico >> nth=0"); p.keyboard.press("Shift+ArrowRight"); p.click("text=Girar"); p.click(".rec .si"); p.wait_for_function("async()=>{const i=await createImageBitmap(await fotoDe('b-1'));return i.width>i.height}")
    a = p.evaluate("books[0].fotoEl"); p.set_input_files("#fTapa", img("red")); p.click("text=Cancelar"); assert p.locator(".rec").count() == 0 and p.evaluate("books[0].fotoEl") == a and p.is_visible("#edita")


def test_lo_quiero(ctx, nav, web, tmp_path):
    p = abre(ctx, web, [dict(id="b-1", titulo="Otro", autor="Y", added=1)]); p.click("#addBtn"); p.click("[data-hacer=deseo]"); p.fill("#f_titulo", "Nemo"); p.fill("#f_autor", "Gonzalo Hidalgo Bayal"); p.fill("#f_isbn", "9788490662090"); p.click("#bGuarda"); p.wait_for_function("books.length===2")
    assert p.locator(".ficha").count() == 1 and "1 libro " in p.inner_text("#resumen"); p.fill("#q", "nemo"); p.wait_for_function("document.querySelector('.est.deseo')"); p.fill("#q", ""); p.click("[data-estado=deseo]"); p.wait_for_selector("[data-abre]:has-text('Nemo')")
    f = exporta(p, web, tmp_path / "a.zip"); c = nav.new_context(); q = abre(c, web); importa(q, f, web); va(q); assert sorted(b["estado"] for b in datos(q)["libros"]) == ["deseo", "porleer"]; assert "Nemo" not in q.evaluate("JSON.stringify(Copia.plantilla?Copia.plantilla().ya_tengo:[])"); c.close()
    foto = tmp_path / "c.jpg"; ean("9788490662090", 4).save(foto); p.goto(web); p.evaluate("consulta=async()=>({titulo:'Nemo',autor:'Gonzalo Hidalgo Bayal',editorial:'Tusquets',generos:[],temas:[]})")
    p.evaluate("Lote.serie({files:[]})"); p.select_option("#sPara", "deseo"); p.set_input_files("#fSerie", str(foto)); p.wait_for_selector("text=algunos ya estaban"); assert p.locator("#sLista li").count() == 0; p.select_option("#sPara", "porleer"); p.set_input_files("#fSerie", str(foto)); p.wait_for_selector("text=Lo querías"); p.click("#sGuarda")
    p.wait_for_function("books.length===2&&books.every(b=>b.estado==='porleer')"); assert p.evaluate("books.find(b=>b.titulo==='Nemo').editorial") == "Tusquets"


def test_lecturas_y_series(ctx, web):
    p = abre(ctx, web, [dict(id=f"b-{i}", titulo=f"Tomo {i}", autor="Galdós", paginas=100 * i, sinopsis="s", added=i) for i in (1, 2, 4)]); p.evaluate("modificaVarios(['b-1','b-2','b-4'],a=>({...a,serie:'Episodios',tomo:+a.id.slice(2)})).then(pinta)")
    p.select_option("#sort", "series"); p.click("#vList"); p.wait_for_selector("text=Episodios (falta el 3)"); p.click("[data-abre=b-4]"); assert p.is_visible("text=Te falta el 3") and p.locator(".tomos button").count() == 2
    p.click("[data-pon=leido]"); p.wait_for_selector("#fLeido"); hoy = p.input_value("#fLeido"); assert hoy == p.evaluate("hoyISO()"); p.fill("#fLeido", "2025-03-04"); p.wait_for_function("books.find(b=>b.id==='b-4').leidoEl==='2025-03-04'")
    p.click("[data-pon=leyendo]"); p.wait_for_selector("#fLeido", state="detached"); p.click("[data-pon=leido]"); p.wait_for_selector("#fLeido"); assert p.input_value("#fLeido") == "2025-03-04"; p.click(".cerrar")
    p.click("[data-cicla=b-1]"); p.click("[data-cicla=b-1]"); p.wait_for_selector("[data-cicla=b-1].leido"); p.click("#menuBtn"); p.click("[data-hacer=resumen]"); assert "1 libro y 100 páginas" in p.inner_text(".grande"); p.select_option("#rA", "2025"); assert "400 páginas" in p.inner_text(".grande")
    p.set_viewport_size(dict(width=320, height=700)); assert p.evaluate("document.querySelector('#velo').scrollWidth<=innerWidth"); p.click(".cerrar"); p.click("#bSel"); p.click("[data-abre=b-2]"); assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")


def test_buscar_portada(ctx, web):
    p = abre(ctx, web, [dict(id="b-1", titulo="Nemo", autor="Gonzalo Hidalgo Bayal", sinopsis="s", isbn="9788490662090", added=1)]); im = img("blue", t=(200, 300))["buffer"]; uno = img("red", t=(1, 1))["buffer"]
    ctx.route("https://covers.openlibrary.org/**", lambda r: r.fulfill(body=uno if "/3-" in r.request.url else im, content_type="image/png", headers={"Access-Control-Allow-Origin": "*"} if "/1-" in r.request.url else {"Access-Control-Allow-Origin": "https://otra.invalid"}))
    p.evaluate("""consulta=async()=>null;pideJSON=async u=>u.includes('search.json')?{docs:[{key:'/works/OL1W',title:'Nemo',author_name:['Gonzalo Hidalgo Bayal']},{key:'/works/OL2W',title:'Otro'}]}:u.includes('OL1W')?{entries:[{covers:[2],publishers:['Otra'],publish_date:'1999'},{covers:[3]},{covers:[1],isbn_13:['9788490662090']}]}:{};0""")
    p.click("[data-abre=b-1]"); p.click("#bPor"); p.wait_for_function("document.querySelectorAll('#pL li').length===2"); assert p.locator("#pL small").all_inner_texts() == ["Tu edición", "Otra, 1999"] and "udm=2" in p.get_attribute("#pG", "href")
    p.click("#pL button >> nth=0"); p.wait_for_selector("text=Portada cambiada"); assert p.evaluate("books[0].foto&&!books[0].portada"); p.click("#bPor"); p.wait_for_function("document.querySelectorAll('#pL li').length===2"); p.click("#pL button >> nth=1"); p.wait_for_selector("text=solo con conexión")
    assert p.evaluate("!books[0].foto&&books[0].portada.endsWith('/2-L.jpg')"); p.click("#tostada button"); p.wait_for_function("books[0].foto&&!books[0].portada")
    p.evaluate("pideJSON=async()=>{throw Error('red')};0"); p.click("#bPor"); p.wait_for_selector("text=no responden ahora"); p.click("#pV"); p.wait_for_selector("#edita")


def test_autores_y_titulos_de_catalogo(ctx, web):
    p = abre(ctx, web, [dict(id="b-1", titulo="Nemo", autor="X", added=1)]); assert p.evaluate("[autores('Puffin Puffin, Raymond Briggs'),autores('Puffin Puffin'),Datos.parecido({titulo:'The Snowman and the Snowdog',autor:'Raymond Briggs'},{titulo:'Snowman and the Snowdog',autor:'Raymond Briggs'})]") == ["Raymond Briggs", "Puffin Puffin", True]
    d = "A boy builds a snowman and a snowdog, and the three of them fly to the North Pole to meet Father Christmas."; assert p.evaluate("d=>[sinopsisEn(d,'Inglés'),sinopsisEn(d,'Español'),sinopsisEn(d,'')]", d) == [d, "", ""]


RED = """R=>{pideJSON=async u=>{for(const [k,v] of R)if(u.includes(k))return v;return {}};consulta=async()=>null}"""
LARGA = "Un joven cuenta la historia de su vida en la posada del pueblo, y la música que le salvó de la calle y de sus enemigos."


def test_sinopsis_de_un_libro_traducido(ctx, web):
    p = abre(ctx, web, [dict(id="b-1", titulo="El nombre del viento", autor="Patrick Rothfuss", added=1)])
    p.evaluate(RED, [["search.json", dict(docs=[dict(key="/works/OL1W", title="The Name of the Wind", author_name=["Patrick Rothfuss"], editions=dict(docs=[dict(title="El nombre del viento")]))])], ["OL1W/editions", dict(entries=[dict(description="A young man tells the story of his life at the inn of the village and the music that saved him."), dict(description=dict(value=LARGA))])]])
    p.click("[data-abre=b-1]"); p.wait_for_selector("text=Un joven cuenta la historia"); p.wait_for_function("books[0].sinopsis.startsWith('Un joven')")


def test_sinopsis_dudosa_se_elige_y_pegada(ctx, web):
    p = abre(ctx, web, [dict(id="b-1", titulo="Nada", autor="Carmen Laforet", added=1)])
    p.evaluate(RED, [["es.wikipedia.org/w/api", dict(query=dict(pages={"1": dict(title="Nada (película)", extract="Nada es una película española del director Edgar Neville, basada en la novela de Carmen Laforet, con la que se llevó al cine la historia de la protagonista."), "2": dict(title="Castilla", extract="Castilla es una región histórica de España, en el centro de la península, de la que se habla en los libros.")}))]])
    p.click("[data-abre=b-1]"); p.wait_for_selector("text=¿Es la de este libro?"); assert p.evaluate("books[0].sinopsis") == "" and p.is_visible("text=Aún no está guardada")
    p.click("#bUsa"); p.wait_for_selector("text=Sinopsis guardada"); p.click("#tostada button"); p.wait_for_function("!books[0].sinopsis"); p.click("#bSin"); p.wait_for_selector("text=Búsqueda terminada"); assert p.is_visible("#sH"); assert p.locator("#sL li").count() == 1 and "Laforet" in p.get_attribute("#sG", "href"); p.click("[data-usa]"); p.wait_for_selector("text=Sinopsis guardada"); assert p.evaluate("books[0].sinopsis.endsWith('(Wikipedia)')")
    p.click("#tostada button"); p.wait_for_function("!books[0].sinopsis"); p.evaluate(RED, []); p.wait_for_selector("text=Buscar más"); assert not p.is_visible("text=¿Es la de este libro?"); p.click("#bSin"); assert p.evaluate("!!buscados()['b-1'] && !dudosas.has('b-1')"); p.wait_for_selector("text=No está en los catálogos gratuitos"); p.fill("#sT", "Andrea llega a Barcelona <b>"); p.click("#sP"); p.wait_for_selector("text=Andrea llega a Barcelona <b>"); assert p.is_visible("#bSinO")


def test_solo_pasa_por_espanol_lo_que_lo_es(ctx, web):
    p = abre(ctx, web, [dict(id="b-1", titulo="Nemo", autor="X", sinopsis="s", added=1)])
    si = ["En una posada en tierra de nadie, un hombre se dispone a relatar, por primera vez, la historia de su vida.", "Madrid, 1936. Andrea llega a casa de su abuela con una maleta y el deseo de empezar los estudios en la universidad."]
    no = ["Fantastik kurgu edebiyatının eşsiz bir masalı, bir kahramanın kendi ağzıyla anlattığı öyküsü işte böyle başlıyor. Bir keder öyküsü bu, bir kurtuluş öyküsü.", "Dans une auberge perdue, un homme raconte pour la première fois la véritable histoire de sa vie, et les années qui ont fait de lui une légende.", "In una locanda sperduta un uomo racconta per la prima volta la vera storia della sua vita, gli anni che hanno fatto di lui una leggenda.", "Numa estalagem perdida, um homem conta pela primeira vez a verdadeira história da sua vida e os anos em que se tornou uma lenda.", "Der Junge erzählt die Geschichte seines Lebens in einem Gasthaus und die Musik, die ihn vor der Straße gerettet hat.", "A man tells for the first time the true story of his life in an inn, and the years that made him a legend."]
    assert p.evaluate("l=>l.map(x=>!!enEspanol(x))", si + no) == [True] * len(si) + [False] * len(no)
    assert p.evaluate("t=>sinMarcas(t)", "Compared to [Tad Williams][1] and [Martin](http://x.y). ([Source: note][5])\n\n[1]: https://a.b/\n[5]: https://c.d") == "Compared to Tad Williams and Martin."


def test_digitales_como_papel(ctx, web):
    p = ctx.new_page(); p.set_viewport_size(dict(width=1200, height=800)); p.goto(web + "digital/"); p.set_input_files("#pick", [dict(name=f"Documento {i}.txt", mimeType="text/plain", buffer=(f"Texto {i}. " + "Érase una vez un texto de prueba. " * 900).encode()) for i in range(4)]); p.wait_for_function("document.querySelectorAll('.ficha.file').length===4")
    p.click("[data-a=menu] >> nth=0"); assert p.is_visible("#menu .ficha-d") and not p.is_visible("#reader"); p.click("[data-a=leido]"); p.wait_for_selector("text=Marcar por leer"); p.click("#menu [data-a=end]"); assert p.inner_text("[data-a=estado][data-id=leido]").startswith("1")
    p.click("[data-a=estado][data-id=leido]"); assert p.locator(".file").count() == 1; p.click("[data-a=limpia]"); p.click("[data-a=estanteria]"); assert p.locator(".lomo").count() == 4; p.hover(".lomo >> nth=1"); assert p.is_visible("#globo"); p.select_option("#order", "name"); assert p.locator(".placa").all_inner_texts() == ["D"]; p.click(".lomo >> nth=1"); assert p.is_visible("#menu"); p.click("#menu [data-a=read]")
    p.wait_for_selector("[data-r=cols]:visible"); two = p.inner_text(".rat"); ancho = lambda: p.evaluate("parseFloat(document.querySelector('.rtext').style.columnWidth)"); a = ancho(); p.click("[data-r=cols]"); b = ancho(); assert p.inner_text(".rat") != two and b > a and b == 680; p.click("[data-r=next]"); p.reload(); p.wait_for_selector("[data-r=cols]:visible"); assert ancho() == 680
    p.click("[data-r=close]"); p.wait_for_selector(".sigue"); assert p.locator(".sigue").bounding_box()["height"] < 60; p.set_viewport_size(dict(width=320, height=700)); assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")


def test_ampliar_la_portada(ctx, web):
    p = abre(ctx, web, [dict(id="b-1", titulo="Nemo", autor="X", sinopsis="s", added=1)]); p.click("[data-abre=b-1]"); assert not p.locator("#bAmp").count(); p.set_input_files("#fTapa", img("red")); p.click(".rec .si"); p.wait_for_selector("#bAmp img")
    p.click("#bAmp"); p.wait_for_selector(".amplia img"); assert p.locator(".amplia img").bounding_box()["height"] > 400; p.click(".amplia .cerrar"); p.wait_for_selector(".amplia", state="detached"); assert p.is_visible("#edita")
    p.click("#bAmp"); p.keyboard.press("Escape"); p.wait_for_selector(".amplia", state="detached"); assert p.is_visible("#edita")
    p.goto(web + "digital/"); p.set_input_files("#pick", img("blue", "foto.png")); p.click("[data-r=close]"); p.click("[data-a=menu]"); p.click("#menu .cara"); p.wait_for_selector(".amplia img"); p.click(".amplia .cerrar"); assert p.is_visible("#menu .ficha-d")


def test_pegar_con_ctrl_v_sobre_los_libros(ctx, web):
    p = abre(ctx, web, [dict(id="b-1", titulo="Otro", autor="Y", added=1)])
    p.evaluate("""()=>{const d=new DataTransfer();d.setData('text','Aquí tienes:\\n```json\\n{"libros":[{"titulo":"Nada","autor":"Carmen Laforet"},{"titulo":"Nemo","autor":"X"}]}\\n```');document.body.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))}""")
    p.wait_for_selector("#va"); assert p.inner_text("#va") == "Importar 2"


def test_la_guia_no_tiene_enlaces_rotos(ctx, web):
    p = ctx.new_page(); p.goto(web + "guia.html"); assert p.evaluate("[...document.querySelectorAll('a[href^=\"#\"]')].filter(a=>!document.getElementById(a.getAttribute('href').slice(1))).map(a=>a.href)") == []
    p.goto(web + "copia.html?plantilla"); p.click("text=Ver paso a paso"); p.wait_for_selector("#claude h2")


def test_elegir_sinopsis_sin_que_se_muevan(ctx, web):
    p = abre(ctx, web, [dict(id="b-1", titulo="Nada", autor="X", sinopsis="Vieja", added=1)]); uno, dos = LARGA, LARGA.replace("Un joven", "Una mujer")
    p.evaluate("""([a,b])=>{window.N=0;sinopsisPosibles=async(d,llega)=>{N++;llega([{texto:a,de:'Wikipedia',seguro:false,vale:true,peso:4}]);await new Promise(r=>setTimeout(r,4300));llega([{texto:b,de:'Open Library',seguro:true,vale:true,peso:8}]);await new Promise(r=>setTimeout(r,60000));return 0}}""", [uno, dos])
    p.click("[data-abre=b-1]"); p.click("#bSinO"); p.wait_for_selector("text=Buscando en los catálogos"); assert not p.is_visible("#sH"); p.wait_for_selector("text=Sigo mirando por si hay más"); assert p.is_visible("text=Opción 1")
    p.wait_for_selector("text=Búsqueda terminada. He encontrado 2", timeout=9000); assert not p.is_visible("#sB") and [x[:9] for x in p.locator("#sL p").all_inner_texts()] == [uno[:9], dos[:9]]; p.click("[data-usa='1']"); p.wait_for_selector("text=Sinopsis guardada"); assert p.evaluate("books[0].sinopsis") == dos


def digitales(ctx, web, n=3, **k):
    p = ctx.new_page(); p.set_viewport_size(dict(width=k.get("w", 390), height=844)); p.goto(web + "digital/"); p.set_input_files("#pick", [dict(name=f"Nemo {i} - Autor.txt", mimeType="text/plain", buffer=(f"Texto {i}. " * 900).encode()) for i in range(n)]); p.wait_for_function(f"document.querySelectorAll('.ficha.file').length==={n}"); return p


def test_digitales_varios_a_la_vez(ctx, web):
    p = digitales(ctx, web); p.click("text=Seleccionar"); assert p.is_disabled("[data-a=quitar]"); p.click(".file >> nth=0"); p.click(".file .leer >> nth=1"); assert p.inner_text("#selN") == "2 elegidos" and not p.is_visible("#menu") and not p.is_visible("#reader") and p.locator(".marcado").count() == 2
    p.click("[data-a=cambiar]"); p.click(".varios .main"); p.wait_for_selector("text=No has cambiado nada"); p.select_option("#v-cat", "nueva"); p.fill("#v-new", "Viajes <b>"); p.select_option("#v-est", "100"); p.click(".varios .main"); p.wait_for_selector("text=2 documentos cambiados"); assert not p.is_visible("#selB") and p.inner_text("[data-a=estado][data-id=leido]").startswith("2") and p.is_visible(".generos >> text=Viajes <b>")
    p.click("#toast button"); assert p.inner_text("[data-a=estado][data-id=leido]").startswith("0") and not p.is_visible(".generos >> text=Viajes <b>")
    p.once("dialog", lambda d: d.accept()); p.click("[data-a=elegir]"); p.click("#selT"); assert p.inner_text("#selT") == "Ninguno"; p.click("[data-a=quitar]"); p.wait_for_selector("text=3 documentos quitados"); assert p.locator(".file").count() == 0 and not p.is_visible("#selB"); p.click("#toast button"); assert p.locator(".file").count() == 3
    p.click("[data-a=estanteria]"); p.click("[data-a=elegir]"); p.click(".lomo >> nth=0"); assert p.locator(".hueco.marcado").count() == 1; p.click("[data-a=sacar]"); p.wait_for_url("**/copia.html*"); p.wait_for_selector("text=Nemo"); assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")


def test_digitales_buscar_portada(ctx, web):
    im = img("blue", t=(200, 300))["buffer"]; ctx.route("https://covers.openlibrary.org/**", lambda r: r.fulfill(body=im, content_type="image/png", headers={"Access-Control-Allow-Origin": "*" if "/1-" in r.request.url else "https://otra.invalid"}))
    ctx.route("https://openlibrary.org/**", lambda r: r.fulfill(json=dict(docs=[dict(key="/works/OL1W", title="Nemo 0", author_name=["Autor"])]) if "search.json" in r.request.url else dict(entries=[dict(covers=[1], publishers=["Una"]), dict(covers=[2], publishers=["Otra"])]), headers={"Access-Control-Allow-Origin": "*"}))
    p = digitales(ctx, web, 2); p.select_option("#order", "name"); p.click("[data-a=menu] >> nth=0"); p.click("[data-a=leido]"); p.click("#toast button"); p.wait_for_selector("#menu >> text=Marcar como leído")
    p.set_viewport_size(dict(width=390, height=560)); assert p.evaluate("(e=>e.scrollHeight<=e.clientHeight+1)(document.querySelector('#menu .acting'))")
    p.click("[data-a=busca]"); assert p.input_value("#f_pt") == "Nemo 0" and p.input_value("#f_pa") == "Autor"; p.wait_for_selector("text=Búsqueda terminada"); assert p.is_visible("#pH"); p.click("[aria-label$=Otra]"); p.wait_for_selector("text=Esa web no deja"); p.click("[aria-label$=Una]"); p.wait_for_selector("text=Portada cambiada"); assert p.locator(".file .tapa img").count() == 1
    p.click("#toast button"); assert p.locator(".file .tapa img").count() == 0; p.click("[data-a=menu] >> nth=0"); p.click("[data-a=busca]"); p.click("text=Volver al documento"); p.wait_for_selector("#menu .ficha-d")


@pytest.mark.parametrize("w", [320, 393, 1200])
def test_misma_cabecera_en_papel_y_digital(ctx, web, w):
    mide = """()=>[...document.querySelectorAll('header,header h1,header p,header .btn,.pest,.pest>*,.busca')].map(e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e);return [e.tagName==='BUTTON'&&e.closest('.pest')?'A':e.tagName,...(e.tagName==='P'||e.matches('.busca')?[r.x,r.y,r.height]:[r.x,r.y,r.width,r.height]).map(Math.round),c.color,c.fontSize,c.fontWeight,c.borderRadius,c.backgroundColor].join()})"""
    p = abre(ctx, web, [dict(id="b-1", titulo="Nemo", autor="X", sinopsis="s", added=1)]); p.set_viewport_size(dict(width=w, height=844)); a = p.evaluate(mide); d = digitales(ctx, web, 2, w=w); b = d.evaluate(mide)
    q = lambda l: [x for x in l if not x.startswith("A,")]; assert q(a) == q(b); pos = lambda l: [x.split(",")[1:5] for x in l if x.startswith("A,")]; assert pos(a) == pos(b) and len(pos(a)) == 4
    p.click("#menuBtn"); d.click("#menuBtn"); r = [x.evaluate("(r=>[r.x,r.y,r.width].map(Math.round))(document.querySelector('.menu:not([hidden])').getBoundingClientRect())") for x in (p, d)]; assert r[0] == r[1]; assert d.evaluate("document.documentElement.scrollWidth<=innerWidth")
    d.click("text=Aspecto"); assert d.is_visible("#mas >> text=Claro") and d.evaluate("document.documentElement.dataset.tema") == "claro"; d.click("#mas >> text=Este dispositivo"); assert d.is_visible("#settings >> text=2 documentos") and not d.is_visible("#mas")


def test_titulo_y_autor_de_un_pdf(ctx, web):
    p = abre(ctx, web, [dict(id="b-1", titulo="Nemo", autor="Puffin Puffin, Gonzalo Hidalgo", sinopsis="s", added=1), dict(id="b-2", titulo="Rio", autor="Duran Duran", sinopsis="s", added=2), dict(id="b-3", titulo="Uno", autor="Pérez,Ana", sinopsis="s", added=3)]); p.reload(); p.wait_for_function("books.length===3")
    assert p.evaluate("Object.fromEntries(books.map(b=>[b.titulo,b.autor]))") == {"Nemo": "Gonzalo Hidalgo", "Rio": "Duran Duran", "Uno": "Pérez,Ana"}
    f = lambda n, e="pdf": p.evaluate("([n,e])=>Datos.tituloDe({name:n+'.'+e,ext:e})", [n, e])
    assert f("El caso del faro - Ana María Ruiz Peña") == ["El caso del faro", "Ana María Ruiz Peña"] and f("A - B - J. R. de la Torre") == ["A - B", "J. R. de la Torre"]
    for n in ["Factura - enero 2026", "Contrato - Anexo 2", "Manual - La Caldera", "Informe-Ana Ruiz", "Acta - Final"]: assert f(n) == [n, ""]
    assert f("Nada - carmen", "epub") == ["Nada", "carmen"] and f("Nota - Ana Ruiz", "txt") == ["Nota - Ana Ruiz", ""]


def test_cambiar_titulo_y_autor_y_viaja_en_la_copia(ctx, web):
    p = digitales(ctx, web, 2); p.select_option("#order", "name"); p.click("[data-a=menu] >> nth=0"); p.click("[data-a=titulo]"); p.fill("#t-tit", "Zeta <b>"); p.fill("#t-aut", "Ana Ruiz"); p.click(".titular .main"); p.wait_for_selector("#menu h2 >> text=Zeta <b>"); p.click("#toast button"); p.wait_for_selector("#menu h2 >> text=Nemo 0")
    p.click("[data-a=titulo]"); p.fill("#t-tit", "Zeta <b>"); p.fill("#t-aut", "Ana Ruiz"); p.click(".titular .main"); p.click("#menu .top [data-a=end]"); assert p.locator(".file h3").all_inner_texts() == ["Nemo 1 - Autor", "Zeta <b>"]; p.fill("#find", "ana ruiz"); assert p.locator(".file").count() == 1
    p.goto(web + "copia.html"); j = p.evaluate("""async()=>{await Copia.relee();const {docs}=Copia.datos(),ids=new Set(docs.map(d=>d.id)),r=await Copia.crea(new Set(),ids,{vivo:()=>true,di(){}},true),T=await Copia.leeCopias([new File([r.blob||r],'c.zip')]);return T.digital.map(x=>[x.m.name,x.m.titulo||'',x.m.autor||''])}"""); assert ["Nemo 0 - Autor.txt", "Zeta <b>", "Ana Ruiz"] in j and ["Nemo 1 - Autor.txt", "", ""] in j
    p.evaluate("""async()=>{const {docs}=Copia.datos(),m=docs.find(d=>d.titulo),{titulo,autor,...a}=m;await Copia.aplica({tipo:'digital',m,x:{m:{...a,done:50,mod:Date.now()+9}}})}"""); p.goto(web + "digital/"); p.wait_for_selector("text=Zeta <b>"); assert p.is_visible("text=50 %")


@pytest.mark.parametrize("w", [375, 393])
def test_los_controles_caben_en_una_linea(ctx, web, w):
    p = abre(ctx, web, [dict(id=f"b-{i}", titulo=f"Libro {i}", autor=f"Nombre Apellido {i}", sinopsis="s", paginas=200, anio=1990, estado="leido", leidoEl="2027-01-03", added=i + 1) for i in range(4)]); p.set_viewport_size(dict(width=w, height=812)); d = digitales(ctx, web, 2, w=w)
    for x in (p, d):
        y = x.evaluate("[...document.querySelectorAll('.orden select,.orden .btn,.orden .seg')].map(e=>{const r=e.getBoundingClientRect();return Math.round(r.top+r.height/2)})"); assert len(y) == 3 and max(y) - min(y) <= 1
        assert x.evaluate("(s=>{const c=document.createElement('canvas').getContext('2d'),e=getComputedStyle(s);c.font=e.font;return c.measureText('Recientes').width<=s.clientWidth-parseFloat(e.paddingLeft)-parseFloat(e.paddingRight)})(document.querySelector('.orden select'))")
        assert x.get_by_role("button", name="Estantería").count() == 1
    p.select_option("#sort", "author"); p.click("#vShelf"); t = p.evaluate("[...document.querySelectorAll('.tramo')].map(e=>Math.round(e.getBoundingClientRect().top))"); assert t[0] == t[1] and t[2] == t[3]
    p.evaluate("ver('b-1')"); a = p.evaluate("[...document.querySelectorAll('.op-tapa>*')].map(e=>Math.round(e.getBoundingClientRect().height))"); assert len(set(a)) == 1 and p.is_visible("text=1990, 200 páginas"); p.click(".cerrar"); p.evaluate("resumen('2027')"); assert p.locator(".leidas li").count() == 4; p.click(".leidas button >> nth=0"); assert p.is_visible(".ficha-c")


def test_pagina_por_la_que_vas(ctx, web):
    p = abre(ctx, web, [dict(id="b-1", titulo="Nemo", autor="X", sinopsis="s", paginas=200, estado="leyendo", added=1)]); p.click("[data-abre=b-1]"); p.fill("#fPag", "50"); p.press("#fPag", "Enter"); p.wait_for_selector("text=de 200, el 25 %"); p.click("#edita"); p.click("#bGuarda"); p.wait_for_function("books[0].pagina===50&&document.querySelector('#velo').hidden||document.querySelector('.ficha-c')")
    p.reload(); p.wait_for_selector(".ficha .track"); assert p.is_visible(".pie >> text=25 %"); p.click("[data-abre=b-1]"); p.fill("#fPag", "200"); p.press("#fPag", "Enter"); p.wait_for_selector("#fLeido"); assert p.evaluate("[books[0].estado,books[0].pagina,books[0].leidoEl===hoyISO()]") == ["leido", None, True]
    p.click("#tostada button"); p.wait_for_selector("#fPag"); assert p.input_value("#fPag") == "50" and p.evaluate("books[0].leidoEl") == ""


def test_lecturas_con_digitales(ctx, web):
    p = digitales(ctx, web, 3); p.select_option("#order", "name")
    for i in (0, 1): p.click(f"[data-a=menu] >> nth={i}"); p.click("[data-a=leido]"); p.wait_for_selector("#m-read"); p.click("#menu .top [data-a=end]")
    q = abre(ctx, web, [dict(id="b-1", titulo="Nemo 1 - Autor", autor="Y", sinopsis="s", paginas=90, estado="leido", leidoEl=p.evaluate("Datos.hoy()"), added=1)]); q.reload(); q.wait_for_function("docs.length===3"); q.evaluate("resumen()"); assert "2 libros y 90 páginas" in q.inner_text(".grande") and q.locator(".leidas a").count() == 1
    q.click(".leidas a"); q.wait_for_selector("#menu #m-read"); q.fill("#m-read", "2024-05-06"); q.goto(web + "copia.html"); q.wait_for_function("window.Copia"); j = q.evaluate("""async()=>{await Copia.relee();const r=await Copia.crea(new Set(),new Set(Copia.datos().docs.map(d=>d.id)),{vivo:()=>true,di(){}},true),T=await Copia.leeCopias([new File([r.blob],'c.zip')]);return T.digital.map(x=>x.m.leidoEl||'').sort()}"""); assert j[0] == "" and j[1] == "2024-05-06"
    p.reload(); p.wait_for_selector(".file"); p.click("[data-a=menu] >> text=Nemo 0"); p.click("[data-a=sinleer]"); p.wait_for_selector("#m-read", state="detached")


TIRA = """([s,d,pasos])=>{const e=document.querySelector(s),r=e.getBoundingClientRect(),x=r.x+20,y=r.y+10,T=(k,v)=>{const t=new Touch({identifier:1,target:e,clientX:x,clientY:v});e.dispatchEvent(new TouchEvent(k,{bubbles:true,cancelable:true,touches:k==='touchend'?[]:[t],changedTouches:[t]}))};T('touchstart',y);for(let i=1;i<=pasos;i++)T('touchmove',y+d*i/pasos);T('touchend',y+d)}"""


def test_cerrar_deslizando(ctx, web):
    p = abre(ctx, web, [dict(id="b-1", titulo="Nemo", autor="X", sinopsis="Larga. " * 400, added=1)]); p.set_viewport_size(dict(width=390, height=700)); ab = lambda: p.evaluate("!document.querySelector('#velo').hidden")
    p.click("[data-abre=b-1]"); p.evaluate(TIRA, [".ficha-c h2", -200, 5]); assert ab(); p.evaluate("document.querySelector('#velo').scrollTop=300"); p.evaluate(TIRA, [".ficha-c h2", 200, 5]); assert ab(); p.evaluate("document.querySelector('#velo').scrollTop=0"); p.evaluate(TIRA, [".ficha-c h2", 200, 5]); assert not ab()
    p.click("[data-abre=b-1]"); p.click("#edita"); p.fill("#f_titulo", "Otro"); p.once("dialog", lambda d: d.dismiss()); p.evaluate(TIRA, [".hoja-c h2", 200, 5]); assert ab() and p.input_value("#f_titulo") == "Otro"; p.wait_for_function("!document.querySelector('#hoja').style.transform")
    d = digitales(ctx, web, 2); d.click("[data-a=menu] >> nth=0"); d.evaluate(TIRA, ["#menu h2", 200, 5]); assert not d.is_visible("#menu"); d.click("[data-a=menu] >> nth=0"); assert d.is_visible("#menu") and not d.evaluate("document.querySelector('#menu').style.transform")


def test_la_portada_se_cambia_igual_en_digitales(ctx, web):
    p = digitales(ctx, web, 2); p.click("[data-a=menu] >> nth=0"); assert p.locator(".op-tapa button").all_inner_texts() == ["Poner foto", "Buscar portada"]
    with p.expect_file_chooser() as c: p.click("[data-a=tapa]")
    c.value.set_files(img("blue", t=(200, 300))); p.click(".rec .si"); p.wait_for_selector("text=Portada cambiada"); p.click("[data-a=menu] >> nth=0"); assert p.locator(".op-tapa button").all_inner_texts() == ["Cambiar foto", "Recortar", "Buscar portada"] and p.is_visible("text=Volver a la portada original")
    p.click("[data-a=recorta]"); p.click(".rec .si"); p.wait_for_selector("text=Portada cambiada"); assert p.locator(".file .tapa img").count() == 1


def test_la_franja_del_reloj_sigue_al_lector(ctx, web):
    p = digitales(ctx, web, 2); que = lambda: p.evaluate("[document.querySelector('meta[name=theme-color]').content,document.documentElement.style.backgroundColor]"); p.click(".leer >> nth=0"); p.wait_for_selector(".rtext"); fondo = p.evaluate("getComputedStyle(document.querySelector('#reader')).backgroundColor"); assert que() == [fondo, fondo]
    p.click("[data-r=flip]"); otro = p.evaluate("getComputedStyle(document.querySelector('#reader')).backgroundColor"); assert otro != fondo and que() == [otro, otro]; p.click("[data-r=close]"); p.wait_for_selector("#reader", state="hidden"); assert que() == ["#1f3547", ""] and p.is_visible("header h1")


def test_leer_sin_barras(ctx, web):
    p = digitales(ctx, web, 2); bar = lambda: p.is_visible(".rbot"); alto = lambda: p.evaluate("document.querySelector('.rwin').clientHeight"); c = lambda: p.mouse.click(195, 350); p.click(".leer >> nth=0"); p.wait_for_selector(".rtext"); a = alto(); assert bar()
    p.click("[data-r=look]"); p.click("[data-k=bars][data-v=tap]"); p.wait_for_selector("text=Toca el centro"); assert not bar() and not p.is_visible(".rsheet"); p.wait_for_timeout(200); b = alto(); assert b > a + 40
    c(); assert bar(); p.wait_for_timeout(200); assert alto() == b; c(); assert not bar(); c(); p.mouse.click(370, 350); assert not bar(); p.keyboard.press("Tab"); assert bar(); p.click("[data-r=close]")
    p.reload(); p.click(".leer >> nth=0"); p.wait_for_selector(".rtext"); assert bar(); p.keyboard.press("ArrowRight"); assert not bar(); c(); p.click("[data-r=look]"); p.click("[data-k=bars][data-v=always]"); assert bar(); p.wait_for_timeout(200); assert abs(alto() - a) <= 2


def test_con_el_dedo_el_centro_oculta_las_barras(ctx, web):
    t = ctx.browser.new_context(has_touch=True, is_mobile=True, viewport=dict(width=390, height=800), service_workers="block")
    try:
        p = digitales(t, web, 2); p.tap(".leer >> nth=0"); p.wait_for_selector(".rtext"); p.touchscreen.tap(195, 350); p.wait_for_selector(".rbot", state="hidden"); p.tap("text=Dejarlas fijas"); p.wait_for_selector(".rbot"); p.touchscreen.tap(195, 350); p.touchscreen.tap(195, 350); p.wait_for_selector(".rbot")
    finally: t.close()


def test_boton_de_ocultar_barras_y_colores(ctx, web):
    p = digitales(ctx, web, 2); fondo = lambda s: p.evaluate("s=>getComputedStyle(document.querySelector(s)).backgroundColor", s); a = fondo(".leer"); p.click(".leer >> nth=0"); p.wait_for_selector(".rhint >> text=Ocultar o ver las barras"); p.click("[data-r=solo]"); assert not p.is_visible(".rbot") and not p.is_visible(".rhint")
    p.mouse.click(370, 350); p.wait_for_timeout(300); p.mouse.click(195, 350); assert p.inner_text(".solo") == "Dejar fijas"; p.click(".solo"); assert p.is_visible(".rbot") and p.inner_text(".solo") == "Ocultar barras"; assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    p.click("[data-r=close]"); p.wait_for_selector(".leer.sigue-l"); assert fondo(".leer.sigue-l") != a and fondo(".leer:not(.sigue-l)") == a; p.click(".leer.sigue-l"); p.wait_for_selector(".rtext"); assert not p.is_visible(".rhint")


def test_exportar_e_importar_desde_la_cabecera(ctx, web, nav, tmp_path):
    p = abre(ctx, web, [dict(id="b-1", titulo="Nemo", autor="X", sinopsis="s", added=1), dict(id="b-2", titulo="Rayo", autor="Y", sinopsis="s", added=2)]); p.click("#copiaBtn"); p.click("[data-copia=todo]"); p.wait_for_selector("text=Copia lista")
    with p.expect_download() as d: p.click("#guarda")
    f = str(tmp_path / "todo.zip"); d.value.save_as(f); p.wait_for_selector("text=En el otro dispositivo")
    c, q = otro(nav, web); q.goto(web); q.click("#copiaBtn")
    with q.expect_file_chooser() as e: q.click("[data-copia=trae]")
    e.value.set_files(f); q.wait_for_selector("#va"); assert q.inner_text("#va") == "Importar 2"; va(q)
    q.goto(web + "digital/"); q.click("#copiaBtn")
    with q.expect_file_chooser() as e: q.click("[data-copia=trae]")
    e.value.set_files(f); q.wait_for_selector("text=Ya lo tienes todo igual"); assert q.is_disabled("#va"); c.close()


def test_una_duda_no_se_salta(ctx, web, tmp_path):
    p = abre(ctx, web, [dict(id="b-1", titulo="Nemo", autor="X", sinopsis="s", added=1)]); f = json_ia(tmp_path / "x.json", dict(titulo="Nemo", autor="X", editorial="E"), *[dict(titulo=f"Libro {i}", autor="Z") for i in range(10)])
    importa(p, f, web); assert p.locator("[data-que]").count() == 1 and not p.is_visible("text=Libro 3"); p.click("[data-pliega=Nuevos]"); assert p.is_visible("text=Libro 3"); p.click("#va"); p.wait_for_selector("text=Antes de importar, dime"); assert len(datos(p)["libros"]) == 1
    p.select_option("[data-que]", "no"); assert p.inner_text("#va") == "Importar 10"; va(p); assert len(datos(p)["libros"]) == 11


def test_documentos_repetidos_con_otro_nombre(ctx, web, nav, tmp_path):
    def sube(pg, l): pg.goto(web + "digital/"); pg.set_input_files("#pick", [dict(name=n, mimeType="text/plain", buffer=b) for n, b in l]); pg.wait_for_function(f"document.querySelectorAll('.file').length==={len(l)}")
    A, B, C = b"Uno. " * 900, b"Dos. " * 900, b"Tres. " * 700; p = ctx.new_page(); sube(p, [("Faro.txt", A), ("Mar.txt", B), ("Sol.txt", C)]); p.goto(web + "copia.html?todo"); p.wait_for_selector("text=Copia lista")
    with p.expect_download() as d: p.click("#guarda")
    f = str(tmp_path / "d.zip"); d.value.save_as(f); c, q = otro(nav, web); sube(q, [("Faro renombrado.txt", A), ("Mar.txt", B + b"mas")]); importa(q, f, web)
    assert q.locator("[data-que]").count() == 1 and q.is_visible("text=pero el fichero no es igual"); q.select_option("[data-que]", "no"); assert q.inner_text("#va") == "Importar 1"; va(q); assert sorted(x["name"] for x in datos(q)["docs"]) == ["Faro renombrado.txt", "Mar.txt", "Sol.txt"]
    importa(q, f, web); q.select_option("[data-que]", "nueva"); va(q); assert len(datos(q)["docs"]) == 4; c.close()
