---
name: 06-aprobaciones
description: Gestionar las aprobaciones humanas (guion, storyboard, revisión médica, consentimiento, corte final) que exige el estudio antes de publicar.
---
# Aprobaciones

Orden: guion → storyboard → (revisión médica si aplica) → consentimiento/licencias → render final → corte final.
- Solo el usuario aprueba. Al recibir la aprobación explícita, actualizar `approvals.<gate>` con `approved: true`, `by`, `date` (AAAA-MM-DD) y `notes`.
- Mientras falte alguna aprobación, solo se renderiza con `--draft` (marca de agua "BORRADOR · NO PUBLICAR", archivo `output/<id>-borrador.mp4`).
- `finalCut` se aprueba después de que el usuario vea el MP4 final.
