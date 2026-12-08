/**
 * Diccionario de negocio (spec 021): conceptos con su léxico (cómo los llaman los usuarios) y sus reglas en texto humano.
 */
(function () {
    'use strict';

    const app = document.getElementById('dictApp');
    if (!app) return;

    const BASE = app.dataset.baseUrl;
    const $ = (sel, root = document) => root.querySelector(sel);
    const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const csv = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);

    const http = axios.create({
        baseURL: BASE,
        headers: { 'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.content || '', Accept: 'application/json' },
    });

    const state = { concepts: [], selectedId: null, tableOptions: null };

    const toastOk = (m) => (window.toastr ? toastr.success(m) : console.log(m));
    const errMsg = (e) => e?.response?.data?.message || e?.response?.data?.detail || e?.message || 'Error inesperado.';
    const showError = (e) => (window.Swal ? Swal.fire({ icon: 'error', title: 'No se pudo completar', text: errMsg(e) }) : alert(errMsg(e)));

    async function confirmDanger(text, confirmText = 'Sí, eliminar') {
        if (!window.Swal) return confirm(text);
        const r = await Swal.fire({ icon: 'warning', title: '¿Estás seguro?', text, showCancelButton: true, confirmButtonText: confirmText, cancelButtonText: 'Cancelar', confirmButtonColor: '#e11d48' });
        return r.isConfirmed;
    }

    async function ask(title, fields) {
        const html = fields.map((f) => `
            <label style="display:block;text-align:left;font-size:11px;font-weight:700;margin-top:8px">${esc(f.label)}
              ${f.textarea
                ? `<textarea id="sw_${f.name}" class="swal2-textarea" rows="${f.rows || 3}" style="margin:4px 0 0;width:100%" placeholder="${esc(f.placeholder || '')}">${esc(f.value || '')}</textarea>`
                : `<input id="sw_${f.name}" class="swal2-input" style="margin:4px 0 0;width:100%" value="${esc(f.value || '')}" placeholder="${esc(f.placeholder || '')}">`}
              ${f.help ? `<span style="font-weight:400;color:#64748b">${esc(f.help)}</span>` : ''}
            </label>`).join('');
        const r = await Swal.fire({
            title, html, showCancelButton: true, confirmButtonText: 'Guardar', cancelButtonText: 'Cancelar', focusConfirm: false, width: 560,
            preConfirm: () => {
                const out = {};
                for (const f of fields) {
                    out[f.name] = document.getElementById('sw_' + f.name).value.trim();
                    if (f.required && !out[f.name]) { Swal.showValidationMessage(`«${f.label}» es obligatorio`); return false; }
                }
                return out;
            },
        });
        return r.isConfirmed ? r.value : null;
    }

    // ---------------------------------------------------------------- lista
    async function loadConcepts(selectId) {
        const q = $('#dictSearch').value.trim();
        try {
            state.concepts = (await http.get('/concepts', { params: { q: q || undefined } })).data;
        } catch (e) { showError(e); state.concepts = []; }
        if (selectId) state.selectedId = selectId;
        renderList();
        if (state.selectedId && !state.concepts.some((c) => c.id === state.selectedId) && !q) state.selectedId = null;
        renderDetail();
    }

    function renderList() {
        const box = $('#dictList');
        if (!state.concepts.length) {
            box.innerHTML = `<p class="p-4 text-xs text-slate-400">${$('#dictSearch').value.trim() ? 'Sin coincidencias.' : 'Todavía no hay conceptos. Crea el primero con «Nuevo».'}</p>`;
            return;
        }
        box.innerHTML = state.concepts.map((c) => `
            <button type="button" class="dict-item w-full text-left px-3 py-2.5 border-b border-slate-100 hover:bg-slate-50 ${c.id === state.selectedId ? 'bg-[#0476D9]/5 border-l-4 border-l-[#0476D9]' : 'border-l-4 border-l-transparent'}" data-id="${c.id}">
                <div class="flex items-center gap-2">
                    <span class="flex-1 min-w-0 text-xs font-bold text-slate-800 truncate">${esc(c.name)}</span>
                    <span class="text-[10px] font-semibold px-1.5 py-0.5 ${c.rule_count ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'}" title="Reglas en texto humano">${c.rule_count} regla(s)</span>
                </div>
                <div class="mt-1 flex flex-wrap gap-1">
                    ${c.terms.length ? c.terms.map((t) => `<span class="px-1.5 py-0.5 text-[10px] bg-slate-100 border border-slate-200 text-slate-600">${esc(t)}</span>`).join('')
                        : '<span class="text-[10px] text-slate-400">Sin términos todavía</span>'}
                </div>
            </button>`).join('');
    }

    $('#dictList').addEventListener('click', (e) => {
        const b = e.target.closest('.dict-item');
        if (!b) return;
        state.selectedId = b.dataset.id;
        renderList();
        renderDetail();
    });

    let searchTimer = null;
    $('#dictSearch').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => loadConcepts(), 250); });

    $('#dictBtnNew').addEventListener('click', async () => {
        const v = await ask('Nuevo concepto', [
            { name: 'name', label: 'Nombre del concepto', placeholder: 'Rollo liberado', required: true },
            { name: 'description', label: 'Qué es', textarea: true, placeholder: 'Rollo de tela que ya pasó calidad y se puede usar en producción', help: 'Una frase simple que le sirva a una persona nueva.' },
        ]);
        if (!v) return;
        try {
            const { data } = await http.post('/concepts', { name: v.name, description: v.description || null });
            toastOk('Concepto creado. Ahora agrega cómo lo llaman y sus reglas.');
            $('#dictSearch').value = '';
            await loadConcepts(data.id);
        } catch (e) { showError(e); }
    });

    // --------------------------------------------------------------- detalle
    async function renderDetail() {
        const box = $('#dictDetail');
        const c = state.concepts.find((x) => x.id === state.selectedId);
        if (!c) {
            box.innerHTML = `
                <div class="mt-4 bg-white border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
                    <i class="fa-solid fa-book-open text-3xl text-slate-300 mb-2"></i>
                    <p class="font-semibold text-slate-700">Elige un concepto o crea uno nuevo</p>
                    <p class="mt-1">Ejemplo: <b>Rollo liberado</b> → se le llama «liberado» o «aprobado» → regla: <i>«Un rollo liberado es el que tiene estado L en la tabla rollo»</i>.</p>
                </div>`;
            return;
        }
        box.innerHTML = '<p class="text-xs text-slate-400"><i class="fa-solid fa-circle-notch fa-spin"></i> Cargando…</p>';
        let terms = [], rules = [];
        try {
            [terms, rules] = await Promise.all([
                http.get(`/concepts/${c.id}/lexicon`).then((r) => r.data),
                http.get(`/concepts/${c.id}/rules`).then((r) => r.data),
            ]);
        } catch (e) { showError(e); return; }
        if (state.selectedId !== c.id) return;

        box.innerHTML = `
            <div class="space-y-4">
                <div class="bg-white border border-slate-200 p-4">
                    <div class="flex items-start gap-3">
                        <div class="flex-1 min-w-0">
                            <div class="text-[10px] font-bold uppercase text-slate-400">Concepto</div>
                            <h2 class="text-base font-bold text-slate-900 break-words">${esc(c.name)}</h2>
                            <p class="mt-1 text-xs text-slate-600 ${c.description ? '' : 'italic text-slate-400'}">${esc(c.description || 'Sin descripción. Agrega una frase que explique qué es.')}</p>
                        </div>
                        <button type="button" id="dictEdit" class="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 text-slate-700 hover:bg-slate-100"><i class="fa-solid fa-pen"></i> Editar</button>
                        <button type="button" id="dictDelete" class="px-2.5 py-1.5 text-xs font-semibold border border-rose-300 text-rose-600 hover:bg-rose-50"><i class="fa-solid fa-trash"></i></button>
                    </div>
                </div>

                <div class="bg-white border border-slate-200">
                    <div class="px-4 py-2.5 border-b border-slate-200 flex items-center gap-2">
                        <span class="text-xs font-bold uppercase tracking-wide text-slate-700"><i class="fa-solid fa-comments text-amber-500"></i> Cómo lo llaman los usuarios</span>
                        <span class="text-[11px] text-slate-400">Palabras con las que lo mencionan en una pregunta</span>
                        <button type="button" id="dictAddTerm" class="ml-auto px-2.5 py-1 text-xs font-bold text-datamind-primary"><i class="fa-solid fa-plus"></i> Término</button>
                    </div>
                    <div id="dictTerms" class="p-3 space-y-2">
                        ${terms.length ? terms.map((t) => `
                            <div class="flex items-start gap-2 text-xs" data-term="${t.id}">
                                <span class="px-2 py-0.5 bg-amber-50 border border-amber-200 font-bold text-amber-800">${esc(t.term)}</span>
                                <span class="flex-1 text-slate-700">${esc(t.meaning)}${(t.synonyms || []).length ? `<br><span class="text-slate-400">También dicen: ${esc(t.synonyms.join(', '))}</span>` : ''}</span>
                                <button type="button" class="term-edit text-slate-400 hover:text-slate-700" title="Editar"><i class="fa-solid fa-pen text-[10px]"></i></button>
                                <button type="button" class="term-del text-slate-400 hover:text-rose-600" title="Eliminar"><i class="fa-solid fa-trash text-[10px]"></i></button>
                            </div>`).join('') : '<p class="text-xs text-slate-400">Aún no hay términos. Ejemplo: «liberado» = rollo aprobado por calidad.</p>'}
                    </div>
                </div>

                <div class="bg-white border border-slate-200">
                    <div class="px-4 py-2.5 border-b border-slate-200 flex items-center gap-2">
                        <span class="text-xs font-bold uppercase tracking-wide text-slate-700"><i class="fa-solid fa-align-left text-emerald-600"></i> Reglas en texto humano</span>
                        <span class="text-[11px] text-slate-400">Qué significa y cómo se reconoce en los datos</span>
                    </div>
                    <div class="p-3 space-y-3">
                        <div id="dictRules" class="space-y-2">
                            ${rules.length ? rules.map(ruleHtml).join('') : '<p class="text-xs text-slate-400">Todavía no hay reglas. Escribe la primera abajo.</p>'}
                        </div>
                        <div class="border border-dashed border-slate-300 p-3 bg-slate-50/60 space-y-2">
                            <div class="text-[10px] font-bold uppercase text-slate-500">Nueva regla</div>
                            <textarea id="newRuleText" rows="3" class="w-full px-3 py-2 border border-slate-200 text-xs bg-white" placeholder="Escríbela como se la explicarías a un compañero nuevo. Ej.: Un rollo liberado es el que tiene estado 'L' en la tabla rollo y una fecha de liberación."></textarea>
                            <div>
                                <label class="block text-[10px] font-bold uppercase text-slate-500 mb-1">Tablas relacionadas <span class="normal-case font-normal">(opcional; ayudan a la IA a elegir dónde buscar)</span></label>
                                <select id="newRuleTables" multiple class="w-full" data-placeholder="Elige tablas vectorizadas…"></select>
                                <p data-tables-hint class="mt-1 text-[10px] text-amber-700"></p>
                                <div data-related></div>
                            </div>
                            <div class="flex justify-end"><button type="button" id="newRuleSave" class="px-3 py-1.5 text-xs font-bold bg-datamind-primary text-white">Guardar regla</button></div>
                        </div>
                    </div>
                </div>
            </div>`;

        bindDetail(c, terms, rules);
        setupTablePicker($('#newRuleTables'));
    }

    function ruleHtml(r) {
        return `
            <div class="border ${r.is_active ? 'border-slate-200' : 'border-slate-200 opacity-60'} bg-white" data-rule="${r.id}">
                <div class="px-3 py-2 text-xs text-slate-800 whitespace-pre-wrap rule-text">${esc(r.text)}</div>
                <div class="px-3 pb-2 flex flex-wrap items-center gap-1.5">
                    ${(r.tables || []).map((t) => `<span class="px-1.5 py-0.5 text-[10px] bg-slate-100 border border-slate-200 text-slate-600"><i class="fa-solid fa-table text-slate-400"></i> ${esc(t)}</span>`).join('')}
                    <span class="ml-auto flex items-center gap-2">
                        <label class="flex items-center gap-1 text-[11px] text-slate-600 cursor-pointer" title="Una regla inactiva no se usa en el chat">
                            <input type="checkbox" class="rule-active" ${r.is_active ? 'checked' : ''}> Activa
                        </label>
                        <button type="button" class="rule-edit text-slate-400 hover:text-slate-700" title="Editar"><i class="fa-solid fa-pen text-[10px]"></i></button>
                        <button type="button" class="rule-del text-slate-400 hover:text-rose-600" title="Eliminar"><i class="fa-solid fa-trash text-[10px]"></i></button>
                    </span>
                </div>
            </div>`;
    }

    // ------------------------------------------------- tablas (con búsqueda)
    async function loadTableOptions() {
        if (state.tableOptions) return state.tableOptions;
        state.tableOptions = [];
        try {
            const conns = (await axios.get('/connections/list', { headers: { Accept: 'application/json' } })).data.connections || [];
            const conn = conns.find((c) => c.is_active) || conns[0];
            if (conn) {
                state.connId = conn.id;
                const { data } = await axios.get(`/connections/${conn.id}/schema/objects`, { params: { type: 'table', limit: 2000 } });
                // solo tablas vectorizadas: son las que la IA realmente conoce
                state.tableOptions = data.filter((o) => o.vectorized).map((o) => o.object_name);
                state.tablesTotal = data.length;
            }
        } catch (e) { /* base sin analizar: se escriben a mano */ }
        return state.tableOptions;
    }

    async function setupTablePicker(select, selected = []) {
        if (!select) return;
        const names = await loadTableOptions();
        select.innerHTML = [...new Set([...names, ...selected])].map((t) => `<option value="${esc(t)}" ${selected.includes(t) ? 'selected' : ''}>${esc(t)}</option>`).join('');
        if (window.ConceptPicker && await ConceptPicker.ensureSelect2()) {
            jQuery(select).select2({
                width: '100%', multiple: true, placeholder: select.dataset.placeholder || 'Tablas…',
                language: { noResults: () => 'No hay tablas vectorizadas con ese nombre', searching: () => 'Buscando…' },
            });
            jQuery(select).on('change', () => refreshRelated(select));
        }
        const hint = select.parentElement.querySelector('[data-tables-hint]');
        if (hint && !names.length) {
            hint.textContent = state.tablesTotal
                ? 'Ninguna tabla está vectorizada todavía: vectoriza el esquema en «Esquemas y Tablas» para poder elegirlas.'
                : 'No hay esquema analizado: analiza una base en «Esquemas y Tablas».';
        }
    }

    // Relaciones de las tablas elegidas: se ofrecen como sugerencia (el usuario decide si las agrega)
    async function refreshRelated(select) {
        const box = select.parentElement.querySelector('[data-related]');
        if (!box) return;
        const picked = pickedTables(select);
        if (!picked.length || !state.connId) { box.innerHTML = ''; return; }
        try {
            const { data } = await axios.get(`/connections/${state.connId}/schema/graph`, { params: { objects: picked.join(','), depth: 1, min_confidence: 0.6, limit: 60 } });
            const have = new Set(picked.map((t) => t.toLowerCase()));
            const vec = new Set((state.tableOptions || []).map((t) => t.toLowerCase()));
            const related = [...new Set((data.nodes || []).filter((n) => n.type === 'table').map((n) => n.name))]
                .filter((n) => !have.has(n.toLowerCase()) && vec.has(n.toLowerCase()));
            box.innerHTML = related.length ? `
                <div class="mt-1.5 text-[10px] text-slate-500">Relacionadas con las elegidas (clic para agregar solo las que apliquen a este concepto):
                    <button type="button" data-add-all class="ml-1 font-bold text-datamind-primary underline">agregar todas</button></div>
                <div class="flex flex-wrap gap-1 mt-1">${related.map((n) => `<button type="button" data-add="${esc(n)}" class="px-1.5 py-0.5 text-[10px] bg-white border border-dashed border-slate-300 text-slate-600 hover:border-datamind-primary hover:text-datamind-primary"><i class="fa-solid fa-plus"></i> ${esc(n)}</button>`).join('')}</div>` : '';
            const add = (names) => { const $s = jQuery(select); $s.val([...new Set([...(pickedTables(select)), ...names])]).trigger('change'); };
            box.querySelectorAll('[data-add]').forEach((b) => b.addEventListener('click', () => add([b.dataset.add])));
            box.querySelector('[data-add-all]')?.addEventListener('click', () => add(related));
        } catch (e) { box.innerHTML = ''; }
    }
    const pickedTables = (select) => Array.from(select.selectedOptions).map((o) => o.value.trim()).filter(Boolean);

    // ----------------------------------------------------------- acciones
    function bindDetail(c, terms, rules) {
        $('#dictEdit').addEventListener('click', async () => {
            const v = await ask('Editar concepto', [
                { name: 'name', label: 'Nombre', value: c.name, required: true },
                { name: 'description', label: 'Qué es', value: c.description || '', textarea: true },
            ]);
            if (!v) return;
            try { await http.patch(`/concepts/${c.id}`, { name: v.name, description: v.description || null }); toastOk('Concepto actualizado.'); await loadConcepts(c.id); } catch (e) { showError(e); }
        });
        $('#dictDelete').addEventListener('click', async () => {
            if (!(await confirmDanger(`Se eliminará «${c.name}» con sus términos y sus ${rules.length} regla(s). La IA dejará de usarlo.`))) return;
            try { await http.delete(`/concepts/${c.id}`); toastOk('Concepto eliminado.'); state.selectedId = null; await loadConcepts(); } catch (e) { showError(e); }
        });

        const termForm = (t) => ask(t ? 'Editar término' : 'Nuevo término', [
            { name: 'term', label: 'Palabra que usan los usuarios', value: t?.term, placeholder: 'liberado', required: true },
            { name: 'meaning', label: 'Qué significa', value: t?.meaning, placeholder: 'Rollo aprobado por calidad', required: true },
            { name: 'synonyms', label: 'También dicen (separado por comas)', value: (t?.synonyms || []).join(', '), placeholder: 'liberada, aprobado, aprobada' },
        ]);
        $('#dictAddTerm').addEventListener('click', async () => {
            const v = await termForm(null);
            if (!v) return;
            try { await http.post(`/concepts/${c.id}/lexicon`, { term: v.term, meaning: v.meaning, synonyms: csv(v.synonyms) }); toastOk('Término guardado.'); await loadConcepts(c.id); } catch (e) { showError(e); }
        });
        $('#dictTerms').addEventListener('click', async (e) => {
            const row = e.target.closest('[data-term]');
            if (!row) return;
            const t = terms.find((x) => x.id === row.dataset.term);
            if (e.target.closest('.term-edit')) {
                const v = await termForm(t);
                if (!v) return;
                try { await http.patch(`/lexicon/${t.id}`, { term: v.term, meaning: v.meaning, synonyms: csv(v.synonyms) }); toastOk('Término actualizado.'); await loadConcepts(c.id); } catch (err) { showError(err); }
            } else if (e.target.closest('.term-del')) {
                if (!(await confirmDanger(`Se eliminará el término «${t.term}».`))) return;
                try { await http.delete(`/lexicon/${t.id}`); await loadConcepts(c.id); } catch (err) { showError(err); }
            }
        });

        $('#newRuleSave').addEventListener('click', async () => {
            const text = $('#newRuleText').value.trim();
            if (text.length < 3) { showError({ message: 'Escribe la regla con tus propias palabras.' }); return; }
            const btn = $('#newRuleSave'); btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Guardando…';
            try {
                await http.post(`/concepts/${c.id}/rules`, { text, tables: pickedTables($('#newRuleTables')), is_active: true });
                toastOk('Regla guardada y vectorizada: la IA ya puede usarla.');
                await loadConcepts(c.id);
            } catch (e) { showError(e); btn.disabled = false; btn.textContent = 'Guardar regla'; }
        });

        $('#dictRules').addEventListener('click', async (e) => {
            const card = e.target.closest('[data-rule]');
            if (!card) return;
            const r = rules.find((x) => x.id === card.dataset.rule);
            if (e.target.closest('.rule-edit')) {
                const v = await ask('Editar regla', [{ name: 'text', label: 'Regla en texto humano', value: r.text, textarea: true, rows: 5, required: true }]);
                if (!v) return;
                try { await http.patch(`/rules/${r.id}`, { text: v.text }); toastOk('Regla actualizada.'); await loadConcepts(c.id); } catch (err) { showError(err); }
            } else if (e.target.closest('.rule-del')) {
                if (!(await confirmDanger('Se eliminará esta regla y la IA dejará de usarla.'))) return;
                try { await http.delete(`/rules/${r.id}`); await loadConcepts(c.id); } catch (err) { showError(err); }
            }
        });
        $('#dictRules').addEventListener('change', async (e) => {
            const box = e.target.closest('.rule-active');
            if (!box) return;
            const card = box.closest('[data-rule]');
            try { await http.patch(`/rules/${card.dataset.rule}`, { is_active: box.checked }); toastOk(box.checked ? 'Regla activada.' : 'Regla desactivada: ya no se usa en el chat.'); await loadConcepts(c.id); } catch (err) { showError(err); box.checked = !box.checked; }
        });
    }

    // ------------------------------------------------- probar una pregunta
    $('#dictTestForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const out = $('#dictTestResult'), btn = $('#dictTestBtn');
        btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i>';
        try {
            const { data } = await http.post('/interpret', { question: $('#dictTestInput').value.trim() });
            const list = (items, empty) => items.length ? `<ul class="list-disc ml-5 space-y-0.5">${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : `<p class="text-slate-400">${empty}</p>`;
            out.classList.remove('hidden');
            out.innerHTML = `
                <div><b class="text-slate-700">Palabras reconocidas</b>${list(data.glossary, 'Ninguna palabra del diccionario aparece en la pregunta.')}</div>
                <div><b class="text-slate-700">Reglas que usaría</b>${list(data.rules, 'Ninguna regla aplica a esta pregunta.')}</div>
                ${data.tables.length ? `<div><b class="text-slate-700">Tablas sugeridas</b> <span class="text-slate-600">${esc(data.tables.join(', '))}</span></div>` : ''}
                ${data.semantic ? '' : '<p class="text-amber-700"><i class="fa-solid fa-triangle-exclamation"></i> No hay motor de embeddings disponible: solo se usaron las palabras exactas, no las parecidas por significado.</p>'}`;
        } catch (err) { showError(err); } finally { btn.disabled = false; btn.textContent = 'Probar'; }
    });

    loadConcepts();
})();
