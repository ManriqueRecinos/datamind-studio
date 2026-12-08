<x-app-layout
    title="Conocimiento de Negocio"
    ecosystem="vectorization"
    ecosystemLabel="Vectorización & Bases de Datos"
    ecosystemIcon="fa-database"
    activeModule="Centro de Aprendizaje & Memoria de la IA"
    activeContext="Nodos, conceptos y léxico"
    :fullHeight="true">

    <main class="flex-1 w-full flex overflow-hidden rounded-none" id="kgApp"
          data-base-url="{{ url('training/knowledge-graph') }}"
          data-connections='@json($connections)'>

        <!-- Sidebar del ecosistema -->
        <aside class="hidden xl:flex flex-col w-72 shrink-0 bg-white border-r border-slate-200 overflow-y-auto custom-scrollbar rounded-none">
            <x-ecosystem-sidebar ecosystemKey="vectorization" />
            <div class="p-3.5 text-[11px] text-slate-500 leading-relaxed">
                <p class="font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">¿Cómo funciona?</p>
                <ol class="list-decimal ml-4 space-y-1">
                    <li>Crea <b>nodos</b> (áreas del negocio) y conéctalos.</li>
                    <li>Dentro de cada nodo crea <b>conceptos</b>.</li>
                    <li>Agrega el <b>léxico</b> de cada concepto (ej. OP = Operación de producción).</li>
                    <li>Usa <b>Enseñar</b> para cargar conocimiento con su contexto.</li>
                </ol>
            </div>
        </aside>

        <!-- Zona central -->
        <section class="flex-1 flex flex-col min-w-0 bg-slate-50">
            <!-- Barra de herramientas -->
            <div class="flex items-center gap-2 px-4 py-2.5 bg-white border-b border-slate-200">
                <div class="flex border border-slate-200">
                    <button type="button" class="kg-tab px-3 py-1.5 text-xs font-bold bg-datamind-primary text-white" data-tab="canvas">
                        <i class="fa-solid fa-diagram-project"></i> Nodos
                    </button>
                    <button type="button" class="kg-tab px-3 py-1.5 text-xs font-bold text-slate-600 bg-white" data-tab="concepts">
                        <i class="fa-solid fa-lightbulb"></i> Conceptos
                    </button>
                    <button type="button" class="kg-tab px-3 py-1.5 text-xs font-bold text-slate-600 bg-white" data-tab="teachings">
                        <i class="fa-solid fa-book-open"></i> Enseñanzas
                    </button>
                </div>
                <div class="flex-1"></div>
                <button type="button" id="kgBtnNewNode" class="px-3 py-1.5 text-xs font-bold border border-slate-300 bg-white text-slate-700 hover:bg-slate-100">
                    <i class="fa-solid fa-plus"></i> Nuevo nodo
                </button>
                <button type="button" id="kgBtnConnect" class="px-3 py-1.5 text-xs font-bold border border-slate-300 bg-white text-slate-700 hover:bg-slate-100">
                    <i class="fa-solid fa-link"></i> Conectar nodos
                </button>
                <button type="button" id="kgBtnTeach" class="px-3 py-1.5 text-xs font-bold bg-datamind-primary text-white hover:opacity-90">
                    <i class="fa-solid fa-wand-magic-sparkles"></i> Enseñar nueva regla
                </button>
            </div>
            <div id="kgConnectHint" class="hidden px-4 py-1.5 text-xs bg-amber-50 text-amber-800 border-b border-amber-200">
                <i class="fa-solid fa-circle-info"></i> Modo conexión: haz clic en el nodo de origen y luego en el de destino. Para desconectar, haz clic sobre la línea. <button type="button" id="kgCancelConnect" class="underline font-bold ml-2">Cancelar</button>
            </div>

            <!-- Lienzo -->
            <div id="kgCanvasPane" class="flex-1 relative overflow-auto custom-scrollbar">
                <div id="kgCanvas" class="relative" style="min-width:1600px;min-height:1000px;background-image:radial-gradient(#cbd5e1 1px,transparent 1px);background-size:20px 20px;">
                    <svg id="kgEdges" class="absolute inset-0 w-full h-full pointer-events-none" style="overflow:visible">
                        <defs>
                            <marker id="kgArrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                                <path d="M 0 0 L 10 5 L 0 10 z" fill="#64748b"></path>
                            </marker>
                        </defs>
                    </svg>
                </div>
                <div id="kgEmpty" class="hidden absolute inset-0 flex items-center justify-center text-sm text-slate-500">
                    <div class="text-center">
                        <i class="fa-solid fa-diagram-project text-3xl text-slate-300 mb-2"></i>
                        <p>Aún no hay nodos. Crea el primero con <b>Nuevo nodo</b>.</p>
                    </div>
                </div>
            </div>

            <!-- Listado de enseñanzas -->
            <!-- Catálogo de conceptos (independientes de los nodos) -->
            <div id="kgConceptsPane" class="hidden flex-1 overflow-auto custom-scrollbar p-4">
                <div class="flex flex-wrap items-center gap-2 mb-3">
                    <div class="relative">
                        <i class="fa-solid fa-magnifying-glass absolute left-2 top-2.5 text-[11px] text-slate-400"></i>
                        <input id="kgConceptSearch" type="text" placeholder="Buscar concepto…" class="pl-7 pr-2 py-1.5 border border-slate-200 text-xs w-64 bg-white">
                    </div>
                    <button type="button" id="kgBtnCatalogConcept" class="px-3 py-1.5 text-xs font-bold bg-datamind-primary text-white"><i class="fa-solid fa-plus"></i> Nuevo concepto</button>
                    <p class="text-[11px] text-slate-500 flex-1 min-w-64"><i class="fa-solid fa-circle-info"></i> Los conceptos existen por sí solos y se asignan a uno o varios nodos. Su léxico es el mismo en todos los nodos donde estén.</p>
                </div>
                <div id="kgAllConcepts" class="grid grid-cols-1 xl:grid-cols-2 gap-3 items-start"></div>
            </div>

            <div id="kgTeachingsPane" class="hidden flex-1 overflow-auto custom-scrollbar p-4">
                <div class="flex flex-wrap items-end gap-2 mb-3">
                    <label class="text-[10px] font-bold text-slate-500 uppercase">Nodo
                        <select id="kgFilterNode" class="block mt-1 text-xs p-1.5 border border-slate-200 bg-white min-w-40"><option value="">Todos</option></select>
                    </label>
                    <label class="text-[10px] font-bold text-slate-500 uppercase">Concepto
                        <select id="kgFilterConcept" class="block mt-1 text-xs p-1.5 border border-slate-200 bg-white min-w-40"><option value="">Todos</option></select>
                    </label>
                    <label class="text-[10px] font-bold text-slate-500 uppercase">Tipo
                        <select id="kgFilterType" class="block mt-1 text-xs p-1.5 border border-slate-200 bg-white">
                            <option value="">Todos</option>
                            <option value="composite_query">Consulta Compuesta</option>
                            <option value="code_state">Códigos y Estados</option>
                            <option value="sql_example">SQL Ejemplo</option>
                            <option value="formula_kpi">Fórmula / KPI</option>
                        </select>
                    </label>
                    <label class="text-[10px] font-bold text-slate-500 uppercase">Estado
                        <select id="kgFilterStatus" class="block mt-1 text-xs p-1.5 border border-slate-200 bg-white">
                            <option value="">Todos</option><option value="active">Activa</option><option value="draft">Borrador</option><option value="archived">Archivada</option>
                        </select>
                    </label>
                </div>
                <table class="w-full text-xs bg-white border border-slate-200">
                    <thead class="bg-slate-100 text-slate-600 uppercase text-[10px]">
                        <tr><th class="text-left p-2">Título</th><th class="text-left p-2">Tipo</th><th class="text-left p-2">Nodo / Concepto</th><th class="text-left p-2">Estado</th><th class="text-right p-2">Acciones</th></tr>
                    </thead>
                    <tbody id="kgTeachingsBody"></tbody>
                </table>
            </div>
        </section>

        <!-- Panel lateral del nodo -->
        <aside id="kgNodePanel" class="hidden w-96 shrink-0 bg-white border-l border-slate-200 overflow-y-auto custom-scrollbar flex-col">
            <div class="flex items-center justify-between px-4 py-3 border-b border-slate-200">
                <span class="text-xs font-bold uppercase tracking-wider text-slate-700"><i class="fa-solid fa-cube text-datamind-primary"></i> Nodo</span>
                <button type="button" id="kgClosePanel" class="text-slate-400 hover:text-slate-700"><i class="fa-solid fa-xmark"></i></button>
            </div>
            <form id="kgNodeForm" class="p-4 space-y-2.5 border-b border-slate-200">
                <input type="hidden" name="id">
                <label class="block text-[10px] font-bold text-slate-500 uppercase">Nombre
                    <input name="name" required maxlength="120" class="mt-1 w-full text-xs p-2 border border-slate-200">
                </label>
                <label class="block text-[10px] font-bold text-slate-500 uppercase">Descripción
                    <textarea name="description" rows="2" class="mt-1 w-full text-xs p-2 border border-slate-200"></textarea>
                </label>
                <label class="block text-[10px] font-bold text-slate-500 uppercase">Alcance y límites
                    <textarea name="scope_description" rows="2" placeholder="Qué entra y qué no entra en este nodo" class="mt-1 w-full text-xs p-2 border border-slate-200"></textarea>
                </label>
                <label class="block text-[10px] font-bold text-slate-500 uppercase">Conexión de base de datos
                    <select name="connection_id" class="mt-1 w-full text-xs p-2 border border-slate-200"><option value="">— Sin restricción —</option></select>
                </label>
                <p class="text-[10px] text-slate-400 leading-snug"><i class="fa-solid fa-circle-info"></i> Las tablas se indican en cada regla que enseñes dentro de este nodo.</p>
                <div class="flex gap-2 pt-1">
                    <button type="submit" class="flex-1 px-3 py-1.5 text-xs font-bold bg-datamind-primary text-white">Guardar nodo</button>
                    <button type="button" id="kgDeleteNode" class="px-3 py-1.5 text-xs font-bold border border-rose-300 text-rose-600 hover:bg-rose-50"><i class="fa-solid fa-trash"></i></button>
                </div>
                <div id="kgNodeEdges" class="text-[11px] text-slate-600 space-y-1"></div>
            </form>

            <div class="p-4 space-y-3" id="kgConceptsSection">
                <div class="flex items-center justify-between">
                    <span class="text-[10px] font-bold uppercase tracking-wider text-slate-500">Conceptos</span>
                    <button type="button" id="kgBtnNewConcept" class="text-xs font-bold text-datamind-primary"><i class="fa-solid fa-plus"></i> Crear y asignar</button>
                </div>
                <div class="flex items-center gap-1.5">
                    <div class="flex-1 min-w-0"><select id="kgAssignConcept" class="w-full"></select></div>
                    <button type="button" id="kgBtnAssign" class="px-2.5 py-1.5 text-xs font-bold border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 whitespace-nowrap">Asignar</button>
                </div>
                <div id="kgConceptList" class="space-y-2" data-mode="node"></div>
            </div>
        </aside>
    </main>

    <!-- Modal único de enseñanza -->
    <div id="kgTeachModal" class="hidden fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
        <div class="bg-white w-full max-w-4xl max-h-[92vh] flex flex-col border border-slate-200 shadow-xl">
            <div class="flex items-center justify-between px-5 py-3 border-b border-slate-200">
                <span class="text-sm font-bold uppercase tracking-wide text-slate-800"><i class="fa-solid fa-wand-magic-sparkles text-datamind-primary"></i> Enseñar nueva regla o relación a la IA</span>
                <button type="button" class="kg-close-teach text-xs text-slate-500 hover:text-slate-800"><i class="fa-solid fa-xmark"></i> Cerrar</button>
            </div>
            <form id="kgTeachForm" class="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-4">
                <input type="hidden" name="edit_id"><input type="hidden" name="edit_type">
                <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                        <label class="text-[10px] font-bold text-slate-500 uppercase">Nodo *</label>
                        <div class="flex items-center gap-2 mt-1">
                            <div class="flex-1 min-w-0"><select name="node_id" required class="w-full"></select></div>
                            <button type="button" id="kgBtnModalNode" title="Crear nodo" class="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-xs font-bold text-slate-800 whitespace-nowrap"><i class="fa-solid fa-plus text-datamind-primary"></i> Nodo</button>
                        </div>
                    </div>
                    <div>
                        <label class="text-[10px] font-bold text-slate-500 uppercase">Concepto *</label>
                        <div class="flex items-center gap-2 mt-1">
                            <div class="flex-1 min-w-0"><select name="concept_id" required class="w-full"></select></div>
                            <button type="button" id="kgBtnModalConcept" title="Crear concepto en el nodo elegido" class="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-xs font-bold text-slate-800 whitespace-nowrap"><i class="fa-solid fa-plus text-datamind-primary"></i> Concepto</button>
                        </div>
                    </div>
                </div>
                <div>
                    <p class="text-[10px] font-bold text-slate-500 uppercase mb-1.5">Tipo de enseñanza:</p>
                    <div class="grid grid-cols-2 md:grid-cols-4 gap-2">
                        <button type="button" class="kg-type p-3 text-xs font-bold border border-slate-200 text-left" data-type="composite_query"><i class="fa-solid fa-diagram-project text-purple-600"></i> Consulta Compuesta</button>
                        <button type="button" class="kg-type p-3 text-xs font-bold border border-slate-200 text-left" data-type="code_state"><i class="fa-solid fa-tags text-amber-600"></i> Códigos y Estados</button>
                        <button type="button" class="kg-type p-3 text-xs font-bold border border-slate-200 text-left" data-type="sql_example"><i class="fa-solid fa-code text-indigo-600"></i> SQL Ejemplo</button>
                        <button type="button" class="kg-type p-3 text-xs font-bold border border-slate-200 text-left" data-type="formula_kpi"><i class="fa-solid fa-calculator text-emerald-600"></i> Fórmula / KPI</button>
                    </div>
                </div>
                <div class="grid grid-cols-1 gap-3">
                    <label class="text-[10px] font-bold text-slate-500 uppercase">Título *
                        <input name="title" required maxlength="200" class="mt-1 w-full text-xs p-2 border border-slate-200">
                    </label>
                    <label class="text-[10px] font-bold text-slate-500 uppercase">Descripción
                        <textarea name="description" rows="2" class="mt-1 w-full text-xs p-2 border border-slate-200"></textarea>
                    </label>
                </div>

                <!-- Consulta Compuesta -->
                <div class="kg-type-form hidden space-y-3" data-form="composite_query">
                    <label class="block text-[10px] font-bold text-slate-500 uppercase">Preguntas de ejemplo (una por línea)
                        <textarea name="question_examples" rows="2" class="mt-1 w-full text-xs p-2 border border-slate-200" placeholder="¿Dónde está la OP OTS-150423?"></textarea>
                    </label>
                    <div>
                        <label class="block text-[10px] font-bold text-slate-500 uppercase">Tablas involucradas *</label>
                        <select name="tables" multiple class="kg-tables w-full" data-placeholder="Elige o escribe las tablas…"></select>
                    </div>
                    <div>
                        <div class="flex items-center justify-between">
                            <span class="text-[10px] font-bold text-slate-500 uppercase">Joins</span>
                            <button type="button" class="kg-add-row text-xs font-bold text-datamind-primary" data-target="kgJoins"><i class="fa-solid fa-plus"></i> Join</button>
                        </div>
                        <div id="kgJoins" class="space-y-1.5 mt-1" data-cols="left:Tabla izquierda,right:Tabla derecha,on:Condición ON"></div>
                    </div>
                    <label class="block text-[10px] font-bold text-slate-500 uppercase">Filtros / reglas
                        <textarea name="filters" rows="2" class="mt-1 w-full text-xs p-2 border border-slate-200"></textarea>
                    </label>
                    <label class="block text-[10px] font-bold text-slate-500 uppercase">SQL base (opcional, solo SELECT)
                        <textarea name="sql_template" rows="4" class="mt-1 w-full text-xs p-2 border border-slate-200 font-mono"></textarea>
                    </label>
                </div>

                <!-- Códigos y Estados -->
                <div class="kg-type-form hidden space-y-3" data-form="code_state">
                    <div class="grid grid-cols-2 gap-3">
                        <label class="text-[10px] font-bold text-slate-500 uppercase">Tabla *<input name="table_name" class="mt-1 w-full text-xs p-2 border border-slate-200"></label>
                        <label class="text-[10px] font-bold text-slate-500 uppercase">Columna *<input name="column_name" class="mt-1 w-full text-xs p-2 border border-slate-200"></label>
                    </div>
                    <div>
                        <div class="flex items-center justify-between">
                            <span class="text-[10px] font-bold text-slate-500 uppercase">Valores *</span>
                            <button type="button" class="kg-add-row text-xs font-bold text-datamind-primary" data-target="kgCodes"><i class="fa-solid fa-plus"></i> Valor</button>
                        </div>
                        <div id="kgCodes" class="space-y-1.5 mt-1" data-cols="code:Código,label:Etiqueta,meaning:Significado"></div>
                    </div>
                </div>

                <!-- SQL Ejemplo -->
                <div class="kg-type-form hidden space-y-3" data-form="sql_example">
                    <label class="block text-[10px] font-bold text-slate-500 uppercase">Pregunta *
                        <input name="question" class="mt-1 w-full text-xs p-2 border border-slate-200">
                    </label>
                    <label class="block text-[10px] font-bold text-slate-500 uppercase">SQL * (solo SELECT)
                        <textarea name="sql" rows="6" class="mt-1 w-full text-xs p-2 border border-slate-200 font-mono"></textarea>
                    </label>
                    <div>
                        <label class="block text-[10px] font-bold text-slate-500 uppercase">Tablas que usa <span class="normal-case font-normal">(vacío = se toman del SQL; el SQL solo podrá usar estas)</span></label>
                        <select name="sql_tables" multiple class="kg-tables w-full" data-placeholder="Elige o escribe las tablas…"></select>
                    </div>
                    <label class="block text-[10px] font-bold text-slate-500 uppercase">Columnas esperadas (separadas por coma)
                        <input name="expected_columns" class="mt-1 w-full text-xs p-2 border border-slate-200">
                    </label>
                </div>

                <!-- Fórmula / KPI -->
                <div class="kg-type-form hidden space-y-3" data-form="formula_kpi">
                    <div class="grid grid-cols-3 gap-3">
                        <label class="col-span-2 text-[10px] font-bold text-slate-500 uppercase">Nombre del KPI *<input name="kpi_name" class="mt-1 w-full text-xs p-2 border border-slate-200"></label>
                        <label class="text-[10px] font-bold text-slate-500 uppercase">Unidad<input name="unit" maxlength="40" class="mt-1 w-full text-xs p-2 border border-slate-200" placeholder="%"></label>
                    </div>
                    <label class="block text-[10px] font-bold text-slate-500 uppercase">Fórmula *
                        <input name="formula" class="mt-1 w-full text-xs p-2 border border-slate-200 font-mono" placeholder="minutos_producidos / minutos_disponibles * 100">
                    </label>
                    <div>
                        <div class="flex items-center justify-between">
                            <span class="text-[10px] font-bold text-slate-500 uppercase">Variables</span>
                            <button type="button" class="kg-add-row text-xs font-bold text-datamind-primary" data-target="kgVars"><i class="fa-solid fa-plus"></i> Variable</button>
                        </div>
                        <div id="kgVars" class="space-y-1.5 mt-1" data-cols="name:Variable,source_column:Columna origen,description:Descripción"></div>
                    </div>
                    <div>
                        <label class="block text-[10px] font-bold text-slate-500 uppercase">Tablas de origen</label>
                        <select name="kpi_tables" multiple class="kg-tables w-full" data-placeholder="Tablas de las que salen las variables…"></select>
                    </div>
                    <label class="block text-[10px] font-bold text-slate-500 uppercase">Interpretación
                        <textarea name="interpretation" rows="2" class="mt-1 w-full text-xs p-2 border border-slate-200"></textarea>
                    </label>
                </div>

                <label class="flex items-center gap-2 text-xs text-slate-700">
                    <input type="checkbox" name="activate" checked> Activar y vectorizar al guardar
                </label>
            </form>
            <div class="flex justify-end gap-2 px-5 py-3 border-t border-slate-200">
                <button type="button" class="kg-close-teach px-3 py-1.5 text-xs font-bold border border-slate-300 text-slate-700">Cancelar</button>
                <button type="submit" form="kgTeachForm" id="kgTeachSubmit" class="px-4 py-1.5 text-xs font-bold bg-datamind-primary text-white">Guardar enseñanza</button>
            </div>
        </div>
    </div>

    <x-slot:scripts>
        <script src="{{ asset('js/concept_picker.js') }}?v={{ filemtime(public_path('js/concept_picker.js')) }}"></script>
        <script src="{{ asset('js/knowledge_graph.js') }}?v={{ filemtime(public_path('js/knowledge_graph.js')) }}"></script>
    </x-slot:scripts>
</x-app-layout>
