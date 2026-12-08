# Tasks: UI de ingesta por contexto (Laravel)

**Prerequisito**: el backend de DataMind Core 019 está completo hasta US3 (contrato estable).
Formato: `- [ ] ID [P?] [Story] Descripción con ruta`

## Phase 1: Setup
- [x] T001 Crear la rama `019-business-knowledge-nodes` en Supertex AI
- [ ] T002 [P] Descargar Drawflow (MIT) a `public/js/global_js/drawflow.min.js` y `public/css/global_styles/drawflow.min.css` — **Cambio**: no se descargó Drawflow; se hizo un lienzo propio en `public/js/knowledge_graph.js` (sin dependencias externas).
- [ ] T003 [P] Fijar PHP 8.4 para el proyecto (documentar en README y en el `php` de Herd) — **Pendiente**: hay que actualizar el `php` del PATH (XAMPP 8.2) a 8.4; por ahora se usa Herd `php84`.

## Phase 2: Foundational
- [x] T004 Agregar los métodos de nodos, aristas, grafo, conceptos, léxico y enseñanzas en `app/Services/FastApiClient.php`
- [x] T005 Crear `app/Http/Controllers/KnowledgeGraphController.php` con acciones proxy y validación de request
- [x] T006 Registrar el grupo `training/knowledge-graph` con middleware de permiso `chat.train` en `routes/web.php`
- [x] T007 [P] Feature tests con `Http::fake` para cada acción en `tests/Feature/KnowledgeGraphControllerTest.php`

## Phase 3: US1 — Lienzo de nodos (P1) 🎯
- [x] T008 [US1] Vista `resources/views/training/knowledge-graph.blade.php` con el layout del Centro de Aprendizaje
- [x] T009 [US1] `public/js/knowledge-graph.js`: cargar `GET /graph`, crear, mover y conectar nodos, y persistir aristas
- [x] T010 [US1] Formulario del nodo (nombre, descripción, alcance, conexión, tablas permitidas con Select2) en `resources/views/training/partials/node-panel.blade.php`
- [x] T011 [US1] Agregar el enlace del lienzo en el menú del ecosistema (seeder o interfaz)

## Phase 4: US2 — Conceptos y léxico (P1)
- [x] T012 [US2] Panel lateral de conceptos del nodo seleccionado en `node-panel.blade.php`
- [x] T013 [US2] Tabla editable de léxico (término, significado, sinónimos como chips) en `node-panel.blade.php` y `knowledge-graph.js`
- [x] T014 [US2] Eliminar las closures `training/concepts` de `routes/web.php` y la vista `resources/views/settings/concepts.blade.php` — Hecho como compatibilidad: `GET /training/concepts` adapta los conceptos nuevos al formato viejo; POST/PUT responden 410; `/settings/concepts` redirige al lienzo.

## Phase 5: US3 — Botón único y 4 tipos (P1)
- [x] T015 [P] [US3] Parcial `teaching-forms/composite.blade.php` (preguntas ejemplo, tablas, joins, filtros, plantilla SQL)
- [x] T016 [P] [US3] Parcial `teaching-forms/codes.blade.php` (tabla, columna, lista de código/etiqueta/significado)
- [x] T017 [P] [US3] Parcial `teaching-forms/sql.blade.php` (pregunta, SQL, columnas esperadas)
- [x] T018 [P] [US3] Parcial `teaching-forms/kpi.blade.php` (nombre, fórmula, variables, unidad, interpretación)
- [x] T019 [US3] Modal único con selectores Nodo → Concepto obligatorios y las 4 pestañas, en `resources/views/training/index.blade.php` — Hecho en la página nueva `training/knowledge-graph.blade.php` (no dentro de `training/index.blade.php`, que tiene cambios tuyos sin commitear).
- [x] T020 [US3] `public/js/teaching-modal.js`: armar el payload, hacer `POST /teachings` y mostrar errores 409/422 con SweetAlert
- [ ] T021 [US3] Reutilizar el mismo modal en `resources/views/chat/partials/training-center-modal.blade.php` — **Pendiente**: el modal viejo del chat sigue funcionando con el adaptador de conceptos; falta cambiarlo al modal nuevo.

## Phase 6: US4 — Listado y ciclo de vida (P2)
- [x] T022 [US4] DataTable de enseñanzas con filtros (nodo, concepto, tipo, estado) en `training/index.blade.php`
- [x] T023 [US4] Acciones editar, activar y archivar

## Phase 7: Polish
- [ ] T024 [P] E2E Playwright de todo el flujo en `tests/e2e/knowledge-graph.spec.ts` — **Pendiente**: no hay prueba Playwright; el flujo completo se probó a mano en el navegador.
- [x] T025 Verificar que funciona offline (sin peticiones externas en la pestaña Network)

**Total**: 25 tareas. **MVP**: Phases 1–5.
