# Implementation Plan: UI de ingesta por contexto

**Branch**: `019-business-knowledge-nodes` | **Date**: 2026-12-08 | **Spec**: [spec.md](spec.md)

## Summary
Es la interfaz Laravel del modelo Nodo → Concepto → Léxico → Enseñanza definido en DataMind Core (spec 019). Incluye un proxy por `FastApiClient`, un controlador nuevo, un editor de nodos tipo lienzo y un modal único de enseñanza con 4 tipos. **El orden acordado es backend primero.** Esta spec arranca cuando el contrato del backend esté implementado (tarea T034 del backend).

## Technical Context
**Language/Version**: PHP 8.4 (Herd `php84`; el PHP 8.2 de XAMPP no sirve), Laravel 13
**Primary Dependencies**: Blade, Tailwind v4, jQuery 3.6, SweetAlert2, Select2 (todas locales). Para el lienzo: Drawflow (MIT, ~40 KB), empaquetado local
**Storage**: ninguna tabla nueva en Laravel; todo vive en `enterprise_rag` vía API
**Testing**: PHPUnit 12 (Feature tests con `Http::fake`), Playwright E2E
**Target Platform**: intranet on-premise, sin internet
**Constraints**: zero CDNs; RBAC con permiso `chat.train`

## Constitution Check
| Regla (`.specify/memory/constitution-suma-spt-config.md` + CONTEXTO_PROYECTO) | Estado |
|---|---|
| Laravel solo es proxy y UI; la lógica RAG está en FastAPI | ✅ |
| Zero CDNs | ✅ Drawflow local |
| RBAC en rutas | ✅ middleware de permiso |
| Rutas en controladores, no closures | ✅ se migran las closures de concepts |

## Project Structure
```text
app/Services/FastApiClient.php                       # + métodos knowledge-graph
app/Http/Controllers/KnowledgeGraphController.php    # nuevo
routes/web.php                                       # grupo training/knowledge-graph
resources/views/training/
├── index.blade.php                                  # botón único + modal 4 tipos
├── knowledge-graph.blade.php                        # lienzo de nodos (nuevo)
└── partials/
    ├── node-panel.blade.php                         # conceptos + léxico del nodo
    └── teaching-forms/{composite,codes,sql,kpi}.blade.php
resources/views/chat/partials/training-center-modal.blade.php  # reutiliza los mismos parciales
public/js/global_js/drawflow.min.js, public/js/knowledge-graph.js, public/js/teaching-modal.js
tests/Feature/KnowledgeGraphControllerTest.php
tests/e2e/knowledge-graph.spec.ts
```

## Research (decisiones)
- **Lienzo**: Drawflow, porque es ligero, vanilla JS, MIT y estilo n8n. Se descartaron React Flow (requiere React) y JointJS (pesado y con licencia comercial para varias funciones).
- **Formularios por tipo**: un parcial Blade por tipo, y un JS común que arma `{teaching_type, node_id, concept_id, payload}`.
- **Un solo modal reutilizado** en Training y en Chat, para no duplicar el código.

## Complexity Tracking
| Decisión | Justificación |
|---|---|
| Dependencia JS nueva (Drawflow) | El usuario pidió una experiencia de nodos tipo n8n; hacerlo a mano costaría más |
