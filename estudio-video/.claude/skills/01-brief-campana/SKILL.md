---
name: 01-brief-campana
description: Abrir un nuevo video de Centro Médico Los Andes: crear projects/<id>/project.json y confirmar objetivo, audiencia, plataforma, formato, duración, idioma, CTA y datos de marca aprobados. Usar al inicio de cualquier video, reel, anuncio o pieza audiovisual de la clínica.
---
# Brief de campaña

1. Copiar la demo: `cp -r projects/demo projects/<id>` (id en minúsculas con guiones) y borrar sus escenas de ejemplo.
2. Confirmar con el usuario, y escribir en `project.json`: `objective`, `audience`, `platform`, `aspectRatio` (9:16 Reels/TikTok/Historias, 1:1 o 4:5 feed, 16:9 YouTube/TV), `fps`, `targetDurationSec`, `language` (es-PA), `cta`.
3. Datos de contacto (`contact.*`): cada uno con `value`, `source` y `approved`. Se pueden proponer desde `../src/_data/clinica.json` del sitio, pero quedan `approved: false` hasta que la clínica los confirme para esta campaña.
4. Todas las `approvals` empiezan en `false`. Nunca marcarlas sin confirmación explícita del usuario (registrar `by` y `date`).
5. Correr `npm run validate -- projects/<id>/project.json --draft`.

No inventar precios, promociones, horarios, personal ni acreditaciones: si el usuario no los da, preguntarlos.
