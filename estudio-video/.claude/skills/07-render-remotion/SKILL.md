---
name: 07-render-remotion
description: Renderizar el MP4 con el pipeline Remotion del estudio (npm run render) en modo borrador o final.
---
# Render

Desde `estudio-video/`:
```bash
npm install            # primera vez
npm test
npm run render -- projects/<id>/project.json --draft   # borrador con marca de agua
npm run render -- projects/<id>/project.json           # final: falla si falta una aprobación o hay marcadores
```
- Salida: `output/<id>[-borrador].mp4`, reporte `output/<id>[-borrador].report.json` y cuadros de QC en `output/<id>[-borrador]-qc/`.
- Navegador: `REMOTION_BROWSER_EXECUTABLE` o `/opt/pw-browsers/chromium_headless_shell` si existe.
- Composición: `src/remotion/` (escenas en `scenes/`). Tipografías locales (Montserrat, Poppins, Open Sans). Colores en `src/config/brand.ts`.
- Para un tipo de escena nuevo: agregarlo a `sceneSchema` (src/core/schema.ts), al plan y a `CmlaVideo.tsx`, con prueba en `tests/`.
- H.264, yuv420p, CRF 18, PNG por cuadro y espacio de color BT.709 (no cambiar: evita el rango "yuvj").
