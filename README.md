# NEXUS — BASE V1

**Línea de producto:** base oficial (platform) — creación gobernada + exit gate. Ver [`docs/BASE_V1.md`](docs/BASE_V1.md).

Plataforma de **ingeniería computacional asistida y gobernada**. Una persona puede construir aplicaciones, sistemas o artefactos digitales con ayuda de IA, herramientas de desarrollo y ejecución distribuida, conservando autoridad sobre intención, alcance, conexiones y publicación.

**Producto (UI):** módulos Crear / Analizar / Experimentar / Recursos / Management / Render / Workbench, Ajustes y Exit Gate. El formato cifrado propietario `.nexus.pkg` fue retirado; los artefactos se gestionan como archivos y recursos normales. La retirada no elimina HTTPS/TLS ni la protección de credenciales y secretos.

NEXUS no sustituye GitHub, AWS, Google Workspace ni otros ecosistemas: actúa como plano de control y coordinación sobre ellos. La IA propone; los runners ejecutan; los validadores independientes producen evidencia; CSG acredita autoría, integridad y procedencia; el usuario conserva la decisión de promoción.

## Cómo ejecutar

Requisitos: Node.js.

```bash
npm install
npm run dev
```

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
npm run test:integrations
python -m unittest discover -s tests -t . -p 'test_integrations.py' -v
```

El **Validation Core V1** define un protocolo de evidencia independiente del solver: obligaciones, alcance, resultados tri-valentes, contraejemplos, supuestos y procedencia. El Exit Gate puede exigir un informe formal atestado antes de marcar una salida como READY.

**Límite de esta entrega:** aún no ejecuta Z3, CBMC ni código de usuario. El endpoint `/api/validation/capabilities` indica que la ejecución y la verificación criptográfica de atestaciones no están conectadas. No se presenta el agregador como sandbox ni como prueba de corrección universal. Consulta [`docs/VALIDATION_CORE_V1.md`](docs/VALIDATION_CORE_V1.md) y [`docs/INTEGRATION_ARCHITECTURE_V1.md`](docs/INTEGRATION_ARCHITECTURE_V1.md).

## Arquitectura objetivo

NEXUS se organiza como plano de control y una malla de ejecución: Local Runner, servicios cloud como Render, workers especializados y proveedores LLM intercambiables. Terminal y Jupyter se conectarán mediante runners controlados, no exponiendo shells o kernels al público. CSG queda limitado a autoría, integridad y procedencia del trabajo; no sustituye a los validadores técnicos.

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

`LLM propone → NEXUS planifica → runner ejecuta → validadores producen evidencia → CSG atesta procedencia → Exit Gate evalúa → usuario autoriza promoción`.

La declaración de un usuario, la salida de un LLM o una respuesta de un worker no autenticado no equivalen a evidencia verificada.

## Licencia

Ver [`LICENSE`](LICENSE).
