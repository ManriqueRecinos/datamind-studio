<x-app-layout
    title="Diccionario de negocio"
    ecosystem="vectorization"
    ecosystemLabel="Vectorización & Bases de Datos"
    ecosystemIcon="fa-database"
    activeModule="Centro de Aprendizaje & Memoria de la IA"
    activeContext="Diccionario de negocio"
    :fullHeight="true">

    <main class="flex-1 w-full flex overflow-hidden rounded-none" id="dictApp" data-base-url="{{ url('training/dictionary') }}">

        <!-- Sidebar del ecosistema -->
        <aside class="hidden xl:flex flex-col w-72 shrink-0 bg-white border-r border-slate-200 overflow-y-auto custom-scrollbar rounded-none">
            <x-ecosystem-sidebar ecosystemKey="vectorization" />
            <div class="p-3.5 text-[11px] text-slate-500 leading-relaxed space-y-2">
                <p class="font-bold text-slate-700 uppercase tracking-wider text-[10px]">¿Para qué sirve?</p>
                <p>Aquí le explicas a la IA el idioma de tu empresa. Cada <b>concepto</b> (por ejemplo «Rollo liberado») tiene:</p>
                <ol class="list-decimal ml-4 space-y-1">
                    <li><b>Cómo lo llaman</b> los usuarios (liberado, aprobado…).</li>
                    <li><b>Reglas en texto humano</b> que dicen qué significa y en qué tablas se ve.</li>
                </ol>
                <p>Cuando alguien pregunte «¿qué rollo está liberado?», la IA usará estas definiciones para entender la pregunta y responder con exactitud.</p>
            </div>
        </aside>

        <!-- Lista de conceptos -->
        <section class="w-80 shrink-0 bg-white border-r border-slate-200 flex flex-col min-h-0">
            <div class="p-3 border-b border-slate-200 space-y-2">
                <div class="flex items-center justify-between">
                    <span class="text-xs font-bold uppercase tracking-wider text-slate-700"><i class="fa-solid fa-book-open text-datamind-primary"></i> Conceptos</span>
                    <button type="button" id="dictBtnNew" class="px-2.5 py-1.5 text-xs font-bold bg-datamind-primary text-white"><i class="fa-solid fa-plus"></i> Nuevo</button>
                </div>
                <div class="relative">
                    <i class="fa-solid fa-magnifying-glass absolute left-2 top-2.5 text-[11px] text-slate-400"></i>
                    <input id="dictSearch" type="text" placeholder="Buscar concepto…" class="w-full pl-7 pr-2 py-1.5 border border-slate-200 text-xs">
                </div>
            </div>
            <div id="dictList" class="flex-1 overflow-y-auto custom-scrollbar"></div>
        </section>

        <!-- Detalle -->
        <section class="flex-1 min-w-0 overflow-y-auto custom-scrollbar bg-slate-50">
            <!-- Probar una pregunta -->
            <div class="p-4 pb-0">
                <div class="bg-white border border-slate-200 p-3">
                    <div class="flex items-center gap-2">
                        <i class="fa-solid fa-flask text-emerald-600"></i>
                        <span class="text-xs font-bold uppercase tracking-wide text-slate-700">Probar una pregunta</span>
                        <span class="text-[11px] text-slate-500">Mira qué definiciones usaría la IA para entenderla.</span>
                    </div>
                    <form id="dictTestForm" class="mt-2 flex gap-2">
                        <input id="dictTestInput" type="text" placeholder="Ej. ¿qué rollo está liberado?" class="flex-1 px-3 py-1.5 border border-slate-200 text-xs" required minlength="2">
                        <button type="submit" id="dictTestBtn" class="px-3 py-1.5 text-xs font-bold border border-slate-300 bg-white text-slate-700 hover:bg-slate-100">Probar</button>
                    </form>
                    <div id="dictTestResult" class="hidden mt-2 text-xs space-y-1.5"></div>
                </div>
            </div>

            <div id="dictDetail" class="p-4"></div>
        </section>
    </main>

    <x-slot:scripts>
        <script src="{{ asset('js/concept_picker.js') }}?v={{ filemtime(public_path('js/concept_picker.js')) }}"></script>
        <script src="{{ asset('js/business_dictionary.js') }}?v={{ filemtime(public_path('js/business_dictionary.js')) }}"></script>
    </x-slot:scripts>
</x-app-layout>
