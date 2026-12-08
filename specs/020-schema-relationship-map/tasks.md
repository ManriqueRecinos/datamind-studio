# Tasks: Mapa de relaciones y salud del esquema (Laravel)

**Prerequisito**: backend 020 completo (contrato estable). Formato: `- [ ] ID [Story] Descripción con ruta`

## Phase 1: Foundational
- [x] T001 `app/Services/SchemaGraphClient.php` (hereda de `KnowledgeGraphClient`, que ahora expone `resourcePath()`)
- [x] T002 `app/Http/Controllers/SchemaGraphController.php` con validación y paso de errores legibles
- [x] T003 Rutas `connections/{connection}/schema/*`: lectura abierta y cambios bajo `permission:connections.manage` en `routes/web.php`
- [x] T004 `tests/Feature/SchemaGraphControllerTest.php` con `Http::fake` (grafo con filtros, análisis, revisión de relaciones, errores, salud, permisos)

## Phase 2: US1/US2/US3 — Mapa y revisión
- [x] T005 [US1] Pestañas «Mapa de relaciones» y «Salud» en `resources/views/connections/explorer.blade.php`
- [x] T006 [US1] `resources/views/connections/partials/schema-map.blade.php`: panel de control, lienzo SVG, detalle y salud
- [x] T007 [US1] `public/js/schema_graph.js`: layout de fuerzas, pan/zoom, arrastre, clic en vecina = nuevo centro, profundidad, tope y confianza mínima
- [x] T008 [US2] Detalle de la tabla: relaciones entrantes/salientes con confirmar y rechazar, y alta de relación manual
- [x] T009 [US3] Edición del nombre de negocio y la descripción, con «Guardar y vectorizar» y «Confirmar»

## Phase 3: US4/US5 — Análisis y salud
- [x] T010 [US4] Botón «Analizar esquema» con opciones, progreso por fase, resumen con tiempos y cancelación
- [x] T011 [US4] «Vectorizar cambios» (solo lo ya vectorizado); vectorizar todo como opción explícita
- [x] T012 [US5] Pestaña de salud con filtros, SQL sugerido para copiar y descartar/reabrir

## Phase 4: Cierre
- [x] T013 Probar en el navegador con SUMA real (agregar tabla, expandir una vecina, rechazar y confirmar una relación, analizar, salud)
- [ ] T014 Prueba E2E automatizada con Playwright — **Pendiente**
- [ ] T015 Revisar el mapa con una pantalla pequeña (< 1100 px): el panel de detalle compite con el lienzo — **Pendiente**
- [ ] T016 Mostrar en la pestaña Tablas qué tablas ya tienen relaciones sin confirmar — **Idea, fuera de alcance**
