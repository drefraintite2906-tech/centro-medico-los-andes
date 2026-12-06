---
name: 08-control-calidad
description: Ejecutar y revisar el control de calidad del video renderizado (técnico y editorial) antes de entregar.
---
# Control de calidad

Técnico (automático al renderizar, ver `report.json`): archivo existe y no está vacío, resolución, fps, H.264/yuv420p, duración, audio presente o ausencia justificada, un cuadro por escena.

Editorial (manual, mirando los PNG de `output/<id>-qc/` y el MP4):
- Ortografía y tildes de todos los textos.
- Logo oficial intacto, legible y con espacio libre.
- CTA y datos de contacto correctos y aprobados.
- Texto dentro de zona segura (9:16: nada importante en el 20 % inferior ni en el 12 % superior).
- Contraste suficiente; subtítulos sincronizados si hay locución.
- Sin marcadores en el render final.
Reportar cada verificación como aprobada/fallida; no declarar "listo" sin haber visto los cuadros.
