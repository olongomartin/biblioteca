# Cómo se trabaja aquí

- Tres páginas con el mismo almacén: `index.html` (papel, con `lote.js`), `digital/` (antes el repositorio `visor-ficheros`) y `copia.html` (importar y exportar, `copia.js`). Lo común está en `datos.js`; los estilos, en `estilo.css` y `digital/union.css`.
- Antes de subir: `pytest -q tests`. Sube `VERSION` en `index.html` en cada cambio visible. Un fichero nuevo se añade a la lista de `sw.js`.
- GitHub Pages publica `main` tal cual: un push llega a los usuarios.
- El repositorio es público: ni libros de nadie, ni portadas, ni nombres reales.
- **Datos:** IndexedDB `biblioteca` (`libros`, `fotos`) y `visor` (`meta`, `data`). Esos nombres no se cambian. En papel se escribe con `guarda()` y `borra()`. Un campo nuevo necesita su valor por defecto en `normaliza()`; si falta en una copia, se queda en blanco.
- **Copias, lo más importante (Oscar, 01/01/2027):** siempre tienen que entrar el JSON de la versión 1 (lista con la portada incrustada; hay gente usándola), los zip del visor antiguo y los de ahora. Hay una prueba de cada uno: no las quites.
- Al importar no se borra nada. Se enseña antes qué trae. Gana `mod`, la fecha del último cambio; lo eliminado aquí sale sin marcar.
- Un documento se reconoce por nombre y tamaño; un libro, por `id`, luego ISBN, luego título y autor.
- **IA sin conexión directa:** `lote.js` prepara láminas numeradas e instrucciones, y casa la respuesta pegada por el campo `foto`. La app no llama a ninguna IA ni lleva claves.
- `biblioteca_v1` (localStorage) es la versión 1: se lee una vez y no se borra.
- El dominio `olongomartin.github.io` se comparte con otras apps: claves y cachés nuevas empiezan por `biblioteca`.
- Escapa con `esc()` todo lo que venga de la persona, de una copia, de una IA o de internet.
- El iPhone no trae lector de códigos para la web: el de `leeImagen()` es propio.
