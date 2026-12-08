# Contract: Knowledge Graph API

Base: `/api/v1/knowledge-graph`. Autenticación: cabecera con el `FASTAPI_KEY` existente. Errores: `{ "detail": str }`, con 404 si no existe, 409 si está duplicado y 422 si falla la validación o el guardrail SQL.

## Nodos
| Método | Ruta | Body / Respuesta |
|---|---|---|
| GET | `/nodes` | → `[Node]` (con `concept_count`) |
| POST | `/nodes` | `{name, description?, scope_description?, connection_id?, allowed_tables?[]}` → `Node` 201 |
| PATCH | `/nodes/{id}` | campos parciales → `Node` |
| DELETE | `/nodes/{id}` | 204 (cascada a conceptos, léxico y enseñanzas) |
| POST | `/nodes/{id}/edges` | `{target_node_id, relation}` → `Edge` 201 |
| DELETE | `/edges/{edge_id}` | 204 |
| GET | `/graph` | → `{nodes:[Node], edges:[Edge]}` para dibujar el canvas |

## Conceptos
| GET | `/nodes/{node_id}/concepts` | → `[Concept]` |
|---|---|---|
| POST | `/nodes/{node_id}/concepts` | `{name, description?}` → `Concept` 201 |
| PATCH / DELETE | `/concepts/{id}` | |

## Léxico
| GET | `/concepts/{concept_id}/lexicon` | → `[LexiconTerm]` |
|---|---|---|
| POST | `/concepts/{concept_id}/lexicon` | `{term, meaning, synonyms?[], notes?}` → 201 (se vectoriza) |
| PATCH / DELETE | `/lexicon/{id}` | |

## Enseñanzas (botón único)
`POST /teachings`, con una unión discriminada por `teaching_type`:
```json
{
  "teaching_type": "composite_query | code_state | sql_example | formula_kpi",
  "node_id": "uuid", "concept_id": "uuid",
  "title": "string", "description": "string?", "activate": true,
  "payload": { "...campos propios del tipo, ver data-model.md..." }
}
```
→ 201 `{id, teaching_type, status, document_id, chunks_created}`

| GET | `/teachings?node_id=&concept_id=&teaching_type=&status=` | lista paginada |
|---|---|---|
| GET / PATCH / DELETE | `/teachings/{teaching_type}/{id}` | |
| POST | `/teachings/{teaching_type}/{id}/status` | `{status}`; también re-vectoriza o borra los chunks |

Regla: un `concept_id` que no pertenece a `node_id` da 422.
