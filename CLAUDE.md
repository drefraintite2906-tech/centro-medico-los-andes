# Centro Médico Los Andes — Instrucciones para Claude

## Videos: usar primero `estudio-video/`
Para **cualquier video** de Centro Médico Los Andes (redes sociales, institucional, campañas, reels, anuncios, sala de espera, etc.), el proyecto principal es **`estudio-video/`**:

1. Leer y seguir `estudio-video/CLAUDE.md` (reglas del estudio, flujo obligatorio, marca y controles de calidad).
2. Consultar `estudio-video/README.md` (pipeline Remotion + FFmpeg, proveedores de IA, seguridad).
3. Ejecutar los comandos desde esa carpeta (`cd estudio-video && npm install && npm test`); tiene su propio `package.json`, separado del sitio web.

Excepción: el video "Modo TV" de la sala de espera generado desde el sitio (`/tv/`, `npm run video:tv`) sigue el skill `.claude/skills/video-sala-espera`; aun así aplican las reglas de `estudio-video/CLAUDE.md` (nada inventado, revisión médica, consentimiento, QC).

## Sitio web
El resto del repositorio es el sitio web (Eleventy + Decap CMS). Ver `README.md` y el skill `.claude/skills/sitio-web-clinica`.
