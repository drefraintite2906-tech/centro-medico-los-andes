---
name: 05-validacion-medica
description: Verificar afirmaciones, contenido médico, datos de contacto, precios y fechas de un video de la clínica antes del render final.
---
# Validación de contenido y médica

1. `npm run validate -- projects/<id>/project.json` (modo final) y leer advertencias de frases de riesgo y precios.
2. Contrastar cada dato (teléfono, horario, dirección, servicio, precio, fecha de promoción) con su `source`; si no hay fuente aprobada, preguntar.
3. Contenido de salud: debe revisarlo un médico de la clínica. Registrar en `approvals.medicalReview` quién revisó y la fecha. Si se necesita respaldo bibliográfico, usar fuentes primarias (guías, PubMed) y citarlas en `notes`.
4. Nunca mostrar expedientes, pantallas con datos de pacientes, etiquetas de muestras ni documentos clínicos identificables.
