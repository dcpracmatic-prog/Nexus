# NEXUS V1 — OPERATIVE CUT

## Alcance implementado

Esta versión convierte los principios de NEXUS en controles operativos y añade Engineering Workbench como superficie de edición y coordinación. La ejecución sigue fuera del proceso web.

### Frontera de entrada/salida

Una aplicación externa puede consumir NEXUS sólo por interfaces que NEXUS exponga deliberadamente. NEXUS no obtiene autoridad automática sobre la aplicación externa: cualquier recurso externo que NEXUS vaya a usar debe estar registrado como capacidad y autorizado para la operación concreta.

### Aislamiento entre pestañas

- Cada pestaña mantiene su propio estado de importación en memoria de la interfaz.
- Una pestaña no recibe el estado interno de otra automáticamente.
- El usuario introduce explícitamente un archivo o contenido en la pestaña de destino.
- Management registra relaciones como decisiones del usuario; una relación no crea un canal autónomo de memoria entre pestañas.

Regla: `TAB A -> USER -> TAB B`.

### Capacidades externas

Configuración permite registrar modelos, APIs, SDK, MCP, storage, cloud, database, compute y repositories.

Reglas:

- `CONECTAR != AUTORIZAR`
- `CREDENCIAL != AUTORIDAD GLOBAL`
- Una capacidad debe estar habilitada, autorizada para la pestaña y contener la operación solicitada.
- La operación externa requiere aprobación del usuario en el flujo que la solicite.

### Ejecución efímera

El runtime de trabajo de las pestañas no persiste automáticamente la información importada. La persistencia es una acción explícita del usuario.

Esto es una propiedad del runtime NEXUS. No constituye una garantía sobre las prácticas internas de un proveedor externo al que el usuario haya autorizado enviar información.

### Salida de MVP

Render es la superficie de salida controlada. Flujo:

`MVP -> VISION FINAL -> ANALISIS -> EVIDENCIA -> CONSTITUCION -> GATE -> APROBACION -> EXPORTACION`.

La evidencia declarada por el usuario no es equivalente a una ejecución automática de pruebas. Una salida READY sigue requiriendo visión, evidencia, ausencia de violaciones y aprobación explícita.

## Validation Core V1

Se incorporó `runtime/validation` con un protocolo de evidencia independiente del proveedor de verificación.

- Estados por obligación: `PROVEN`, `REFUTED`, `UNRESOLVED`, `NOT_RUN`.
- Estados del informe: `ACCEPTED`, `REJECTED`, `INCOMPLETE`.
- Una obligación requerida sólo cuenta cuando está probada y su evidencia fue atestada por un verificador del lado servidor.
- Un contraejemplo atestado bloquea la salida; un timeout, una obligación no ejecutada o evidencia no atestada dejan el proceso incompleto.
- El Exit Gate puede activar `requireFormalValidation` para impedir READY sin un informe ACCEPTED.

La ruta `GET /api/validation/capabilities` declara que la agregación está disponible, pero que la ejecución de solvers y la verificación de atestaciones aún no están habilitadas. No se acepta desde el navegador un indicador que por sí solo convierta evidencia en atestada.

## Engineering Workbench e integraciones

La UI Workbench incluye explorador/editor de recursos, autoría de notebooks exportables, visualización del ciclo de ingeniería, terminal en estado bloqueado y panel de capacidades. No ejecuta notebooks ni comandos desde el servidor web.

Los adaptadores locales de Google-Q-CVCC y verificacion_formal están definidos, con operaciones limitadas y ejecución prevista dentro de un Local Runner. Sus resultados no están atestados ni conectados al Validation Core. La ruta GET /api/integrations/capabilities informa configuración declarada sin inferir conexión o confianza.

Consultar docs/INTEGRATION_ARCHITECTURE_V1.md para decisiones de integración, licencias y límites.

## Retirada del paquete cifrado

Se eliminaron la implementación propietaria AES-GCM/PBKDF2, el exportador de `.nexus.pkg`, la función de exportación en `App.tsx` y el control de passphrase en Ajustes. La exportación normal de artefactos permanece sin cifrar a nivel de aplicación. HTTPS/TLS y la gestión segura de credenciales/secretos siguen siendo necesarias y no se han retirado.

## Límites deliberados actuales

- El análisis de artefactos existente sigue siendo estático y basado en señales; no prueba exhaustiva de comportamiento.
- Los adaptadores locales de Z3/CBMC y CVCC existen, pero aún no están conectados a un Local Runner autenticado ni al Validation Core.
- El Local Runner aún no está implementado; el servidor web no debe ejecutar código arbitrario ni exponer terminal/Jupyter a Internet.
- CSG aún no verifica las atestaciones del protocolo; no se debe marcar evidencia como atestada hasta que ese adaptador exista.
- El sandbox existente no constituye una garantía de aislamiento de kernel o contenedor.

## Arbitraje determinista interno

El algoritmo de arbitraje determinista está integrado en el runtime como parte de la evaluación de operaciones. No constituye un producto, servicio, plugin ni herramienta externa. Resuelve observaciones compatibles, detecta conflictos de contexto y hace cumplir rechazos de alta severidad sobre capacidades protegidas antes de permitir una acción.

La decisión de ejecución sigue dependiendo del Gatekeeper/Action Gate y de la autoridad del usuario. El algoritmo no ejecuta acciones ni adquiere autoridad propia.
