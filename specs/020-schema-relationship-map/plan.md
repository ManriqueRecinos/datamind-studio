# Implementation Plan: Mapa de relaciones y salud del esquema (Laravel)

**Branch**: `020-schema-relationship-map` | **Date**: 2026-12-08 | **Spec**: [spec.md](spec.md)

## Summary
UI Laravel del catálogo de esquema de DataMind Core: dos pestañas nuevas en Esquemas y Tablas (Mapa de relaciones y Salud), un proxy delgado hacia `/api/v1/schema-graph/{connection}` y un mapa interactivo propio en SVG. El backend se hizo primero.

## Technical Context
**Language/Version**: PHP 8.4 (Herd `php84`; el PHP 8.2 de XAMPP no sirve), Laravel 13
**Primary Dependencies**: Blade, Tailwind v4, axios, SweetAlert2 y toastr (todas locales). El mapa no usa librerías de grafos.
**Storage**: ninguna tabla nueva en Laravel.
**Testing**: PHPUnit 12 con `Http::fake` (6 pruebas) y prueba manual en el navegador contra SUMA real.
**Constraints**: zero CDNs; permisos por `connections.manage`.

## Constitution Check
| Regla | Estado |
|---|---|
| Laravel solo es proxy y UI; la lógica de relaciones vive en FastAPI | ✅ |
| Zero CDNs | ✅ lienzo SVG propio |
| RBAC en rutas (lectura abierta, cambios con `connections.manage`) | ✅ |
| Rutas en controlador, sin closures | ✅ |

## Project Structure
```text
app/Services/KnowledgeGraphClient.php      # ahora con resourcePath() reemplazable
app/Services/SchemaGraphClient.php         # base /schema-graph
app/Http/Controllers/SchemaGraphController.php
routes/web.php                             # connections/{connection}/schema/*
resources/views/connections/explorer.blade.php                 # + pestañas Mapa y Salud + script
resources/views/connections/partials/schema-map.blade.php      # barra de análisis, mapa y salud
public/js/schema_graph.js                  # layout de fuerzas, detalle, revisión y salud
tests/Feature/SchemaGraphControllerTest.php
```

## Decisiones
- **Lienzo propio** en SVG (mismo criterio que el lienzo de nodos de la spec 019): sin dependencias, suficiente para ≤ 150 nodos visibles.
- **Dependencias de vistas y funciones apagadas por defecto**: en SUMA hay 656 relaciones de funciones que taparían el mapa; se activan con un interruptor.
- **Máximo de objetos configurable (30 a 150)** y etiquetas solo para centros, vecinos del seleccionado o nodos grandes cuando hay muchos: los centros muy conectados (empresa tiene 142 relaciones) no se convierten en una maraña.
- **Vectorizar todo es opcional**: por defecto el análisis solo mantiene al día lo ya vectorizado, para no lanzar miles de embeddings sin que se pida.

## Riesgos
- El hub `empresa`/`usuario` produce mapas densos; se mitiga con el tope y la confianza mínima.
- Confirmar o rechazar una relación re-vectoriza los objetos afectados y puede tardar unos segundos; el botón muestra «Guardando…».
