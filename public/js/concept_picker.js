/**
 * Selector con búsqueda de Nodo para los formularios de enseñanza (spec 019).
 *
 *   ConceptPicker.init({
 *       node: '#trainingNodeSelect',            // <select> de nodos
 *       concept: '#trainingConceptSelect',      // <select> de conceptos (conserva el id y el name="concept_id")
 *       createNode: '#btnCreateNode',           // botón «Crear nodo»  (opcional)
 *       createConcept: '#btnOpenConceptModal',  // botón «Crear nuevo» concepto (opcional)
 *   });
 *
 * Usa Select2 (local) para que ambas listas sean buscables y crea nodos y conceptos con un formulario propio.
 */
(function () {
    'use strict';

    const BASE = '/training/knowledge-graph';
    const csrf = () => document.querySelector('meta[name="csrf-token"]')?.content || '';
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const toastOk = (m) => (window.toastr ? toastr.success(m) : console.log(m));
    const toastErr = (m) => (window.toastr ? toastr.error(m) : alert(m));

    async function api(method, path, body) {
        const res = await fetch(BASE + path, {
            method,
            headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf() },
            body: body ? JSON.stringify(body) : undefined,
        });
        let data = null;
        try { data = await res.json(); } catch (e) { /* sin cuerpo */ }
        if (!res.ok) throw new Error(data?.message || data?.detail || `Error ${res.status}`);
        return data;
    }

    // ---- Select2 local (se carga solo una vez) ----
    let select2Ready = null;
    function ensureSelect2() {
        if (window.jQuery && jQuery.fn.select2) return Promise.resolve(true);
        if (select2Ready) return select2Ready;
        select2Ready = new Promise((resolve) => {
            if (!document.querySelector('link[data-select2]')) {
                const css = document.createElement('link');
                css.rel = 'stylesheet'; css.href = '/css/global_styles/select2.min.css'; css.dataset.select2 = '1';
                document.head.appendChild(css);
                const style = document.createElement('style');
                style.textContent = `
                    .select2-container { font-size: 12px; }
                    .select2-container--default .select2-selection--single { height: 32px; border: 1px solid #cbd5e1; border-radius: 0; }
                    .select2-container--default .select2-selection--single .select2-selection__rendered { line-height: 30px; color: #1e293b; }
                    .select2-container--default .select2-selection--single .select2-selection__arrow { height: 30px; }
                    .select2-container--default.select2-container--focus .select2-selection--single { border-color: #0476D9; }
                    .select2-dropdown { border: 1px solid #cbd5e1; border-radius: 0; z-index: 10000; }
                    .select2-container--default .select2-results__option--highlighted[aria-selected] { background: #0476D9; }
                    .select2-search--dropdown .select2-search__field { border: 1px solid #cbd5e1; font-size: 12px; padding: 4px 6px; }`;
                document.head.appendChild(style);
            }
            const js = document.createElement('script');
            js.src = '/js/global_js/select2.min.js';
            js.onload = () => resolve(!!(window.jQuery && jQuery.fn.select2));
            js.onerror = () => resolve(false);
            document.head.appendChild(js);
        });
        return select2Ready;
    }

    function enhance(select, placeholder) {
        if (!select) return;
        if (window.jQuery && jQuery.fn.select2) {
            const $s = jQuery(select);
            if ($s.hasClass('select2-hidden-accessible')) $s.select2('destroy');
            $s.select2({
                width: '100%', placeholder, allowClear: false, language: {
                    noResults: () => 'Sin resultados', searching: () => 'Buscando…', inputTooShort: () => '',
                },
            });
        }
    }

    function fill(select, items, placeholder, selected) {
        if (!select) return;
        select.innerHTML = `<option value="">${esc(placeholder)}</option>` +
            items.map((i) => `<option value="${esc(i.id)}">${esc(i.name)}</option>`).join('');
        if (selected) select.value = selected;
        if (window.jQuery && jQuery.fn.select2) jQuery(select).trigger('change.select2');
    }

    // ---- formulario de creación (nodo o concepto) ----
    function askForm({ title, icon, nameLabel, namePlaceholder, descPlaceholder, extraHtml = '' }) {
        return new Promise((resolve) => {
            const wrap = document.createElement('div');
            wrap.className = 'fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4';
            wrap.style.zIndex = 9999;
            wrap.innerHTML = `
                <div class="bg-white border border-slate-200 w-full max-w-md shadow-xl">
                    <div class="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                        <h3 class="text-sm font-bold text-slate-900"><i class="fa-solid ${icon} mr-1 text-datamind-primary"></i> ${esc(title)}</h3>
                        <button type="button" data-x class="text-slate-400 hover:text-slate-700"><i class="fa-solid fa-xmark"></i></button>
                    </div>
                    <form class="p-4 space-y-3">
                        ${extraHtml}
                        <div><label class="block text-xs font-bold text-slate-700 mb-1">${esc(nameLabel)} *</label>
                            <input name="name" required maxlength="150" placeholder="${esc(namePlaceholder)}" class="w-full px-3 py-1.5 border border-slate-300 text-xs"></div>
                        <div><label class="block text-xs font-bold text-slate-700 mb-1">Descripción</label>
                            <textarea name="description" rows="3" placeholder="${esc(descPlaceholder)}" class="w-full px-3 py-1.5 border border-slate-300 text-xs"></textarea></div>
                        <div class="pt-1 flex justify-end gap-2">
                            <button type="button" data-x class="px-3 py-1.5 bg-white border border-slate-300 text-xs font-semibold text-slate-700">Cancelar</button>
                            <button type="submit" class="px-3 py-1.5 bg-datamind-primary text-white text-xs font-bold">Guardar</button>
                        </div>
                    </form>
                </div>`;
            document.body.appendChild(wrap);
            const close = (v) => { wrap.remove(); resolve(v); };
            wrap.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', () => close(null)));
            wrap.querySelector('form').addEventListener('submit', (e) => {
                e.preventDefault();
                const f = e.target;
                close({ name: f.name.value.trim(), description: f.description.value.trim() || null });
            });
            wrap.querySelector('[name="name"]').focus();
        });
    }

    const pickers = [];

    async function init(cfg) {
        const nodeSel = document.querySelector(cfg.node);
        const conceptSel = cfg.concept ? document.querySelector(cfg.concept) : null;   // el concepto es opcional (ya no pertenece al nodo)
        if (!nodeSel) return null;
        await ensureSelect2();

        const state = { nodes: [], concepts: [] };
        const api_ = {
            get nodeId() { return nodeSel.value; },
            get conceptId() { return conceptSel.value; },
            async loadNodes(selected) {
                try {
                    const data = await api('GET', '/graph');
                    state.nodes = (data.nodes || []).map((n) => ({ id: n.id, name: n.name, count: n.concept_count }));
                } catch (e) { state.nodes = []; toastErr('No se pudieron cargar los nodos: ' + e.message); }
                fill(nodeSel, state.nodes, 'Selecciona un nodo…', selected);
                if (!selected && state.nodes.length === 1) { nodeSel.value = state.nodes[0].id; }
                if (conceptSel) await api_.loadConcepts(null);
            },
            async loadConcepts(selected) {
                state.concepts = [];
                if (nodeSel.value) {
                    try { state.concepts = (await api('GET', `/nodes/${nodeSel.value}/concepts`)).map((c) => ({ id: c.id, name: c.name })); }
                    catch (e) { toastErr('No se pudieron cargar los conceptos: ' + e.message); }
                }
                fill(conceptSel, state.concepts, nodeSel.value ? 'Selecciona un concepto…' : 'Primero elige un nodo…', selected);
                conceptSel.disabled = !nodeSel.value;
                if (window.jQuery && jQuery.fn.select2) jQuery(conceptSel).trigger('change.select2');
            },
            async createNode() {
                const v = await askForm({ title: 'Nuevo nodo', icon: 'fa-cube', nameLabel: 'Nombre del nodo', namePlaceholder: 'Ej. Producción', descPlaceholder: 'Qué área del negocio agrupa este nodo' });
                if (!v) return;
                try {
                    const node = await api('POST', '/nodes', { name: v.name, description: v.description, allowed_tables: [] });
                    toastOk('Nodo creado.');
                    await api_.loadNodes(node.id);
                    nodeSel.value = node.id;
                    if (window.jQuery && jQuery.fn.select2) jQuery(nodeSel).trigger('change.select2');
                    if (conceptSel) await api_.loadConcepts(null);
                } catch (e) { toastErr(e.message); }
            },
            async createConcept() {
                if (!nodeSel.value) { toastErr('Primero elige (o crea) el nodo al que pertenecerá el concepto.'); return; }
                const nodeName = state.nodes.find((n) => n.id === nodeSel.value)?.name || '';
                const v = await askForm({
                    title: 'Nuevo concepto', icon: 'fa-tags', nameLabel: 'Nombre del concepto', namePlaceholder: 'Ej. Movimiento por OP',
                    descPlaceholder: 'Describe qué abarca este concepto para que la IA lo diferencie…',
                    extraHtml: `<div class="text-xs text-slate-600 bg-slate-50 border border-slate-200 px-3 py-1.5"><i class="fa-solid fa-cube text-datamind-primary"></i> Nodo: <b>${esc(nodeName)}</b></div>`,
                });
                if (!v) return;
                try {
                    const c = await api('POST', `/nodes/${nodeSel.value}/concepts`, { name: v.name, description: v.description });
                    toastOk('Concepto creado.');
                    await api_.loadConcepts(c.id);
                    conceptSel.value = c.id;
                    if (window.jQuery && jQuery.fn.select2) jQuery(conceptSel).trigger('change.select2');
                    conceptSel.dispatchEvent(new Event('change', { bubbles: true }));
                } catch (e) { toastErr(e.message); }
            },
        };

        const onNodeChange = () => { if (conceptSel) api_.loadConcepts(null); };
        if (window.jQuery && jQuery.fn.select2) {
            enhance(nodeSel, 'Selecciona un nodo…');
            if (conceptSel) enhance(conceptSel, 'Selecciona un concepto…');
            jQuery(nodeSel).on('change', onNodeChange);
        } else {
            nodeSel.addEventListener('change', onNodeChange);
        }
        if (cfg.createNode) document.querySelector(cfg.createNode)?.addEventListener('click', api_.createNode);
        if (cfg.createConcept) document.querySelector(cfg.createConcept)?.addEventListener('click', api_.createConcept);

        await api_.loadNodes(null);
        pickers.push(api_);
        return api_;
    }

    window.ConceptPicker = { init, all: () => pickers, ensureSelect2, enhance };
})();
