<x-app-layout
    title="Ajustes del modelo"
    ecosystem="settings"
    ecosystemLabel="Ecosistema de Configuración & Apariencia"
    ecosystemIcon="fa-gear"
    activeModule="Ajustes del modelo"
    activeContext="Temperatura y longitud de las respuestas"
    :isOnline="$isOnline ?? false"
    :fullHeight="true">

    @php
        $scopes = [
            'process_qa' => ['Preguntas de procesos', 'Explicaciones de cómo funciona un proceso (por ejemplo, «¿cómo cambio la calidad de un lote?»). Recomendado: 0.1 – 0.2.'],
            'sql_generation' => ['Consultas de datos (SQL)', 'Generación de la consulta a la base de datos. Recomendado: 0.0 (siempre la misma consulta para la misma pregunta).'],
            'general' => ['General', 'Reservado para otras respuestas del asistente. Recomendado: 0.3 – 0.5.'],
        ];
    @endphp

    <main class="flex-1 w-full flex overflow-hidden rounded-none">
        <aside class="hidden lg:flex flex-col w-80 shrink-0 bg-white border-r border-slate-200 overflow-y-auto custom-scrollbar rounded-none">
            <x-ecosystem-sidebar ecosystemKey="settings" />
            <div class="p-3.5 bg-slate-50/50 text-xs text-slate-600">
                <div class="flex items-center gap-1.5 font-bold text-slate-800 mb-1">
                    <i class="fa-solid fa-temperature-low text-datamind-primary"></i> ¿Qué es la temperatura?
                </div>
                <p class="leading-relaxed text-[11px] text-slate-500">
                    Controla cuánto «improvisa» el asistente. Más baja = más fiel a las reglas documentadas y respuestas más consistentes.
                    Más alta = redacción más variada, pero con más riesgo de inventar detalles.
                    La longitud máxima limita el tamaño de la respuesta.
                </p>
            </div>
        </aside>

        <div id="settings-main-content" class="flex-1 flex flex-col overflow-hidden">
            <div class="flex-1 p-6 overflow-y-auto custom-scrollbar flex flex-col gap-6 bg-slate-50/30">
                <div>
                    <h1 class="text-lg font-bold text-slate-800">Ajustes del modelo</h1>
                    <p class="text-xs text-slate-500">Se aplican al chat en menos de 30 segundos. El modelo y sus claves no se configuran aquí.</p>
                </div>

                @if(session('llm_ok'))
                    <div class="border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs px-4 py-3">{{ session('llm_ok') }}</div>
                @endif
                @if(session('llm_error'))
                    <div class="border border-red-200 bg-red-50 text-red-800 text-xs px-4 py-3">{{ session('llm_error') }}</div>
                @endif
                @if($errors->any())
                    <div class="border border-red-200 bg-red-50 text-red-800 text-xs px-4 py-3">
                        @foreach($errors->all() as $e)<div>{{ $e }}</div>@endforeach
                    </div>
                @endif

                @if(! $settings)
                    <div class="border border-amber-200 bg-amber-50 text-amber-800 text-xs px-4 py-3">
                        {{ $error ?? 'No se pudieron leer los ajustes.' }}
                    </div>
                @else
                    <form method="POST" action="{{ route('settings.llm.update') }}" class="flex flex-col gap-4">
                        @csrf
                        @method('PUT')
                        @foreach($scopes as $scope => [$label, $help])
                            @php $s = $settings[$scope] ?? []; @endphp
                            <section class="bg-white border border-slate-200 p-4">
                                <div class="flex items-start justify-between gap-4 mb-3">
                                    <div>
                                        <h2 class="text-sm font-bold text-slate-800">{{ $label }}</h2>
                                        <p class="text-[11px] text-slate-500">{{ $help }}</p>
                                    </div>
                                    <button type="submit" form="reset-{{ $scope }}"
                                            onclick="return confirm('¿Restablecer «{{ $label }}» a los valores de fábrica?')"
                                            class="text-[11px] font-semibold px-2.5 py-1.5 border border-slate-300 text-slate-600 hover:bg-slate-50 cursor-pointer">
                                        Restablecer
                                    </button>
                                </div>
                                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    @foreach(['temperature' => ['Temperatura', '0.01'], 'max_tokens' => ['Longitud máxima (tokens)', '1']] as $key => [$name, $step])
                                        @php $f = $s[$key] ?? null; @endphp
                                        <label class="flex flex-col gap-1 text-xs text-slate-700">
                                            <span class="font-semibold flex items-center gap-2">
                                                {{ $name }}
                                                <span class="text-[10px] px-1.5 py-0.5 {{ ($f['source'] ?? '') === 'override' ? 'bg-datamind-primary/10 text-datamind-primary' : 'bg-slate-100 text-slate-500' }}">
                                                    {{ ($f['source'] ?? '') === 'override' ? 'modificado' : 'por defecto' }}
                                                </span>
                                            </span>
                                            <input type="number" name="settings[{{ $scope }}][{{ $key }}]" step="{{ $step }}"
                                                   min="{{ $f['min'] ?? '' }}" max="{{ $f['max'] ?? '' }}" required
                                                   value="{{ old("settings.$scope.$key", $f['value'] ?? '') }}"
                                                   class="border border-slate-300 px-2.5 py-1.5 text-xs focus:outline-none focus:border-datamind-primary">
                                            <span class="text-[10px] text-slate-400">Rango {{ $f['min'] ?? '?' }} – {{ $f['max'] ?? '?' }} · de fábrica {{ $f['default'] ?? '?' }}</span>
                                        </label>
                                    @endforeach
                                </div>
                            </section>
                        @endforeach
                        <div class="flex items-center gap-2">
                            <button type="submit" class="text-xs font-semibold px-4 py-2 border border-datamind-primary bg-datamind-primary text-white hover:opacity-90 cursor-pointer">
                                <i class="fa-solid fa-floppy-disk"></i> Guardar
                            </button>
                            <button type="submit" form="reset-all" onclick="return confirm('¿Restablecer TODOS los ajustes a los valores de fábrica?')"
                                    class="text-xs font-semibold px-4 py-2 border border-slate-300 text-slate-600 hover:bg-slate-50 cursor-pointer">
                                Restablecer todo
                            </button>
                        </div>
                    </form>
                    @foreach(array_keys($scopes) as $scope)
                        <form id="reset-{{ $scope }}" method="POST" action="{{ route('settings.llm.reset') }}" class="hidden">
                            @csrf @method('DELETE')
                            <input type="hidden" name="scope" value="{{ $scope }}">
                        </form>
                    @endforeach
                    <form id="reset-all" method="POST" action="{{ route('settings.llm.reset') }}" class="hidden">@csrf @method('DELETE')</form>
                @endif
            </div>
        </div>
    </main>
</x-app-layout>
