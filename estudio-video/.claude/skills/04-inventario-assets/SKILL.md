---
name: 04-inventario-assets
description: Separar los assets que existen de los que faltan o deben generarse, y registrarlos en asset-manifest.json con origen, licencia y consentimiento.
---
# Inventario de assets

Cada asset de `projects/<id>/asset-manifest.json` tiene `status`:
- `existing`: el archivo está en `projects/<id>/assets/`, no está vacío y tiene `license` o `consent` documentado.
- `placeholder`: falta grabarlo u obtenerlo. Se dibuja un marcador rojo "MARCADOR DE POSICIÓN".
- `prompt`: debe generarse con IA; incluir `prompt`. Se dibuja como marcador hasta que exista el archivo.

Reglas:
- Nunca marcar `existing` un archivo que no esté presente y revisado (ver el archivo, no solo el nombre).
- Preferir fotos y videos reales de la clínica; no presentar imágenes generadas como fotos reales del local o del personal.
- Logo: solo `assets/logos/logo-cmla.jpg` (ver `assets/logos/README.md`). Nunca recrearlo.
- Música/fuentes/imágenes: solo con licencia comprobable; anotar la licencia.
