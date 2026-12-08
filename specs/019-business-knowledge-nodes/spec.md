# Feature Specification: UI de ingesta por contexto (Nodos → Conceptos → Léxico → Enseñanzas)

**Feature Branch**: `019-business-knowledge-nodes`
**Created**: 2026-12-08
**Status**: Draft
**Backend**: DataMind Core `specs/019-business-knowledge-nodes` (contrato `contracts/knowledge-graph-api.md`)
**Input**: En el «Centro de Aprendizaje & Memoria de la IA» se crean primero los nodos (bloques de dominio conectados, al estilo n8n), luego los conceptos de cada nodo, luego el léxico, y al final las enseñanzas con un único botón y 4 tipos: Consulta Compuesta, Códigos y Estados, SQL Ejemplo y Fórmula/KPI.

## User Scenarios & Testing

### US1 - Editor visual de nodos (P1)
Como super administrador, quiero crear, conectar y editar nodos en un lienzo para definir los bloques del negocio y sus límites (conexión y tablas permitidas).
**Acceptance**: creo "Producción" y "Corte", los conecto, recargo la página y el lienzo muestra los 2 nodos y la arista.

### US2 - Conceptos y léxico dentro del nodo (P1)
Al abrir un nodo veo sus conceptos. Dentro de cada concepto gestiono los términos del léxico (término, significado y sinónimos).
**Acceptance**: dentro de Producción creo "Movimiento por OP" y el término "OP = Operación de producción". Si intento crear "op" otra vez, veo el error de duplicado.

### US3 - Botón único «Enseñar» con 4 tipos (P1)
El mismo botón en el Centro de Aprendizaje abre un modal. Primero elijo nodo y concepto (obligatorios) y luego una de las 4 pestañas, cada una con su propio formulario.
**Acceptance**: guardo una enseñanza de cada tipo y aparecen en el listado filtrable por nodo, concepto y tipo. Un SQL de escritura muestra el error del guardrail.

### US4 - Listado y ciclo de vida (P2)
Puedo filtrar, editar, activar o archivar enseñanzas.

## Requirements
- **FR-001**: Nuevos métodos de `FastApiClient` para todos los endpoints de `/knowledge-graph`.
- **FR-002**: Un `KnowledgeGraphController` con rutas bajo `training/knowledge-graph`, protegidas por permiso (`chat.train` o super-admin).
- **FR-003**: Lienzo de nodos sin CDN (librería local en `public/js/global_js/`).
- **FR-004**: Modal único de enseñanza en `training/index.blade.php` y `chat/partials/training-center-modal.blade.php`, con selectores Nodo y Concepto encadenados y las 4 pestañas.
- **FR-005**: Retirar las rutas anónimas `training/concepts` de `routes/web.php` y la vista `settings/concepts`, que quedan reemplazadas.

## Success Criteria
- **SC-001**: No se puede crear una enseñanza sin nodo y concepto.
- **SC-002**: Todo el flujo funciona offline (zero CDNs).
