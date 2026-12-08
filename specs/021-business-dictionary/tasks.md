# Tasks: Diccionario de negocio (todas hechas, con las salvedades de abajo)

- [x] T001 Migración `011_business_dictionary.sql` y modelos (`DictionaryRuleModel`; fuera `KnowledgeNodeConceptModel`)
- [x] T002 `ManageConceptsUseCase` simplificado y `ManageDictionaryRulesUseCase` (vectorización de reglas activas)
- [x] T003 Router: conceptos, léxico, reglas e `interpret`
- [x] T004 `ContextResolver`: léxico exacto + reglas semánticas (umbral 0.70) + enseñanzas de nodos; bloque `DICCIONARIO_DE_NEGOCIO`
- [x] T005 Enseñanzas sin concepto; `rule_count` en los nodos
- [x] T006 Cadena antigua de entrenamiento: `node_id` en lugar de `concept_id` (FastAPI y Laravel)
- [x] T007 Pruebas: contrato (8), `test_context_retrieval` (4) y Laravel (`BusinessDictionaryControllerTest`, 5)
- [x] T008 Vista `training/dictionary`, `business_dictionary.js`, controlador y rutas; entrada de menú
- [x] T009 Página de nodos y formularios sin conceptos
- [x] T010 Prueba real con Ollama y en el navegador
- [ ] T011 Cargar el diccionario real de SUMA y medir con `eval_chat.py` — **Pendiente** (sin línea base)
- [ ] T012 Aviso en el chat de qué definición del diccionario usó la respuesta — **Idea**
