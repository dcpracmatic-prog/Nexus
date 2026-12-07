# NEXUS — BASE V1

**Línea de producto:** base oficial (platform) — creación gobernada + exit gate. Ver [`docs/BASE_V1.md`](docs/BASE_V1.md).

Plataforma de **creación computacional gobernada**. Una persona —con o sin conocimientos de programación— puede construir aplicaciones, sistemas o artefactos digitales de forma libre y no lineal, conservando el control sobre lo creado y sobre las condiciones bajo las cuales algo puede salir al exterior.

**Producto (UI):** módulos funcionales **Crear / Analizar / Experimentar / Recursos / Management / Render**, más **Ajustes** y el **Exit Gate**. El respaldo cifrado `.nexus.pkg` es legado de la base actual y queda fuera de la nueva dirección de producto; su retirada funcional será parte de la migración posterior.

NEXUS no sustituye GitHub, Google Workspace, AWS ni otros ecosistemas: actúa como **capa de ingeniería** sobre ellos. La IA interpreta, informa, organiza y propone; la autoridad sobre intención, alcance, conexión, transformación y salida permanece en el usuario.

> Construye con IA sin perder el control de lo que construiste.

## Cómo ejecutar

Requisitos: Node.js.

```bash
npm install
npm run dev
```

La app arranca en modo invitado local. Firebase/Google es opcional.

Para producción local:

```bash
npm run build
npm start
```

## Validación de ingeniería

```bash
npm run lint
npm run build
npm run test:runtime
npm run test:reactive
npm run test:validation
```

El **Validation Core V1** define un protocolo independiente del solver para registrar obligaciones, alcance, resultados tri-valentes, contraejemplos, supuestos y procedencia. El Exit Gate puede exigir un informe formal atestado antes de marcar una salida como READY.

**Límite de esta primera entrega:** todavía no ejecuta Z3, CBMC ni código de usuario. El endpoint `/api/validation/capabilities` expone explícitamente que la ejecución y la verificación de atestaciones aún no están conectadas. No se presenta el agregador como sandbox ni como prueba de corrección universal. Consulta [`docs/VALIDATION_CORE_V1.md`](docs/VALIDATION_CORE_V1.md).

## Arquitectura objetivo

NEXUS se organiza como plano de control y una malla de ejecución: Local Runner, servicios cloud como Render, workers especializados y proveedores LLM intercambiables. Los modelos generan y revisan propuestas; los validadores independientes producen evidencia. CSG se reserva para autoría, integridad y procedencia del trabajo, no para sustituir el verificador.

## Documentación canónica

| Documento | Contenido |
|---|---|
| [`docs/ACTA_CONCEPTO_NEXUS.md`](docs/ACTA_CONCEPTO_NEXUS.md) | Naturaleza del sistema y principio rector |
| [`docs/FUNDAMENTALES.md`](docs/FUNDAMENTALES.md) | Autoridad, evidencia, constitución y promoción |
| [`docs/VISION_NEXUS.md`](docs/VISION_NEXUS.md) | Visión de producto y capa de ingeniería |
| [`docs/OPERATIVE_V1.md`](docs/OPERATIVE_V1.md) | Corte operativo y límites |
| [`docs/SANDBOX_V1.md`](docs/SANDBOX_V1.md) | Sandbox efímero actual y sus límites |
| [`docs/VALIDATION_CORE_V1.md`](docs/VALIDATION_CORE_V1.md) | Protocolo de evidencia y criterios de validación |

## Regla operativa

`LLM propone → NEXUS orquesta → runner ejecuta → validadores producen evidencia → CSG atesta procedencia → Exit Gate decide → usuario autoriza promoción`.

La evidencia no debe confundirse con una declaración del usuario, la salida de un LLM o una respuesta de un worker no autenticado.

## Licencia

Ver [`LICENSE`](LICENSE).
