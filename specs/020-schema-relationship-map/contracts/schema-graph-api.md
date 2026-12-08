# Contract: Schema Graph API (implementado)

Base: `/api/v1/schema-graph/{connection_id}`. Errores: `{ "detail": str }` (404, 409, 422). Los endpoints de escritura no ejecutan DDL en la base conectada.

| Método | Ruta | Descripción |
|---|---|---|
| POST | `/analyze` | Inicia el análisis en segundo plano → `202 RunOut`. Body: `{sample_values=true, enrich=false, vectorize=true, include_routines=false, force_vectorize=false, all_objects=false, tables?, max_sample=500, max_checks=400}`. Si ya hay uno en curso (< 15 min) devuelve ese mismo. |
| GET | `/runs` · `/runs/{run_id}` | Corridas recientes / estado con `stats` (`phase`, `objects`, `relations`, `sampling`, `findings`, `enrichment`, `vectorization`, `timings`). |
| POST | `/runs/{run_id}/cancel` | Pide cancelar; se detiene entre fases. |
| GET | `/objects` | `?type=table\|view\|routine\|trigger&q=&schema=&sort=name\|degree&limit&offset` → `[ObjectSummary]` |
| GET | `/objects/{id}` | Detalle: columnas, PK, índices, restricciones, definición, descripción y `relations_out` / `relations_in` con confianza, evidencia y estado. |
| PATCH | `/objects/{id}` | `{business_name?, semantic_description?, suggested_node_id?, suggested_concept_id?, confirm?}` → pasa a `edited` o `confirmed` y re-vectoriza solo ese objeto. |
| GET | `/graph` | `?objects=op,cliente (nombres o ids)&depth=1..3&min_confidence=0.5&kinds=&statuses=&limit=150` → `{nodes, edges, truncated}`. **Por defecto solo relaciones entre tablas** (`explicit_fk, inferred_name, inferred_values, view_join, manual`); para ver dependencias de vistas y funciones, agrega `view_dependency,routine_dependency` a `kinds`. |
| POST | `/relations` | Relación manual `{source_object_id, target_object_id, source_columns[], target_columns[]}` → 201 `confirmed`. 422 si las columnas no existen o hay misma tabla. |
| PATCH | `/relations/{id}` | `{status: confirmed\|rejected\|suggested}`; actualiza los grados y re-vectoriza los objetos afectados. Lo revisado por una persona sobrevive a los re-análisis. |
| GET | `/health` | `?severity=&status=open\|dismissed` → hallazgos con `suggested_sql` (solo texto). |
| PATCH | `/findings/{id}` | `{status: open\|dismissed}` |
| POST | `/vectorize` | `{force?, tables?, all_objects?, include_routines?}` → `{embedded, skipped, removed, targets}`. Sin `tables` ni `all_objects` solo actualiza lo ya vectorizado y elimina lo que desapareció de la base. |

Reglas de negocio:
- La confianza de una relación se calcula por capas (FK declarada 1.0; nombre + tipo 0.45 a 0.8; solapamiento de valores la lleva a ≥ 0.9 o la baja; vistas y funciones 0.7 a 0.95).
- El chat y los fragmentos vectoriales solo usan relaciones confirmadas o con confianza ≥ 0.7, y nunca las rechazadas.
- La capa «inferred_values» (descubrir relaciones solo por valores, sin pista de nombre) **no se implementó**: el solapamiento solo confirma o descarta hipótesis por nombre.
