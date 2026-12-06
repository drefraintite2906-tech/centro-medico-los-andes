---
name: 09-proveedores-ia
description: Conectar un proveedor de video, voz o avatar con IA al estudio, respetando consentimiento, licencias y sin exponer claves.
---
# Proveedores de IA

Estado actual: ninguno conectado (`src/providers/stubs.ts` lanza `ProviderNotConfiguredError`).
1. El usuario elige el proveedor; revisar su documentación vigente, precios, uso comercial y política de consentimiento.
2. Claves solo en `.env` (copiar `.env.example`); nunca en el código, el chat ni el repositorio.
3. Implementar el adaptador según `src/providers/provider-contract.ts` y agregar pruebas con HTTP simulado.
4. Guardar lo generado en `projects/<id>/assets/`, cambiar el asset a `existing` y registrar `source`, `license` y `generation` (proveedor, modelo, fecha, prompt).
5. Prohibido: clonar la voz o el rostro de una persona real sin permiso escrito; médicos o pacientes sintéticos que parezcan reales; testimonios sintéticos.
Un render exitoso no prueba que hubo generación con IA: el reporte lo registra por separado (`stages.aiGeneration`).
