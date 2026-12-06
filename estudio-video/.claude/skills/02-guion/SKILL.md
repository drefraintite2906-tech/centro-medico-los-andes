---
name: 02-guion
description: Escribir el guion (locución y textos en pantalla) de un video de Centro Médico Los Andes con el tono de marca y sin afirmaciones médicas no verificadas.
---
# Guion

- Tono: cálido, humano, profesional, trato de "tú", español de Panamá. Lema aprobado: "Tu Salud es Primero".
- Ritmo: 2,2–2,8 palabras por segundo de locución; textos en pantalla de máximo ~8 palabras por línea.
- Estructura recomendada: gancho (0–3 s) → mensaje → prueba concreta (servicio real) → CTA.
- Prohibido: prometer curas o resultados, "garantizado", "el mejor", "100 %", testimonios no reales, precios no aprobados.
- Si el guion da información de salud, marcar las escenas con `"medicalContent": true` (exige revisión médica).
- Escribir la locución en `scenes[].voiceover` y los textos en `heading`/`body`/`bullets`/`caption`.
- Presentar el guion al usuario y esperar aprobación antes de pasar al storyboard (skill 06).
