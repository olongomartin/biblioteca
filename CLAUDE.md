# Cómo se trabaja aquí

- Tres páginas con el mismo almacén: `index.html` (papel, con `lote.js`), `digital/` (antes el repositorio `visor-ficheros`) y `copia.html` (importar y exportar, `copia.js`). Lo común está en `datos.js`; los estilos, en `estilo.css` y `digital/union.css`.
- Antes de subir: `pytest -q tests`. Sube `VERSION` en `index.html` en cada cambio visible. Un fichero nuevo se añade a la lista de `sw.js`.
- GitHub Pages publica `main` tal cual: un push llega a los usuarios.
- El repositorio es público: ni libros de nadie, ni portadas, ni nombres reales.
- **Datos:** IndexedDB `biblioteca` (`libros`, `fotos`) y `visor` (`meta`, `data`). Esos nombres no se cambian. En papel se escribe con `guarda()` y `borra()`. Un campo nuevo necesita su valor por defecto en `normaliza()`; si falta en una copia, se queda en blanco.
- **Copias, lo más importante (Oscar, 01/01/2027):** siempre tienen que entrar el JSON de la versión 1 (lista con la portada incrustada; hay gente usándola), los zip del visor antiguo y los de ahora. Hay una prueba de cada uno: no las quites.
- Al importar no se borra nada. Se enseña antes qué trae. Gana `mod`, la fecha del último cambio; lo eliminado aquí sale sin marcar.
- Un documento se reconoce por nombre y tamaño; un libro, por `id`, luego ISBN, luego título y autor.
- **Al importar, los repetidos** (`junta()` y `compara()` en `copia.js`): primero se unen los que se repiten entre los archivos abiertos y luego se comparan con lo que hay. Lo que viene de una IA no trae fecha: solo añade libros o rellena huecos, nunca pisa. Un parecido dudoso sale sin marcar. Dos ejemplares con `id` distinto en una misma copia se respetan.
- **Incremental o total:** por defecto, incremental. Total (deja el dispositivo igual que la copia y borra lo que sobra) solo se ofrece con una copia completa (`todo`) o con el JSON de la versión 1; borra al final y solo si lo demás ha entrado bien.
- **Plantilla para la IA** (`creaPlantilla()`): si cambias los campos de un libro, cambia también su `formato`.
- **Datos por ISBN** (`consulta()`): Open Library, Inventaire y, si falta título o autor, Citoid de Wikipedia. Google Books solo con la clave de cada persona, guardada en su dispositivo (`P.google`); nunca en el código, las copias ni el chat. Muchos libros españoles salen sin autor o no salen.
- **IA sin conexión directa:** `lote.js` prepara láminas numeradas e instrucciones, y casa la respuesta pegada por el campo `foto`. La app no llama a ninguna IA ni lleva claves.
- `biblioteca_v1` (localStorage) es la versión 1: se lee una vez y no se borra.
- El dominio `olongomartin.github.io` se comparte con otras apps: claves y cachés nuevas empiezan por `biblioteca`.
- Escapa con `esc()` todo lo que venga de la persona, de una copia, de una IA o de internet.
- El iPhone no trae lector de códigos para la web: el de `leeImagen()` es propio.
