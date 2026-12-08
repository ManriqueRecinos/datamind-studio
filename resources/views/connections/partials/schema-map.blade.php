{{-- Mapa de relaciones y salud del esquema (spec 020). Se incluye dentro de #tablesExplorerContainer. --}}

<!-- Barra de análisis (común a Mapa y Salud) -->
<div id="schemaToolsBar" class="hidden shrink-0 border border-slate-200 bg-white px-3 py-2 mb-2 flex-wrap items-center gap-2 text-xs">
    <button type="button" id="schemaBtnAnalyze" class="px-3 py-1.5 bg-datamind-primary text-white font-bold flex items-center gap-1.5 hover:opacity-90">
        <i class="fa-solid fa-wand-magic-sparkles"></i> Analizar esquema
    </button>
    <button type="button" id="schemaBtnOptions" class="px-2 py-1.5 border border-slate-300 text-slate-600 hover:bg-slate-100" title="Opciones del análisis">
        <i class="fa-solid fa-sliders"></i>
    </button>
    <button type="button" id="schemaBtnVectorize" class="px-3 py-1.5 border border-slate-300 text-slate-700 font-semibold hover:bg-slate-100 flex items-center gap-1.5" title="Vectoriza solo lo que cambió">
        <i class="fa-solid fa-brain text-indigo-600"></i> Vectorizar cambios
    </button>
    <button type="button" id="schemaBtnCancel" class="hidden px-3 py-1.5 border border-rose-300 text-rose-600 font-semibold hover:bg-rose-50">Cancelar</button>
    <div id="schemaRunStatus" class="flex-1 min-w-48 text-slate-600"></div>
    <div id="schemaOptionsPanel" class="hidden basis-full border-t border-slate-100 pt-2 mt-1 flex-wrap gap-x-5 gap-y-1.5 text-slate-700">
        <label class="flex items-center gap-1.5"><input type="checkbox" id="optSample" checked> Confirmar relaciones con muestreo de valores <span class="text-slate-400">(solo lectura)</span></label>
        <label class="flex items-center gap-1.5"><input type="checkbox" id="optEnrich"> Generar descripciones con IA</label>
        <label class="flex items-center gap-1.5"><input type="checkbox" id="optVectorize"> Vectorizar <b>todas</b> las tablas y vistas <span class="text-slate-400">(puede tardar; por defecto solo se actualiza lo ya vectorizado)</span></label>
        <label class="flex items-center gap-1.5"><input type="checkbox" id="optRoutines"> Incluir funciones y triggers</label>
    </div>
</div>

<!-- Mapa de relaciones -->
<div id="schemaMapPane" class="hidden flex-1 min-h-0 flex border border-slate-200 bg-white">
    <aside class="w-64 shrink-0 border-r border-slate-200 flex flex-col min-h-0">
        <div class="p-2.5 border-b border-slate-100 space-y-2">
            <div class="relative">
                <i class="fa-solid fa-magnifying-glass absolute left-2 top-2 text-[11px] text-slate-400"></i>
                <input id="mapSearch" type="text" placeholder="Buscar tabla para agregar…" autocomplete="off"
                       class="w-full pl-7 pr-2 py-1.5 border border-slate-200 text-xs focus:outline-hidden">
            </div>
            <div class="flex flex-wrap gap-1">
                <button type="button" id="mapBtnSelected" class="px-2 py-1 text-[11px] font-semibold border border-slate-200 hover:bg-slate-100"><i class="fa-regular fa-square-check"></i> Usar seleccionadas</button>
                <button type="button" id="mapBtnTop" class="px-2 py-1 text-[11px] font-semibold border border-slate-200 hover:bg-slate-100"><i class="fa-solid fa-star"></i> Más conectadas</button>
                <button type="button" id="mapBtnClear" class="px-2 py-1 text-[11px] font-semibold border border-slate-200 hover:bg-slate-100"><i class="fa-solid fa-eraser"></i> Limpiar</button>
            </div>
        </div>
        <div id="mapSeeds" class="px-2.5 py-2 border-b border-slate-100 flex flex-wrap gap-1 min-h-9"></div>
        <div id="mapSearchResults" class="flex-1 overflow-y-auto custom-scrollbar"></div>
        <div class="p-2.5 border-t border-slate-100 space-y-2 text-[11px] text-slate-600">
            <label class="flex items-center justify-between gap-2">Profundidad
                <select id="mapDepth" class="border border-slate-200 text-xs px-1 py-0.5">
                    <option value="1">1 salto</option><option value="2">2 saltos</option><option value="3">3 saltos</option>
                </select>
            </label>
            <label class="flex items-center justify-between gap-2">Máx. objetos
                <select id="mapLimit" class="border border-slate-200 text-xs px-1 py-0.5">
                    <option value="30">30</option><option value="60" selected>60</option><option value="100">100</option><option value="150">150</option>
                </select>
            </label>
            <label class="block">Confianza mínima: <b id="mapConfLabel">50%</b>
                <input id="mapConf" type="range" min="0.3" max="1" step="0.05" value="0.5" class="w-full">
            </label>
            <div class="space-y-1">
                <label class="flex items-center gap-1.5"><input type="checkbox" class="map-kind" value="explicit_fk" checked> <span class="inline-block w-4 border-t-2 border-[#0476D9]"></span> Llaves foráneas declaradas</label>
                <label class="flex items-center gap-1.5"><input type="checkbox" class="map-kind" value="inferred_name" checked> <span class="inline-block w-4 border-t-2 border-dashed border-amber-500"></span> Inferidas (nombres/valores)</label>
                <label class="flex items-center gap-1.5"><input type="checkbox" class="map-kind" value="view_join" checked> <span class="inline-block w-4 border-t-2 border-purple-600"></span> Joins de vistas</label>
                <label class="flex items-center gap-1.5"><input type="checkbox" class="map-kind" value="manual" checked> <span class="inline-block w-4 border-t-2 border-emerald-600"></span> Manuales</label>
                <label class="flex items-center gap-1.5"><input type="checkbox" id="mapDeps"> <span class="inline-block w-4 border-t-2 border-dotted border-slate-400"></span> Vistas y funciones</label>
            </div>
        </div>
    </aside>

    <section class="flex-1 min-w-0 relative bg-slate-50">
        <svg id="mapSvg" class="w-full h-full select-none" style="cursor:grab">
            <defs>
                <marker id="mapArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 0 L 10 5 L 0 10 z" fill="context-stroke"></path>
                </marker>
            </defs>
            <g id="mapViewport"><g id="mapEdges"></g><g id="mapNodes"></g></g>
        </svg>
        <div id="mapEmpty" class="absolute inset-0 flex items-center justify-center text-center text-xs text-slate-500 pointer-events-none px-6"></div>
        <div id="mapNotice" class="hidden absolute top-2 left-2 px-2 py-1 bg-amber-50 border border-amber-200 text-[11px] text-amber-800"></div>
        <div class="absolute bottom-2 left-2 px-2 py-1 bg-white/90 border border-slate-200 text-[10px] text-slate-500 flex items-center gap-3">
            <span id="mapStats"></span>
            <span><i class="fa-solid fa-circle text-[#0476D9]"></i> centro</span>
            <span>trazo punteado = sugerida</span>
            <span>clic en una vecina = nuevo centro</span>
        </div>
        <div class="absolute top-2 right-2 flex flex-col gap-1">
            <button type="button" id="mapZoomIn" class="w-7 h-7 bg-white border border-slate-300 hover:bg-slate-100" title="Acercar"><i class="fa-solid fa-plus"></i></button>
            <button type="button" id="mapZoomOut" class="w-7 h-7 bg-white border border-slate-300 hover:bg-slate-100" title="Alejar"><i class="fa-solid fa-minus"></i></button>
            <button type="button" id="mapFit" class="w-7 h-7 bg-white border border-slate-300 hover:bg-slate-100" title="Ajustar a la vista"><i class="fa-solid fa-expand"></i></button>
        </div>
    </section>

    <aside id="mapDetail" class="hidden w-80 shrink-0 border-l border-slate-200 overflow-y-auto custom-scrollbar"></aside>
</div>

<!-- Salud del esquema -->
<div id="schemaHealthPane" class="hidden flex-1 min-h-0 flex-col border border-slate-200 bg-white">
    <div class="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-slate-200 text-xs">
        <span class="font-bold text-slate-700 uppercase tracking-wide"><i class="fa-solid fa-stethoscope text-datamind-primary"></i> Salud del esquema</span>
        <select id="healthSeverity" class="border border-slate-200 px-1.5 py-1">
            <option value="">Todas las severidades</option><option value="high">Alta</option><option value="medium">Media</option><option value="low">Baja</option>
        </select>
        <select id="healthStatus" class="border border-slate-200 px-1.5 py-1">
            <option value="open">Abiertos</option><option value="dismissed">Descartados</option>
        </select>
        <span id="healthCount" class="text-slate-500"></span>
        <span class="ml-auto text-[11px] text-slate-500"><i class="fa-solid fa-shield-halved text-emerald-600"></i> Solo recomendaciones: DataMind nunca ejecuta SQL de escritura en tu base.</span>
    </div>
    <div class="flex-1 overflow-auto custom-scrollbar">
        <table class="w-full text-xs text-left border-collapse">
            <thead class="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase sticky top-0">
                <tr><th class="py-2 px-3 w-20">Severidad</th><th class="py-2 px-3 w-44">Regla</th><th class="py-2 px-3 w-48">Objeto</th><th class="py-2 px-3">Hallazgo y SQL sugerido</th><th class="py-2 px-3 w-24 text-right"></th></tr>
            </thead>
            <tbody id="healthBody" class="divide-y divide-slate-100"></tbody>
        </table>
    </div>
</div>
