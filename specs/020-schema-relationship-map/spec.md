# Feature Specification: Mapa de relaciones y salud del esquema (Laravel)

**Feature Branch**: `020-schema-relationship-map`
**Created**: 2026-12-08
**Status**: Implemented (UI) — pendiente E2E automatizado
**Backend**: DataMind Core `specs/020-schema-relationship-map` (contrato en `contracts/schema-graph-api.md`)
**Input**: En la vista «Esquemas y Tablas» quiero ver un mapa de relaciones de la base conectada: al seleccionar tablas se muestran todas las relaciones que llegan a ellas, como una neurona. También quiero analizar el esquema, revisar las relaciones que el modelo infiere y ver recomendaciones para mejorar la base.

## User Scenarios & Testing

### US1 - Mapa tipo «neurona» (P1)
En Esquemas y Tablas hay una pestaña **Mapa de relaciones**. Las tablas elegidas quedan al centro con sus relaciones entrantes y salientes alrededor. Hacer clic en una tabla vecina la convierte en un nuevo centro y suma su vecindario, sin recargar la página. Se puede cambiar la profundidad (1 a 3 saltos), el máximo de objetos y la confianza mínima, y filtrar por tipo de relación.
**Independent Test**: agregar `rutas`; aparecen `estilo` y `operaciones_por_ruta` (declaradas) y `rutas_subareas` (inferida, trazo punteado). Clic en `estilo` agrega su vecindario.

### US2 - Revisión de relaciones (P1)
En el panel de detalle de una tabla se listan sus relaciones salientes y entrantes con tipo, columnas, confianza y estado. Se pueden **confirmar** o **rechazar**; lo rechazado desaparece del mapa y de las respuestas del chat, y lo revisado sobrevive a los re-análisis. También se puede crear una relación manual.
**Independent Test**: rechazar `rutas_subareas → rutas`; el mapa deja de mostrarla y, tras volver a analizar, sigue oculta.

### US3 - Significado de negocio (P1)
El detalle permite editar el nombre de negocio y la descripción de la tabla; al guardar se re-vectoriza solo ese objeto.

### US4 - Analizar el esquema (P1)
Un botón **Analizar esquema** inicia el análisis en segundo plano, muestra la fase actual y al final un resumen (objetos nuevos/cambiados/eliminados, relaciones, hallazgos, vectorización y tiempos). Se puede cancelar. Por defecto solo se actualiza lo ya vectorizado; vectorizar **todas** las tablas es una opción explícita.

### US5 - Salud del esquema (P2)
Una pestaña **Salud** lista recomendaciones con severidad, regla, objeto y el SQL sugerido para copiar. Se pueden descartar y reabrir. La pantalla avisa que DataMind nunca ejecuta SQL de escritura en la base.

## Requirements
- **FR-001**: `SchemaGraphClient` (proxy) y `SchemaGraphController` bajo `connections/{connection}/schema/*`.
- **FR-002**: Lectura (mapa, objetos, salud, corridas) para cualquier usuario autenticado; análisis, vectorización, cambios de relaciones, edición de objetos y hallazgos requieren `connections.manage`.
- **FR-003**: Mapa en SVG con layout de fuerzas propio, sin CDN ni librerías externas; solo se dibuja el vecindario pedido (tope configurable).
- **FR-004**: Las pestañas Mapa y Salud viven en `connections/explorer.blade.php` y usan la conexión elegida en el selector de la página; «Usar seleccionadas» toma las tablas marcadas en la pestaña Tablas.
- **FR-005**: Los errores del backend (404/409/422) se muestran con un mensaje legible.

## Success Criteria
- **SC-001**: Abrir el vecindario de una tabla de SUMA (484 tablas) responde y se dibuja en menos de 1 segundo tras la respuesta de la API.
- **SC-002**: Sin dependencias nuevas ni peticiones externas desde el navegador.
