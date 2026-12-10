<x-app-layout
    title="Flujo del asistente"
    ecosystem="vectorization"
    ecosystemLabel="Ecosistema de Vectorización"
    ecosystemIcon="fa-diagram-project"
    activeModule="Flujo del asistente"
    activeContext="Ejecución por nodos e ingesta"
    :isOnline="$isOnline"
    :fullHeight="true">

    <main class="flex-1 w-full flex overflow-hidden rounded-none">
        <aside class="hidden lg:flex flex-col w-80 shrink-0 bg-white border-r border-slate-200 overflow-y-auto custom-scrollbar">
            <x-ecosystem-sidebar ecosystemKey="vectorization" />
        </aside>

        <div class="flex-1 overflow-y-auto custom-scrollbar p-6 bg-slate-50/30 flex flex-col gap-4">
            <div class="flex gap-2 text-xs">
                <button type="button" class="flow-tab px-3 py-1.5 border border-slate-300 bg-white font-semibold" data-tab="run">Ejecución</button>
                <button type="button" class="flow-tab px-3 py-1.5 border border-slate-300 bg-white" data-tab="ingest">Ingesta con vista previa</button>
            </div>

            @if($error)
                <div class="border border-amber-200 bg-amber-50 text-amber-800 text-xs px-4 py-3">{{ $error }}</div>
            @endif

            <section id="tab-run" class="flex flex-col gap-3">
                <p class="text-xs text-slate-500">Ejecuta una pregunta real y enciende cada paso. Motor activo: <b>{{ $definition['engine'] ?? 'desconocido' }}</b>.</p>
                <form id="flow-form" class="flex gap-2">
                    <input id="flow-prompt" required maxlength="2000" class="flex-1 border border-slate-300 px-3 py-2 text-sm" placeholder="Ej.: ¿cuántas órdenes están en corte?">
                    <button class="px-4 py-2 bg-datamind-primary text-white text-xs font-semibold">Ejecutar</button>
                </form>
                <div id="flow-route" class="flex flex-wrap gap-2 text-xs"></div>
                <div class="grid xl:grid-cols-[1fr_20rem] gap-3">
                    <div class="border border-slate-200 bg-white overflow-auto"><svg id="flow-graph" role="img" aria-label="Flujo de consulta de datos"></svg></div>
                    <div class="border border-slate-200 bg-white p-3 text-xs">
                        <div id="flow-detail-title" class="font-bold mb-2">Haz clic en un nodo</div>
                        <pre id="flow-detail" class="whitespace-pre-wrap break-words text-[11px] text-slate-600"></pre>
                    </div>
                </div>
                <div class="border border-slate-200 bg-white p-3 text-sm whitespace-pre-wrap" id="flow-answer"></div>
            </section>

            <section id="tab-ingest" class="hidden flex-col gap-3">
                @if($embeddings)
                    <p class="text-xs text-slate-500">
                        Consultas con embeddings de <b>{{ $embeddings['provider'] }}</b>
                        @if($embeddings['gemini_coverage'])
                            · fragmentos sin vector Gemini: {{ $embeddings['gemini_coverage']['pending'] }} de {{ $embeddings['gemini_coverage']['total'] }}
                        @endif
                    </p>
                @endif
                <form id="ingest-form" class="flex flex-col gap-2 text-sm">
                    <div class="grid md:grid-cols-3 gap-2">
                        <input name="title" required maxlength="255" placeholder="Título" class="border border-slate-300 px-3 py-2">
                        <select name="category" class="border border-slate-300 px-3 py-2">
                            <option value="process_manual">Manual de proceso</option>
                            <option value="business_rule">Regla de negocio</option>
                            <option value="kpi_formula">Fórmula KPI</option>
                            <option value="sql_example">Ejemplo SQL</option>
                        </select>
                        <input name="department" required maxlength="100" value="General" class="border border-slate-300 px-3 py-2">
                    </div>
                    <input type="file" id="ingest-file" accept=".md,.txt" class="text-xs">
                    <textarea name="content" required rows="10" placeholder="Pega el texto o carga un .md / .txt" class="border border-slate-300 px-3 py-2 font-mono text-xs"></textarea>
                    <div class="flex gap-2">
                        <button type="submit" class="px-4 py-2 border border-slate-300 bg-white text-xs font-semibold">Ver fragmentos</button>
                        <button type="button" id="ingest-confirm" disabled class="px-4 py-2 bg-datamind-primary text-white text-xs font-semibold disabled:opacity-40">Confirmar y vectorizar</button>
                    </div>
                </form>
                <div id="ingest-summary" class="text-xs text-slate-600"></div>
                <div id="ingest-preview" class="flex flex-col gap-2"></div>
            </section>
        </div>
    </main>

    <script type="application/json" id="flow-config">{!! json_encode([
        'definition' => $definition,
        'urls' => ['run' => route('flow.run'), 'preview' => route('flow.preview'), 'ingest' => route('flow.ingest')],
    ], JSON_HEX_TAG | JSON_HEX_AMP) !!}</script>
    <script src="{{ asset('js/flow_viewer.js') }}"></script>
</x-app-layout>
