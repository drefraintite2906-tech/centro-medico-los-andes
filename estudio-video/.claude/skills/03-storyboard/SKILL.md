---
name: 03-storyboard
description: Convertir el guion aprobado en un storyboard escena por escena (projects/<id>/storyboard.md + scenes[] en project.json) para videos de Centro Médico Los Andes.
---
# Storyboard

Por cada escena definir: id, tipo (`logo`, `title`, `bullets`, `media`, `cta`), duración, texto en pantalla, locución y asset.
- Escribir la tabla en `projects/<id>/storyboard.md` (ver la demo como plantilla) y las mismas escenas en `project.json`.
- La suma de duraciones debe coincidir con `targetDurationSec` (±1 s).
- Abrir con el logo oficial y cerrar con CTA + contacto + lema (escena `cta`).
- Máximo 6 viñetas por escena; textos legibles en celular.
- Para revisar visualmente: `npm run remotion:studio` o un render `--draft` y los cuadros de `output/<id>-borrador-qc/`.
