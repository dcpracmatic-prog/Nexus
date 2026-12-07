# NEXUS — Integración de Workbench, CVCC y verificación formal V1

## Decisión de arquitectura

NEXUS mantiene el plano de control y gobierna herramientas externas. El Workbench, los adaptadores y los validadores no adquieren autoridad de publicación ni convierten una respuesta de LLM en evidencia.

| Origen | Se conserva | Se excluye o aplaza |
|---|---|---|
| NEXUS | Exit Gate, autoridad del usuario, recursos, conexiones explícitas, Validation Core y registro de capacidades | No se convierte el proceso web en un ejecutor público |
| NeXus-code | Patrón de Workbench, edición de archivos, autoría de notebooks, ciclo Understand → Plan → Implement → Execute → Observe → Validate → Repair → Attest → Promote | No se copia su servidor de ejecución, su terminal ni su firma CSG efímera |
| Google-Q-cvcc | AUTO_MVP, optimización adaptativa, túnel MORPH, filtros de integridad, puertas de promoción, ejecución VQCC y auditoría del submission | No se copia el paquete ni se carga en el proceso web; se instala separadamente en el Local Runner |
| verificacion_formal | Exhaustión sobre dominios declarados, Z3, CBMC, estados de contraejemplo y no resuelto, certificados y límites de confianza | No se importa su código al proceso TypeScript ni se considera atestada la salida local |

## Workbench actual

El componente EngineeringWorkbench agrega:

- Explorador y editor sobre los recursos NEXUS.
- Creación local de archivos de trabajo y guardado explícito.
- Autoría de celdas Python/Markdown y exportación .ipynb.
- Visualización del flujo de ingeniería.
- Panel de capacidades de Local Runner, CVCC, verificación formal y CSG.
- Superficie de terminal que permanece deshabilitada hasta que exista una conexión de ejecución confiable.

El panel sólo refleja configuración detectada. Una variable de entorno presente no demuestra que exista un runner en línea, autenticado o aislado.

## Adaptador Google-Q-CVCC

El archivo integrations/google_q_cvcc/adapter.py es un puente de protocolo para una instalación separada de auto-mvp.

Operaciones permitidas:
- evaluate_candidate
- apply_morph_tunnel
- decode_json_config
- check_integrity
- promotion_gate
- run_orchestrator
- run_vqcc_chain
- validate_submission

El adaptador no acepta comandos, código Python arbitrario ni rutas absolutas enviadas por el usuario. Las rutas de artefactos se resuelven dentro de NEXUS_WORKSPACE_ROOT. La ejecución de orquestadores conserva sus salidas bajo .nexus/cvcc-runs/<run_id> dentro de ese workspace.

El paquete upstream conserva su propia licencia Apache-2.0 y debe instalarse separadamente en el entorno Local Runner. NEXUS no copia ni relicencia su código.

## Adaptador de verificación formal

El archivo integrations/formal/runner.py permite ejecutar, en el Local Runner, sólo estos scripts fijos del checkout verificacion_formal:

- obligations/run_z3.sh
- obligations/run_cbmc.sh

Los resultados se clasifican así:

| Salida del adaptador | Significado |
|---|---|
| PROVEN | Todas las obligaciones que el script informó quedaron probadas |
| REFUTED | Existe al menos una obligación con contraejemplo |
| UNRESOLVED | Timeout, error del solver o alguna obligación no resuelta |
| NOT_RUN | No hay resultado interpretable |

El resultado declara origin=LOCAL_RUNNER y attested=false. Además, el alcance del checkout verificado se devuelve explícitamente: ejecutar las obligaciones del repositorio no significa que se haya comprobado automáticamente un artefacto arbitrario del workspace.

Para producir evidencia apta para Validation Core todavía falta:
1. Un manifiesto de obligaciones ligado al artefacto y su SHA-256.
2. Un runner autenticado y con límites de recursos.
3. Un verificador CSG persistente del lado servidor.
4. La conversión validada de cada obligación a ProofEvidence, sin aceptar flags del navegador.

## Configuración por entorno

El proceso web consulta NEXUS_CVCC_HOME, NEXUS_FORMAL_HOME y NEXUS_LOCAL_RUNNER_TOKEN sólo para mostrar configuración declarada. Esas variables en Render no se comparten automáticamente con un ordenador del usuario ni crean una sesión de runner.

En el host Local Runner se configura por separado:
- NEXUS_CVCC_HOME: raíz del checkout Google-Q-cvcc, si se usa desde el repositorio.
- NEXUS_FORMAL_HOME: raíz del checkout verificacion_formal.
- NEXUS_WORKSPACE_ROOT: raíz confinada para artefactos y resultados CVCC.

NEXUS_LOCAL_RUNNER_TOKEN está reservado para el futuro handshake; todavía no hay un protocolo de autenticación implementado con ese valor. No debe interpretarse como conexión o autorización activa.

## Fronteras de confianza

server.ts sólo expone GET /api/integrations/capabilities. No hay endpoint público para ejecutar terminal, notebooks, Z3, CBMC ni AUTO_MVP.

El código de NeXus-code se revisó como referencia de producto, no se transplantó de forma literal. Su repositorio no contiene una licencia identificable. En particular, su backend genera la clave Ed25519 en memoria al arrancar cada instancia, por lo que la identidad/verificación no es estable entre reinicios o instancias. Sus endpoints de ejecución tampoco proporcionan por sí solos una frontera de aislamiento de kernel/contenedor. Estos diseños no se trasladan.

La interfaz y los contratos de NEXUS no marcan resultados como atestados. CSG queda reservado a autoría, integridad y procedencia; no sustituye al validador técnico.

## Licencias revisadas

- Nexus: AGPL-3.0.
- Google-Q-cvcc: Apache-2.0.
- verificacion_formal: el LICENSE actual declara AGPL-3.0. Su README aún contiene una explicación antigua de ELv2; los avisos y los archivos del checkout deben seguir revisándose antes de distribuir una combinación.
- NeXus-code: no se encontró un archivo de licencia en el repositorio; por esa razón se reutilizan patrones de arquitectura y no se copian sus archivos fuente.

## Próxima fase

1. Identificar el repositorio CSG canónico y fijar su formato de manifiesto, canonicalización, fingerprint, rotación de claves y vectores de prueba.
2. Implementar el Local Runner como proceso separado, con conexión saliente autenticada, leases de jobs, límites CPU/RAM/tiempo y auditoría.
3. Conectar los adaptadores CVCC/formal al runner, no al servidor web.
4. Vincular los resultados a SHA-256 exacto y validar su firma CSG en el servidor.
5. Exigir evidencia formal ACCEPTED desde Exit Gate sólo en proyectos cuyas políticas la requieran.
