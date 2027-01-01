# Cómo se trabaja aquí

- Todo está en `index.html`. Antes de subir: `pytest -q tests`. Sube `VERSION` en cada cambio visible.
- GitHub Pages publica `main` tal cual: un push llega a los usuarios.
- El repositorio es público: ni libros, ni portadas, ni nombres reales.
- **Datos:** IndexedDB `biblioteca` (`libros` y `fotos`). Se escribe solo con `guarda()` y `borra()`. Un campo nuevo necesita su valor por defecto en `normaliza()`. Las copias son una lista JSON con la portada incrustada: las antiguas deben seguir entrando.
- `biblioteca_v1` (localStorage) es la versión 1: se lee una vez y no se borra.
- El dominio `olongomartin.github.io` se comparte con otras apps: claves y cachés empiezan siempre por `biblioteca`.
- Escapa con `esc()` todo lo que venga de la persona, de una copia o de internet.
- El iPhone no trae lector de códigos para la web: el de `leeImagen()` es propio.
