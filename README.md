# Mi biblioteca

Catálogo personal de libros para móvil y ordenador. Un solo HTML, sin dependencias ni compilación.

- **App:** https://olongomartin.github.io/biblioteca/
- **Sin conexión:** `sw.js` guarda la última versión. Con red se abre siempre la nueva; sin red, la copia del dispositivo. Solo hace falta conexión para buscar los datos de un libro por su ISBN (Google Books y Open Library).
- **Los libros no están aquí.** Viven en el navegador de cada dispositivo (IndexedDB). Se pasan de uno a otro con *Guardar copia* e *Importar libros*.
- **Pruebas:** `pytest -q tests`
