<x-app-layout
    title="Conocimiento de Negocio"
    ecosystem="vectorization"
    ecosystemLabel="Vectorización & Bases de Datos"
    ecosystemIcon="fa-database"
    activeModule="Centro de Aprendizaje & Memoria de la IA"
    activeContext="Nodos y reglas"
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
                    <li>Usa <b>Enseñar</b> para cargar reglas dentro de un nodo (consultas, códigos y estados, SQL ejemplo, KPIs).</li>
                    <li>El lenguaje de la empresa (conceptos y su léxico) va en el <a href="{{ route('training.dictionary.index') }}" class="underline font-semibold">Diccionario de negocio</a>.</li>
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
            <div id="kgAreaBar" class="hidden items-center gap-2 px-4 py-2 text-xs bg-purple-50 text-purple-900 border-b border-purple-200">
                <button type="button" id="kgAreaBack" class="font-bold hover:underline"><i class="fa-solid fa-arrow-left"></i> Todos los nodos</button>
                <span class="text-purple-400">/</span>
                <span id="kgAreaName" class="font-bold"></span>
                <span id="kgAreaCount" class="text-purple-600"></span>
                <button type="button" id="kgAreaEdit" class="ml-auto px-2 py-0.5 border border-purple-300 bg-white hover:bg-purple-100"><i class="fa-solid fa-pen"></i> Editar super nodo</button>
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
            <div id="kgTeachingsPane" class="hidden flex-1 overflow-auto custom-scrollbar p-4">
                <div class="flex flex-wrap items-end gap-2 mb-3">
                    <label class="text-[10px] font-bold text-slate-500 uppercase">Nodo
                        <select id="kgFilterNode" class="block mt-1 text-xs p-1.5 border border-slate-200 bg-white min-w-40"><option value="">Todos</option></select>
                    </label>
                    <label class="text-[10px] font-bold text-slate-500 uppercase">Tipo
                        <select id="kgFilterType" class="block mt-1 text-xs p-1.5 border border-slate-200 bg-white">
                            <option value="">Todos</option>
                            <option value="composite_query">Consulta Compuesta</option>
                            <option value="code_state">Códigos y Estados</option>
                            <option value="sql_example">SQL Ejemplo</option>
                            <option value="formula_kpi">Fórmula / KPI</option>
                            <option value="file_rule">Regla (archivo, solo lectura)</option>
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
                        <tr><th class="text-left p-2">Título</th><th class="text-left p-2">Tipo</th><th class="text-left p-2">Nodo</th><th class="text-left p-2">Estado</th><th class="text-right p-2">Acciones</th></tr>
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
                <p class="text-[10px] text-slate-400 leading-snug"><i class="fa-solid fa-circle-info"></i> Las tablas se indican en cada regla que enseñes dentro de este nodo. Los conceptos y su léxico viven en el <a href="{{ route('training.dictionary.index') }}" class="underline font-semibold">Diccionario de negocio</a>.</p>
                <div class="flex gap-2 pt-1">
                    <button type="submit" class="flex-1 px-3 py-1.5 text-xs font-bold bg-datamind-primary text-white">Guardar nodo</button>
                    <button type="button" id="kgDeleteNode" class="px-3 py-1.5 text-xs font-bold border border-rose-300 text-rose-600 hover:bg-rose-50"><i class="fa-solid fa-trash"></i></button>
                </div>
                <div id="kgNodeEdges" class="text-[11px] text-slate-600 space-y-1"></div>
            </form>

            <!-- Reglas del nodo -->
            <div id="kgNodeRulesBox" class="p-4 hidden">
                <div class="flex items-center justify-between mb-2">
                    <span class="text-[10px] font-bold uppercase tracking-wider text-slate-600"><i class="fa-solid fa-book-open text-amber-500"></i> Reglas del nodo (<span id="kgNodeRuleCount">0</span>)</span>
                    <button type="button" id="kgNodeAddRule" class="text-xs font-bold text-datamind-primary"><i class="fa-solid fa-plus"></i> Regla</button>
                </div>
                <div id="kgNodeRules" class="space-y-1.5 max-h-[55vh] overflow-y-auto custom-scrollbar"></div>
            </div>

        </aside>
    </main>

    <!-- Regla cargada desde archivo: ver y editar -->
    <div id="kgRuleModal" class="hidden fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
        <div class="bg-white w-full max-w-2xl max-h-[92vh] flex flex-col border border-slate-200 shadow-xl">
            <div class="flex items-center justify-between px-5 py-3 border-b border-slate-200">
                <span class="text-sm font-bold uppercase tracking-wide text-slate-800"><i class="fa-solid fa-book-open text-amber-500"></i> Regla <span id="kgRuleId" class="font-mono normal-case text-slate-500"></span></span>
                <button type="button" class="kg-close-rule text-xs text-slate-500 hover:text-slate-800"><i class="fa-solid fa-xmark"></i> Cerrar</button>
            </div>
            <form id="kgRuleForm" class="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-3">
                <input type="hidden" name="teaching_id">
                <div class="grid grid-cols-3 gap-3">
                    <div class="text-[10px] font-bold text-slate-500 uppercase">Nodo<div id="kgRuleNode" class="mt-1 text-xs font-normal normal-case text-slate-800"></div></div>
                    <label class="text-[10px] font-bold text-slate-500 uppercase">Tipo
                        <select name="rule_type" class="mt-1 w-full text-xs p-2 border border-slate-200 bg-white">
                            <option value="semantica">Semántica</option><option value="formula">Fórmula</option><option value="datos">Datos</option>
                        </select>
                    </label>
                    <div class="text-[10px] font-bold text-slate-500 uppercase">Origen<div class="mt-1 text-xs font-normal normal-case text-slate-800">Archivo <code>knowledge/</code></div></div>
                </div>
                <label class="block text-[10px] font-bold text-slate-500 uppercase">Texto de la regla *
                    <textarea name="text" rows="6" required class="mt-1 w-full text-xs p-2 border border-slate-200"></textarea>
                </label>
                <label class="block text-[10px] font-bold text-slate-500 uppercase">Tablas relacionadas <span class="normal-case font-normal">(separadas por coma; sugeridas: las vectorizadas)</span>
                    <input name="tables" list="kgRuleTablesList" class="mt-1 w-full text-xs p-2 border border-slate-200 font-mono">
                    <datalist id="kgRuleTablesList"></datalist>
                </label>
                <div id="kgRuleSqlBox" class="hidden">
                    <p class="text-[10px] font-bold text-slate-500 uppercase">SQL de referencia <span id="kgRuleSqlRef" class="font-mono normal-case"></span> <span class="normal-case font-normal">(solo lectura; se cambia en knowledge/sql)</span></p>
                    <pre id="kgRuleSql" class="mt-1 p-2 bg-slate-50 border border-slate-200 text-[11px] font-mono whitespace-pre-wrap max-h-48 overflow-auto"></pre>
                </div>
                <p class="text-[10px] text-amber-700 bg-amber-50 border border-amber-200 px-3 py-2"><i class="fa-solid fa-triangle-exclamation"></i> Lo que cambies aquí se guarda en la base y se vuelve a vectorizar. Si luego se modifica el archivo de esta regla en <code>knowledge/</code> y se vuelve a ingestar, el archivo prevalece.</p>
            </form>
            <div class="flex justify-end gap-2 px-5 py-3 border-t border-slate-200">
                <button type="button" class="kg-close-rule px-3 py-1.5 text-xs font-bold border border-slate-300 text-slate-700">Cancelar</button>
                <button type="submit" form="kgRuleForm" id="kgRuleSave" class="px-4 py-1.5 text-xs font-bold bg-datamind-primary text-white">Guardar cambios</button>
            </div>
        </div>
    </div>

    <!-- Modal único de enseñanza -->
    <div id="kgTeachModal" class="hidden fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
        <div class="bg-white w-full max-w-4xl max-h-[92vh] flex flex-col border border-slate-200 shadow-xl">
            <div class="flex items-center justify-between px-5 py-3 border-b border-slate-200">
                <span class="text-sm font-bold uppercase tracking-wide text-slate-800"><i class="fa-solid fa-wand-magic-sparkles text-datamind-primary"></i> Enseñar nueva regla o relación a la IA</span>
                <button type="button" class="kg-close-teach text-xs text-slate-500 hover:text-slate-800"><i class="fa-solid fa-xmark"></i> Cerrar</button>
            </div>
            <form id="kgTeachForm" class="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-4">
                <input type="hidden" name="edit_id"><input type="hidden" name="edit_type">
                <div class="grid grid-cols-1 gap-3">
                    <div>
                        <label class="text-[10px] font-bold text-slate-500 uppercase">Nodo *</label>
                        <div class="flex items-center gap-2 mt-1">
                            <div class="flex-1 min-w-0"><select name="node_id" required class="w-full"></select></div>
                            <button type="button" id="kgBtnModalNode" title="Crear nodo" class="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-xs font-bold text-slate-800 whitespace-nowrap"><i class="fa-solid fa-plus text-datamind-primary"></i> Nodo</button>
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
                    <div class="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 px-3 py-2">
                        <p class="text-[11px] text-slate-600"><i class="fa-solid fa-lightbulb text-amber-500"></i> Elige las tablas y los joins; luego te propongo título, descripción y preguntas (solo rellena lo que esté vacío).</p>
                        <button type="button" id="kgSuggest" class="shrink-0 px-2.5 py-1 text-xs font-bold border border-slate-300 bg-white hover:bg-slate-100"><i class="fa-solid fa-wand-magic-sparkles text-datamind-primary"></i> Sugerir título, descripción y preguntas</button>
                    </div>
                    <div>
                        <label class="block text-[10px] font-bold text-slate-500 uppercase">Tablas involucradas * <span class="normal-case font-normal">(solo tablas vectorizadas)</span></label>
                        <select name="tables" multiple class="kg-tables kg-vec-only w-full" data-placeholder="Elige las tablas vectorizadas…"></select>
                        <p id="kgTablesHint" class="mt-1 text-[10px] text-amber-700"></p>
                        <div id="kgAliases" class="mt-1.5 grid grid-cols-1 md:grid-cols-2 gap-1.5"></div>
                    </div>
                    <div>
                        <div class="flex items-center justify-between">
                            <span class="text-[10px] font-bold text-slate-500 uppercase">Joins <span class="normal-case font-normal">(tipo · tabla origen · columna = tabla destino · columna)</span></span>
                            <button type="button" id="kgAddJoin" class="text-xs font-bold text-datamind-primary"><i class="fa-solid fa-plus"></i> Join</button>
                        </div>
                        <div id="kgJoins" class="space-y-1.5 mt-1"></div>
                    </div>
                    <label class="block text-[10px] font-bold text-slate-500 uppercase">Preguntas de ejemplo (una por línea)
                        <span class="normal-case font-normal text-slate-400">— son solo ejemplos para que la IA reconozca preguntas parecidas; los usuarios no tienen que escribirlas así.</span>
                        <textarea name="question_examples" rows="3" class="mt-1 w-full text-xs p-2 border border-slate-200" placeholder="¿Qué puertas derechas tienen su puerta izquierda?"></textarea>
                    </label>
                    <label class="block text-[10px] font-bold text-slate-500 uppercase">Filtros / reglas
                        <textarea name="filters" rows="2" class="mt-1 w-full text-xs p-2 border border-slate-200"></textarea>
                    </label>
                    <label class="block text-[10px] font-bold text-slate-500 uppercase">SQL base (opcional, solo SELECT)
                        <button type="button" id="kgGenSql" class="ml-2 normal-case font-bold text-datamind-primary"><i class="fa-solid fa-gears"></i> Generar desde tablas y joins</button>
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
