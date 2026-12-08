# Feature Specification: Diccionario de negocio

**Feature Branch**: `021-business-dictionary` (se desarrolló sobre la rama `020-schema-relationship-map`)
**Created**: 2026-12-08
**Status**: Implemented
**Input**: Una vista nueva llamada «Diccionario de negocio» donde se agregan los **conceptos**. Cada concepto tiene **reglas en texto humanizado** para que la IA interprete las preguntas de los usuarios. Ejemplo: si preguntan «¿qué rollo está liberado?», por medio del diccionario la IA sabe a qué se refiere y responde con más exactitud. **Los conceptos desaparecen de los nodos.**

## Modelo
```
Diccionario de negocio
 └─ Concepto («Rollo liberado»)
     ├─ Léxico: cómo lo llaman los usuarios («liberado» = rollo aprobado por calidad; también dicen: liberada, aprobado)
     └─ Reglas en texto humano («Un rollo liberado es el que tiene estado 'L' en la tabla rollo…»), con tablas relacionadas
Nodos (áreas del negocio) → solo llevan enseñanzas (consulta compuesta, códigos y estados, SQL ejemplo, KPI)
```

## User Scenarios
### US1 - Crear conceptos aparte (P1)
Creo un concepto con nombre y una frase que explica qué es. El nombre es único en todo el diccionario.
### US2 - Léxico y reglas en texto humano (P1)
Agrego los términos con los que lo mencionan (con sinónimos) y escribo reglas con mis palabras; puedo indicar las tablas relacionadas, activarlas o desactivarlas, editarlas y borrarlas.
### US3 - La IA usa el diccionario (P1)
Al preguntar «¿qué rollo está liberado?», el chat reconoce «liberado», toma las reglas del concepto y las usa para interpretar la pregunta y generar el SQL. También encuentra reglas por significado cuando la pregunta usa otras palabras («rollos aprobados por calidad»).
### US4 - Probar una pregunta (P2)
Una caja de pruebas muestra qué palabras reconoce, qué reglas aplicaría y qué tablas sugiere, sin tener que ir al chat.
### US5 - Nodos sin conceptos (P1)
La página de nodos ya no tiene conceptos ni léxico. Las enseñanzas pertenecen solo al nodo; las reglas viejas de entrenamiento y los documentos se asocian a un nodo.

## Requisitos
- **FR-001**: Tabla `dictionary_rules` (texto, tablas, activa, documento vectorizado) ligada a `knowledge_concepts`; se elimina `knowledge_node_concepts` y las enseñanzas pierden `concept_id`.
- **FR-002**: API `/api/v1/knowledge-graph`: `GET/POST /concepts`, `PATCH/DELETE /concepts/{id}`, `GET/POST /concepts/{id}/rules`, `PATCH/DELETE /rules/{id}`, `POST /dictionary/interpret`; léxico como antes.
- **FR-003**: Cada regla activa se vectoriza (`teaching_type = dictionary_rule`, sin nodo); desactivarla o borrarla elimina sus vectores; renombrar el concepto re-vectoriza sus reglas.
- **FR-004**: `ContextResolver`: (1) términos exactos del léxico → reglas de esos conceptos; (2) búsqueda semántica de reglas del diccionario con umbral 0.70; (3) enseñanzas de todos los nodos. El prompt lleva el bloque `<<<DICCIONARIO_DE_NEGOCIO>>>` antes del contexto de nodos.
- **FR-005**: Vista Laravel `training/dictionary` (permiso `chat.train`), entrada en el menú, sin conceptos en la página de nodos ni en los formularios de enseñanza.

## Success Criteria
- **SC-001**: «¿qué rollo está liberado?» recupera la regla del concepto por palabra exacta; «dame los rollos que ya fueron aprobados por calidad» la recupera por significado; «¿cuántas OP tiene el cliente X?» no la trae.
- **SC-002**: Una regla inactiva nunca llega al prompt.
