/**
 * Centro de Aprendizaje: grafo de conocimiento de negocio (spec 019).
 * Lienzo de nodos (sin dependencias externas), panel de conceptos/léxico y modal único de enseñanza.
 */
(function () {
    'use strict';

    const app = document.getElementById('kgApp');
    if (!app) return;

    const BASE = app.dataset.baseUrl;
    let connections = [];
    try { connections = JSON.parse(app.dataset.connections || '[]') || []; } catch (e) { connections = []; }

    const http = axios.create({
        baseURL: BASE,
        headers: {
            'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.content || '',
            'Accept': 'application/json',
        },
    });

    const TYPE_LABELS = {
        composite_query: 'Consulta Compuesta',
        code_state: 'Códigos y Estados',
        sql_example: 'SQL Ejemplo',
        formula_kpi: 'Fórmula / KPI',
    };
    const STATUS_LABELS = { active: 'Activa', draft: 'Borrador', archived: 'Archivada' };
    const POS_KEY = 'kg_node_positions_v1';

    const state = {
        nodes: [],
        edges: [],
        selectedNodeId: null,
        connectFrom: null,
        connectMode: false,
        positions: JSON.parse(localStorage.getItem(POS_KEY) || '{}'),
        teachType: 'composite_query',
    };

    // ---------------- utilidades ----------------
    const $ = (sel, root = document) => root.querySelector(sel);
    const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const csv = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);
    const lines = (s) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean);

    function errMsg(err) {
        return err?.response?.data?.message || err?.response?.data?.detail || err?.message || 'Error inesperado.';
    }
    function toastOk(msg) { (window.toastr ? toastr.success(msg) : console.log(msg)); }
    function showError(err) {
        if (window.Swal) Swal.fire({ icon: 'error', title: 'No se pudo completar', text: errMsg(err) });
        else alert(errMsg(err));
    }
    async function confirmDanger(text, confirmText = 'Sí, eliminar') {
        if (!window.Swal) return confirm(text);
        const r = await Swal.fire({ icon: 'warning', title: '¿Estás seguro?', text, showCancelButton: true, confirmButtonText: confirmText, cancelButtonText: 'Cancelar', confirmButtonColor: '#e11d48' });
        return r.isConfirmed;
    }
    async function prompt2(title, fields) {
        const html = fields.map((f) => `
            <label style="display:block;text-align:left;font-size:11px;font-weight:700;margin-top:8px">${esc(f.label)}
              ${f.textarea
                ? `<textarea id="sw_${f.name}" class="swal2-textarea" style="margin:4px 0 0;width:100%">${esc(f.value || '')}</textarea>`
                : `<input id="sw_${f.name}" class="swal2-input" style="margin:4px 0 0;width:100%" value="${esc(f.value || '')}" placeholder="${esc(f.placeholder || '')}">`}
            </label>`).join('');
        const r = await Swal.fire({
            title, html, showCancelButton: true, confirmButtonText: 'Guardar', cancelButtonText: 'Cancelar', focusConfirm: false,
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

    // ---------------- lienzo ----------------
    const canvas = $('#kgCanvas');
    const svg = $('#kgEdges');

    function nodePos(node) {
        if (!state.positions[node.id]) {
            // primer hueco libre de la cuadrícula que no choque con nodos ya ubicados
            const taken = state.nodes.filter((n) => n.id !== node.id && state.positions[n.id]).map((n) => state.positions[n.id]);
            for (let i = 0; i < 200; i++) {
                const cand = { x: 60 + (i % 4) * 300, y: 60 + Math.floor(i / 4) * 180 };
                if (!taken.some((p) => Math.abs(p.x - cand.x) < 260 && Math.abs(p.y - cand.y) < 150)) {
                    state.positions[node.id] = cand;
                    break;
                }
            }
            savePositions();
        }
        return state.positions[node.id];
    }
    function savePositions() { localStorage.setItem(POS_KEY, JSON.stringify(state.positions)); }

    // Si dos nodos quedaron encimados (posiciones antiguas), se separan en el primer hueco libre
    function separateOverlaps() {
        const placed = [];
        state.nodes.forEach((n) => {
            let p = nodePos(n);
            const clash = (q) => placed.some((o) => Math.abs(o.x - q.x) < 230 && Math.abs(o.y - q.y) < 110);
            if (clash(p)) {
                for (let i = 0; i < 200; i++) {
                    const cand = { x: 60 + (i % 4) * 300, y: 60 + Math.floor(i / 4) * 180 };
                    if (!clash(cand)) { p = state.positions[n.id] = cand; savePositions(); break; }
                }
            }
            placed.push(p);
        });
    }

    function renderCanvas() {
        separateOverlaps();
        $$('.kg-node', canvas).forEach((el) => el.remove());
        $('#kgEmpty').classList.toggle('hidden', state.nodes.length > 0);

        state.nodes.forEach((node) => {
            const p = nodePos(node);
            const el = document.createElement('div');
            el.className = 'kg-node absolute w-60 bg-white border-2 shadow-sm cursor-grab select-none ' +
                (node.id === state.selectedNodeId ? 'border-datamind-primary' : 'border-slate-300') +
                (node.id === state.connectFrom ? ' ring-4 ring-amber-300' : '');
            el.style.left = p.x + 'px';
            el.style.top = p.y + 'px';
            el.dataset.id = node.id;
            el.innerHTML = `
                <div class="px-3 py-2 border-b border-slate-200 bg-slate-50 flex items-center gap-2">
                    <i class="fa-solid fa-cube text-datamind-primary"></i>
                    <span class="text-xs font-bold text-slate-800 truncate">${esc(node.name)}</span>
                    ${node.is_active ? '' : '<span class="ml-auto text-[9px] font-bold text-slate-400">INACTIVO</span>'}
                </div>
                <div class="px-3 py-2 text-[11px] text-slate-600 space-y-0.5">
                    <div><i class="fa-solid fa-lightbulb w-4 text-amber-500"></i> ${node.concept_count} concepto(s)</div>
                    ${node.description ? `<div class="text-slate-500 line-clamp-2">${esc(node.description)}</div>` : ''}
                </div>`;
            enableDrag(el, node);
            canvas.appendChild(el);
        });
        renderEdges();
    }

    function nodeCenter(id) {
        const el = canvas.querySelector(`.kg-node[data-id="${id}"]`);
        if (!el) return null;
        return { x: el.offsetLeft + el.offsetWidth / 2, y: el.offsetTop + el.offsetHeight / 2, w: el.offsetWidth, h: el.offsetHeight };
    }

    function edgePoint(from, to) {
        // punto en el borde del rectángulo "from" en dirección a "to"
        const dx = to.x - from.x, dy = to.y - from.y;
        if (!dx && !dy) return from;
        const sx = (from.w / 2) / Math.abs(dx || 1e-9), sy = (from.h / 2) / Math.abs(dy || 1e-9);
        const s = Math.min(sx, sy);
        return { x: from.x + dx * s, y: from.y + dy * s };
    }

    function renderEdges() {
        $$('.kg-edge', svg).forEach((el) => el.remove());
        const pairCount = new Map(), pairSeen = new Map();
        const pairKey = (e) => [e.source_node_id, e.target_node_id].sort().join('|');
        state.edges.forEach((e) => pairCount.set(pairKey(e), (pairCount.get(pairKey(e)) || 0) + 1));

        state.edges.forEach((edge) => {
            const a = nodeCenter(edge.source_node_id), b = nodeCenter(edge.target_node_id);
            if (!a || !b) return;
            const p1 = edgePoint(a, b), p2 = edgePoint(b, a);
            const gap = Math.hypot(p2.x - p1.x, p2.y - p1.y);
            const k = pairKey(edge), idx = pairSeen.get(k) || 0; pairSeen.set(k, idx + 1);
            // curva cuando hay varias relaciones entre el mismo par o los nodos casi se tocan
            let d = `M${p1.x},${p1.y} L${p2.x},${p2.y}`, lx = (p1.x + p2.x) / 2, ly = (p1.y + p2.y) / 2 - 6;
            const bend = (idx - (pairCount.get(k) - 1) / 2) * 40 + (gap < 40 ? -60 : 0);
            if (bend !== 0 || gap < 40) {
                const mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
                const dx = p2.x - p1.x, dy = p2.y - p1.y, len = Math.hypot(dx, dy) || 1;
                const cx = mx - (dy / len) * (bend || -60), cy = my + (dx / len) * (bend || -60);
                d = `M${p1.x},${p1.y} Q${cx},${cy} ${p2.x},${p2.y}`;
                lx = (p1.x + 2 * cx + p2.x) / 4; ly = (p1.y + 2 * cy + p2.y) / 4 - 6;
            }
            const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
            g.setAttribute('class', 'kg-edge');
            g.innerHTML = `
                <path d="${d}" fill="none" stroke="#64748b" stroke-width="2.5" marker-end="url(#kgArrow)"></path>
                <text x="${lx}" y="${ly}" text-anchor="middle" font-size="11" fill="#475569"
                      style="paint-order:stroke;stroke:#f8fafc;stroke-width:4px">${esc(edge.relation)}</text>`;
            // zona de clic ancha e invisible: clic sobre la línea = desconectar
            const hit = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            hit.setAttribute('d', d);
            hit.setAttribute('fill', 'none');
            hit.setAttribute('stroke', 'transparent');
            hit.setAttribute('stroke-width', 16);
            hit.style.pointerEvents = 'stroke';
            hit.style.cursor = 'pointer';
            const tip = document.createElementNS('http://www.w3.org/2000/svg', 'title');
            tip.textContent = 'Clic para desconectar';
            hit.appendChild(tip);
            hit.addEventListener('mouseenter', () => g.querySelector('path').setAttribute('stroke', '#e11d48'));
            hit.addEventListener('mouseleave', () => g.querySelector('path').setAttribute('stroke', '#64748b'));
            hit.addEventListener('click', (ev) => { ev.stopPropagation(); disconnectEdge(edge); });
            g.appendChild(hit);
            svg.appendChild(g);
        });
    }

    async function disconnectEdge(edge) {
        const name = (id) => state.nodes.find((n) => n.id === id)?.name || '?';
        const ok = await confirmDanger(`Se desconectarán «${name(edge.source_node_id)}» → «${name(edge.target_node_id)}» (${edge.relation}). Los nodos y sus conceptos no se borran.`, 'Sí, desconectar');
        if (!ok) return;
        try {
            await http.delete(`/edges/${edge.id}`);
            toastOk('Nodos desconectados.');
            await loadGraph();
        } catch (err) { showError(err); }
    }

    function enableDrag(el, node) {
        el.addEventListener('mousedown', (ev) => {
            if (ev.button !== 0) return;
            const startX = ev.clientX, startY = ev.clientY;
            const start = state.positions[node.id] || { x: el.offsetLeft, y: el.offsetTop };
            let cur = { x: start.x, y: start.y }, moved = false;
            el.classList.add('cursor-grabbing');
            const onMove = (e) => {
                const dx = e.clientX - startX, dy = e.clientY - startY;
                if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
                cur = { x: Math.max(0, start.x + dx), y: Math.max(0, start.y + dy) };
                el.style.left = cur.x + 'px';
                el.style.top = cur.y + 'px';
                renderEdges();
            };
            const onUp = () => {
                document.removeEventListener('mousemove', onMove);
                document.removeEventListener('mouseup', onUp);
                el.classList.remove('cursor-grabbing');
                if (moved) {
                    state.positions[node.id] = cur;
                    savePositions();
                } else {
                    onNodeClick(node);
                }
            };
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        });
    }

    async function onNodeClick(node) {
        if (state.connectMode) {
            if (!state.connectFrom) {
                state.connectFrom = node.id;
                renderCanvas();
                return;
            }
            if (state.connectFrom === node.id) return;
            const source = state.connectFrom;
            setConnectMode(false);
            const r = window.Swal ? await prompt2('Relación entre nodos', [{ name: 'relation', label: 'Relación (ej. alimenta, depende de)', value: 'relacionado' }]) : { relation: 'relacionado' };
            if (!r) return;
            try {
                await http.post(`/nodes/${source}/edges`, { target_node_id: node.id, relation: r.relation || 'relacionado' });
                toastOk('Nodos conectados.');
                await loadGraph();
            } catch (err) { showError(err); }
            return;
        }
        openNodePanel(node.id);
    }

    function setConnectMode(on) {
        state.connectMode = on;
        state.connectFrom = null;
        $('#kgConnectHint').classList.toggle('hidden', !on);
        renderCanvas();
    }

    // ---------------- datos ----------------
    async function loadGraph() {
        try {
            const { data } = await http.get('/graph');
            state.nodes = data.nodes || [];
            state.edges = data.edges || [];
            renderCanvas();
            fillNodeSelect($('#kgFilterNode'), true);
            if (state.selectedNodeId) {
                if (state.nodes.some((n) => n.id === state.selectedNodeId)) await openNodePanel(state.selectedNodeId, true);
                else closeNodePanel();
            }
        } catch (err) { showError(err); }
    }

    // Select2 (selector con búsqueda) cuando está cargado; si no, queda el <select> normal
    function refreshPicker(select) {
        if (window.jQuery && jQuery.fn.select2 && jQuery(select).hasClass('select2-hidden-accessible')) jQuery(select).trigger('change.select2');
    }

    function fillNodeSelect(select, withAll) {
        const current = select.value;
        select.innerHTML = (withAll ? '<option value="">Todos</option>' : '<option value="">— Selecciona un nodo —</option>') +
            state.nodes.map((n) => `<option value="${n.id}">${esc(n.name)}</option>`).join('');
        if ([...select.options].some((o) => o.value === current)) select.value = current;
        refreshPicker(select);
    }

    async function fillConceptSelect(select, nodeId, withAll) {
        select.innerHTML = withAll ? '<option value="">Todos</option>' : '<option value="">— Selecciona un concepto —</option>';
        if (!nodeId) return [];
        try {
            const { data } = await http.get(`/nodes/${nodeId}/concepts`);
            select.innerHTML += data.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
            if (!data.length && !withAll) select.options[0].text = 'Este nodo no tiene conceptos: asígnalos o crea uno con «+ Concepto»';
            refreshPicker(select);
            return data;
        } catch (err) { showError(err); return []; }
    }

    // ---------------- panel del nodo ----------------
    const panel = $('#kgNodePanel');
    const nodeForm = $('#kgNodeForm');

    function fillConnections() {
        const sel = nodeForm.elements.connection_id;
        sel.innerHTML = '<option value="">— Sin restricción —</option>' +
            connections.map((c) => `<option value="${esc(c.id)}">${esc(c.name)} (${esc(String(c.engine || '').toUpperCase())})</option>`).join('');
    }

    async function openNodePanel(nodeId, keepScroll) {
        const node = state.nodes.find((n) => n.id === nodeId);
        if (!node) return;
        state.selectedNodeId = nodeId;
        panel.classList.remove('hidden');
        panel.classList.add('flex');
        if (!keepScroll) renderCanvas();
        nodeForm.elements.id.value = node.id;
        nodeForm.elements.name.value = node.name;
        nodeForm.elements.description.value = node.description || '';
        nodeForm.elements.scope_description.value = node.scope_description || '';
        nodeForm.elements.connection_id.value = node.connection_id || '';
        $('#kgDeleteNode').classList.remove('hidden');
        $('#kgConceptsSection').classList.remove('hidden');
        renderNodeEdges(node);
        await renderConcepts(node.id);
    }

    function openNewNodePanel() {
        state.selectedNodeId = null;
        renderCanvas();
        panel.classList.remove('hidden');
        panel.classList.add('flex');
        nodeForm.reset();
        nodeForm.elements.id.value = '';
        $('#kgDeleteNode').classList.add('hidden');
        $('#kgConceptsSection').classList.add('hidden');
        $('#kgNodeEdges').innerHTML = '';
        nodeForm.elements.name.focus();
    }

    function closeNodePanel() {
        state.selectedNodeId = null;
        panel.classList.add('hidden');
        panel.classList.remove('flex');
        renderCanvas();
    }

    function renderNodeEdges(node) {
        const name = (id) => esc(state.nodes.find((n) => n.id === id)?.name || '?');
        const mine = state.edges.filter((e) => e.source_node_id === node.id || e.target_node_id === node.id);
        $('#kgNodeEdges').innerHTML = mine.length ? '<p class="font-bold text-[10px] uppercase text-slate-500 mt-2">Conexiones</p>' + mine.map((e) => `
            <div class="flex items-center gap-1">
                <span>${name(e.source_node_id)} <i class="fa-solid fa-arrow-right text-slate-400"></i> ${name(e.target_node_id)} <em class="text-slate-400">(${esc(e.relation)})</em></span>
                <button type="button" class="kg-del-edge ml-auto text-rose-500" data-id="${e.id}" title="Quitar conexión"><i class="fa-solid fa-xmark"></i></button>
            </div>`).join('') : '';
    }

    // Tarjeta de un concepto. mode «node»: dentro de un nodo (se puede quitar de él); mode «catalog»: catálogo global.
    function conceptCardHtml(c, mode) {
        const names = (c.node_ids || []).map((id) => state.nodes.find((n) => n.id === id)?.name).filter(Boolean);
        const others = mode === 'node' ? names.filter((n) => n !== state.nodes.find((x) => x.id === state.selectedNodeId)?.name) : names;
        const chips = others.map((n) => `<span class="px-1.5 py-0.5 text-[10px] bg-slate-100 border border-slate-200 text-slate-600"><i class="fa-solid fa-cube text-datamind-primary"></i> ${esc(n)}</span>`).join(' ');
        const nodesLine = mode === 'node'
            ? (others.length ? `<div class="px-2.5 pt-1.5 flex flex-wrap items-center gap-1 text-[10px] text-slate-400">También en: ${chips}</div>` : '')
            : `<div class="px-2.5 pt-1.5 flex flex-wrap items-center gap-1 text-[10px] text-slate-400">${names.length ? 'Nodos: ' + chips : '<span class="text-amber-600"><i class="fa-solid fa-triangle-exclamation"></i> Sin asignar a ningún nodo</span>'}</div>`;
        return `
            <div class="border border-slate-200 bg-white" data-concept="${c.id}">
                <div class="flex items-center gap-2 px-2.5 py-2 bg-slate-50">
                    <button type="button" class="kg-toggle-concept text-left flex-1 text-xs font-bold text-slate-800">
                        <i class="fa-solid fa-chevron-right text-[9px] mr-1"></i>${esc(c.name)}
                        <span class="ml-1 text-[10px] font-normal text-slate-500">${c.lexicon_count} término(s)</span>
                    </button>
                    ${mode === 'catalog' ? '<button type="button" class="kg-assign-concept text-slate-400 hover:text-datamind-primary" title="Asignar a nodos"><i class="fa-solid fa-cube text-[10px]"></i></button>' : ''}
                    <button type="button" class="kg-edit-concept text-slate-400 hover:text-slate-700" title="Editar"><i class="fa-solid fa-pen text-[10px]"></i></button>
                    ${mode === 'node'
                        ? '<button type="button" class="kg-unassign-concept text-slate-400 hover:text-rose-600" title="Quitar de este nodo (el concepto sigue existiendo)"><i class="fa-solid fa-link-slash text-[10px]"></i></button>'
                        : '<button type="button" class="kg-del-concept text-slate-400 hover:text-rose-600" title="Eliminar el concepto"><i class="fa-solid fa-trash text-[10px]"></i></button>'}
                </div>
                ${nodesLine}
                ${c.description ? `<p class="px-2.5 pt-1.5 text-[11px] text-slate-500">${esc(c.description)}</p>` : ''}
                <div class="kg-lexicon hidden p-2.5 space-y-1.5"></div>
            </div>`;
    }

    async function renderConcepts(nodeId) {
        const list = $('#kgConceptList');
        list.innerHTML = '<p class="text-xs text-slate-400">Cargando…</p>';
        let concepts = [];
        try { concepts = (await http.get(`/nodes/${nodeId}/concepts`)).data; } catch (err) { showError(err); }
        list._concepts = concepts;
        list.innerHTML = concepts.length
            ? concepts.map((c) => conceptCardHtml(c, 'node')).join('')
            : '<p class="text-xs text-slate-400">Este nodo aún no tiene conceptos. Asigna uno existente o crea uno nuevo.</p>';
        loadAssignable(nodeId);
    }

    // Conceptos existentes que aún no están en el nodo (selector con búsqueda)
    async function loadAssignable(nodeId) {
        const sel = $('#kgAssignConcept');
        let items = [];
        try { items = (await http.get('/concepts', { params: { unassigned_to: nodeId } })).data; } catch (err) { /* sin permisos */ }
        sel.innerHTML = `<option value="">${items.length ? 'Asignar un concepto existente…' : 'No hay más conceptos por asignar'}</option>` +
            items.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
        sel.disabled = !items.length;
        $('#kgBtnAssign').disabled = !items.length;
        if (window.jQuery && jQuery.fn.select2 && jQuery(sel).hasClass('select2-hidden-accessible')) jQuery(sel).trigger('change.select2');
    }

    // Catálogo global de conceptos
    async function renderAllConcepts() {
        const box = $('#kgAllConcepts');
        box.innerHTML = '<p class="text-xs text-slate-400">Cargando…</p>';
        let concepts = [];
        try { concepts = (await http.get('/concepts', { params: { q: $('#kgConceptSearch').value.trim() || undefined } })).data; } catch (err) { showError(err); }
        box._concepts = concepts;
        box.innerHTML = concepts.length
            ? concepts.map((c) => conceptCardHtml(c, 'catalog')).join('')
            : '<p class="text-xs text-slate-400">No hay conceptos todavía. Crea el primero con «Nuevo concepto».</p>';
    }

    // Diálogo para asignar un concepto a uno o varios nodos
    function assignDialog(concept) {
        return new Promise((resolve) => {
            const current = new Set(concept.node_ids || []);
            const wrap = document.createElement('div');
            wrap.className = 'fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4';
            wrap.style.zIndex = 9999;
            wrap.innerHTML = `
                <div class="bg-white border border-slate-200 w-full max-w-md shadow-xl">
                    <div class="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                        <h3 class="text-sm font-bold text-slate-900"><i class="fa-solid fa-cube text-datamind-primary mr-1"></i> Asignar «${esc(concept.name)}» a nodos</h3>
                        <button type="button" data-x class="text-slate-400 hover:text-slate-700"><i class="fa-solid fa-xmark"></i></button>
                    </div>
                    <div class="p-4 space-y-2 max-h-80 overflow-y-auto">
                        ${state.nodes.length ? state.nodes.map((n) => `
                            <label class="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                                <input type="checkbox" value="${n.id}" ${current.has(n.id) ? 'checked' : ''}> ${esc(n.name)}
                            </label>`).join('') : '<p class="text-xs text-slate-500">Aún no hay nodos. Crea uno en la pestaña Nodos.</p>'}
                    </div>
                    <div class="px-4 py-3 border-t border-slate-200 flex justify-end gap-2">
                        <button type="button" data-x class="px-3 py-1.5 bg-white border border-slate-300 text-xs font-semibold text-slate-700">Cancelar</button>
                        <button type="button" data-save class="px-3 py-1.5 bg-datamind-primary text-white text-xs font-bold">Guardar asignación</button>
                    </div>
                </div>`;
            document.body.appendChild(wrap);
            const close = (v) => { wrap.remove(); resolve(v); };
            wrap.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', () => close(null)));
            wrap.querySelector('[data-save]').addEventListener('click', () => close($$('input:checked', wrap).map((i) => i.value)));
        });
    }

    async function refreshConceptViews() {
        await loadGraph();
        if (!$('#kgConceptsPane').classList.contains('hidden')) await renderAllConcepts();
    }

    async function renderLexicon(box, conceptId) {
        box.innerHTML = '<p class="text-xs text-slate-400">Cargando…</p>';
        let terms = [];
        try { terms = (await http.get(`/concepts/${conceptId}/lexicon`)).data; } catch (err) { showError(err); }
        box.innerHTML = `
            <p class="text-[10px] font-bold uppercase text-slate-500">Léxico</p>
            ${terms.map((t) => `
                <div class="flex items-start gap-2 text-[11px]" data-term="${t.id}">
                    <span class="px-1.5 py-0.5 bg-amber-50 border border-amber-200 font-bold text-amber-800">${esc(t.term)}</span>
                    <span class="flex-1 text-slate-700">${esc(t.meaning)}${(t.synonyms || []).length ? `<br><span class="text-slate-400">Sinónimos: ${esc(t.synonyms.join(', '))}</span>` : ''}</span>
                    <button type="button" class="kg-edit-term text-slate-400 hover:text-slate-700"><i class="fa-solid fa-pen text-[10px]"></i></button>
                    <button type="button" class="kg-del-term text-slate-400 hover:text-rose-600"><i class="fa-solid fa-trash text-[10px]"></i></button>
                </div>`).join('') || '<p class="text-[11px] text-slate-400">Sin términos todavía.</p>'}
            <button type="button" class="kg-new-term text-xs font-bold text-datamind-primary"><i class="fa-solid fa-plus"></i> Término</button>`;
        box._terms = terms;
    }

    // ---------------- enseñanzas ----------------
    const teachModal = $('#kgTeachModal');
    const teachForm = $('#kgTeachForm');

    function addRow(containerId, values = {}) {
        const box = document.getElementById(containerId);
        const cols = box.dataset.cols.split(',').map((c) => c.split(':'));
        const row = document.createElement('div');
        row.className = 'kg-row flex gap-1.5';
        row.innerHTML = cols.map(([key, label]) =>
            `<input data-key="${key}" placeholder="${esc(label)}" value="${esc(values[key] || '')}" class="flex-1 text-xs p-1.5 border border-slate-200">`).join('') +
            '<button type="button" class="kg-del-row px-2 text-rose-500"><i class="fa-solid fa-xmark"></i></button>';
        box.appendChild(row);
    }
    function readRows(containerId) {
        return $$(`#${containerId} .kg-row`).map((row) => {
            const o = {};
            $$('input', row).forEach((i) => { if (i.value.trim()) o[i.dataset.key] = i.value.trim(); });
            return o;
        }).filter((o) => Object.keys(o).length);
    }

    function setTeachType(type) {
        state.teachType = type;
        $$('.kg-type').forEach((b) => {
            const on = b.dataset.type === type;
            b.classList.toggle('border-datamind-primary', on);
            b.classList.toggle('ring-1', on);
            b.classList.toggle('ring-datamind-primary', on);
            b.classList.toggle('text-datamind-primary', on);
        });
        $$('.kg-type-form').forEach((f) => f.classList.toggle('hidden', f.dataset.form !== type));
    }

    async function openTeachModal(existing) {
        teachForm.reset();
        ['kgJoins', 'kgCodes', 'kgVars'].forEach((id) => { document.getElementById(id).innerHTML = ''; });
        fillNodeSelect(teachForm.elements.node_id, false);
        teachForm.elements.edit_id.value = existing ? existing.id : '';
        teachForm.elements.edit_type.value = existing ? existing.teaching_type : '';
        $$('.kg-type').forEach((b) => { b.disabled = !!existing; b.classList.toggle('opacity-50', !!existing && b.dataset.type !== existing.teaching_type); });
        teachForm.elements.node_id.disabled = !!existing;
        teachForm.elements.concept_id.disabled = !!existing;
        if (window.jQuery) { jQuery(teachForm.elements.node_id).prop('disabled', !!existing); jQuery(teachForm.elements.concept_id).prop('disabled', !!existing); }
        teachForm.elements.activate.closest('label').classList.toggle('hidden', !!existing);

        if (existing) {
            teachForm.elements.node_id.value = existing.node_id;
            await fillConceptSelect(teachForm.elements.concept_id, existing.node_id, false);
            teachForm.elements.concept_id.value = existing.concept_id;
            teachForm.elements.title.value = existing.title;
            teachForm.elements.description.value = existing.description || '';
            fillPayload(existing.teaching_type, existing.payload || {});
            setTeachType(existing.teaching_type);
        } else {
            const nodeId = state.selectedNodeId || '';
            teachForm.elements.node_id.value = nodeId;
            await fillConceptSelect(teachForm.elements.concept_id, nodeId, false);
            setTeachType(state.teachType || 'composite_query');
            addRow('kgCodes');
        }
        await loadTableOptions(teachForm.elements.node_id.value);
        teachModal.classList.remove('hidden');
        if (!state.nodes.length && window.Swal) {
            Swal.fire({ icon: 'info', title: 'Primero crea un nodo', text: 'Toda enseñanza necesita un nodo y un concepto. Crea el contexto en la pestaña Nodos.' });
        }
    }

    // ---- Tablas de cada regla: selector con búsqueda (Select2 con etiquetas) alimentado por el catálogo del esquema ----
    const tableOptionsCache = new Map();

    function tableSelects() { return $$('.kg-tables', teachForm); }
    function getTables(select) { return Array.from(select.selectedOptions).map((o) => o.value.trim()).filter(Boolean); }
    function setTables(select, list) {
        list.forEach((t) => { if (![...select.options].some((o) => o.value === t)) select.add(new Option(t, t)); });
        [...select.options].forEach((o) => { o.selected = list.includes(o.value); });
        refreshPicker(select);
    }

    function activeConnectionId(nodeId) {
        const node = state.nodes.find((n) => n.id === nodeId);
        if (node?.connection_id) return node.connection_id;
        return (connections.find((c) => c.is_active) || connections[0] || {}).id || null;
    }

    async function loadTableOptions(nodeId) {
        const cid = activeConnectionId(nodeId);
        let names = [];
        if (cid) {
            if (!tableOptionsCache.has(cid)) {
                try {
                    const { data } = await axios.get(`/connections/${cid}/schema/objects`, { params: { type: 'table', limit: 2000 } });
                    tableOptionsCache.set(cid, data.map((o) => o.object_name));
                } catch (e) { tableOptionsCache.set(cid, []); }   // base sin analizar: se pueden escribir a mano
            }
            names = tableOptionsCache.get(cid);
        }
        tableSelects().forEach((sel) => {
            const chosen = getTables(sel);
            sel.innerHTML = [...new Set([...names, ...chosen])].map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
            setTables(sel, chosen);
        });
    }

    if (window.ConceptPicker) {
        ConceptPicker.ensureSelect2().then((ok) => {
            if (!ok) return;
            tableSelects().forEach((sel) => {
                jQuery(sel).select2({
                    width: '100%', multiple: true, tags: true, placeholder: sel.dataset.placeholder || 'Tablas…',
                    language: { noResults: () => 'Escribe el nombre de la tabla y pulsa Enter', searching: () => 'Buscando…' },
                });
            });
        });
    }

    function fillPayload(type, p) {
        const f = teachForm.elements;
        if (type === 'composite_query') {
            f.question_examples.value = (p.question_examples || []).join('\n');
            setTables(f.tables, p.tables || []);
            (p.joins || []).forEach((j) => addRow('kgJoins', j));
            f.filters.value = p.filters || '';
            f.sql_template.value = p.sql_template || '';
        } else if (type === 'code_state') {
            f.table_name.value = p.table_name || '';
            f.column_name.value = p.column_name || '';
            (p.values || []).forEach((v) => addRow('kgCodes', v));
        } else if (type === 'sql_example') {
            f.question.value = p.question || '';
            f.sql.value = p.sql || '';
            f.expected_columns.value = (p.expected_columns || []).join(', ');
            setTables(f.sql_tables, p.tables || []);
        } else if (type === 'formula_kpi') {
            f.kpi_name.value = p.kpi_name || '';
            f.unit.value = p.unit || '';
            f.formula.value = p.formula || '';
            (p.variables || []).forEach((v) => addRow('kgVars', v));
            f.interpretation.value = p.interpretation || '';
            setTables(f.kpi_tables, p.tables || []);
        }
    }

    function buildPayload(type) {
        const f = teachForm.elements;
        if (type === 'composite_query') {
            return {
                question_examples: lines(f.question_examples.value),
                tables: getTables(f.tables),
                joins: readRows('kgJoins'),
                filters: f.filters.value.trim() || null,
                sql_template: f.sql_template.value.trim() || null,
            };
        }
        if (type === 'code_state') {
            return { table_name: f.table_name.value.trim(), column_name: f.column_name.value.trim(), values: readRows('kgCodes') };
        }
        if (type === 'sql_example') {
            return { question: f.question.value.trim(), sql: f.sql.value.trim(), expected_columns: csv(f.expected_columns.value), tables: getTables(f.sql_tables) };
        }
        return {
            kpi_name: f.kpi_name.value.trim(),
            formula: f.formula.value.trim(),
            variables: readRows('kgVars'),
            unit: f.unit.value.trim() || null,
            interpretation: f.interpretation.value.trim() || null,
            tables: getTables(f.kpi_tables),
        };
    }

    function validatePayload(type, p) {
        if (type === 'composite_query' && !p.tables.length) return 'Indica al menos una tabla.';
        if (type === 'composite_query' && p.joins.some((j) => !j.left || !j.right || !j.on)) return 'Cada join necesita tabla izquierda, derecha y condición.';
        if (type === 'code_state' && (!p.table_name || !p.column_name)) return 'Indica la tabla y la columna.';
        if (type === 'code_state' && (!p.values.length || p.values.some((v) => !v.code || !v.label))) return 'Cada valor necesita código y etiqueta.';
        if (type === 'sql_example' && (!p.question || !p.sql)) return 'Indica la pregunta y el SQL.';
        if (type === 'formula_kpi' && (!p.kpi_name || !p.formula)) return 'Indica el nombre del KPI y la fórmula.';
        if (type === 'formula_kpi' && p.variables.some((v) => !v.name)) return 'Cada variable necesita nombre.';
        return null;
    }

    async function submitTeaching(ev) {
        ev.preventDefault();
        const f = teachForm.elements;
        const editId = f.edit_id.value, editType = f.edit_type.value;
        const type = editType || state.teachType;
        const payload = buildPayload(type);
        const problem = (!editId && (!f.node_id.value || !f.concept_id.value)) ? 'Selecciona el nodo y el concepto.' : validatePayload(type, payload);
        if (problem) { showError({ message: problem }); return; }

        const btn = $('#kgTeachSubmit');
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Guardando…';
        try {
            if (editId) {
                await http.patch(`/teachings/${editType}/${editId}`, { title: f.title.value.trim(), description: f.description.value.trim() || null, payload });
                toastOk('Enseñanza actualizada.');
            } else {
                const { data } = await http.post('/teachings', {
                    teaching_type: type,
                    node_id: f.node_id.value,
                    concept_id: f.concept_id.value,
                    title: f.title.value.trim(),
                    description: f.description.value.trim() || null,
                    activate: f.activate.checked,
                    payload,
                });
                toastOk(data.status === 'active' ? `Enseñanza guardada y vectorizada (${data.chunks_created} fragmento/s).` : 'Enseñanza guardada como borrador.');
            }
            teachModal.classList.add('hidden');
            await loadTeachings();
        } catch (err) {
            showError(err);
        } finally {
            btn.disabled = false;
            btn.textContent = 'Guardar enseñanza';
        }
    }

    async function loadTeachings() {
        const params = {
            node_id: $('#kgFilterNode').value || undefined,
            concept_id: $('#kgFilterConcept').value || undefined,
            teaching_type: $('#kgFilterType').value || undefined,
            status: $('#kgFilterStatus').value || undefined,
            limit: 500,
        };
        const body = $('#kgTeachingsBody');
        body.innerHTML = '<tr><td colspan="5" class="p-3 text-slate-400">Cargando…</td></tr>';
        try {
            const { data } = await http.get('/teachings', { params });
            const nodeName = (id) => esc(state.nodes.find((n) => n.id === id)?.name || '—');
            const conceptCache = {};
            for (const nid of [...new Set(data.map((t) => t.node_id))]) {
                try { (await http.get(`/nodes/${nid}/concepts`)).data.forEach((c) => { conceptCache[c.id] = c.name; }); } catch (e) { /* ignorar */ }
            }
            body.innerHTML = data.length ? data.map((t) => `
                <tr class="border-t border-slate-100" data-id="${t.id}" data-type="${t.teaching_type}">
                    <td class="p-2 font-semibold text-slate-800">${esc(t.title)}</td>
                    <td class="p-2">${esc(TYPE_LABELS[t.teaching_type] || t.teaching_type)}</td>
                    <td class="p-2">${nodeName(t.node_id)} / ${esc(conceptCache[t.concept_id] || '—')}</td>
                    <td class="p-2"><span class="px-1.5 py-0.5 text-[10px] font-bold border ${t.status === 'active' ? 'border-emerald-300 text-emerald-700 bg-emerald-50' : t.status === 'draft' ? 'border-slate-300 text-slate-600' : 'border-rose-200 text-rose-600 bg-rose-50'}">${STATUS_LABELS[t.status] || t.status}</span></td>
                    <td class="p-2 text-right whitespace-nowrap">
                        <button type="button" class="kg-t-edit px-1.5 text-slate-500 hover:text-slate-800" title="Editar"><i class="fa-solid fa-pen"></i></button>
                        ${t.status === 'active'
                            ? '<button type="button" class="kg-t-status px-1.5 text-amber-600" data-status="archived" title="Archivar"><i class="fa-solid fa-box-archive"></i></button>'
                            : '<button type="button" class="kg-t-status px-1.5 text-emerald-600" data-status="active" title="Activar y vectorizar"><i class="fa-solid fa-bolt"></i></button>'}
                        <button type="button" class="kg-t-del px-1.5 text-rose-500" title="Eliminar"><i class="fa-solid fa-trash"></i></button>
                    </td>
                </tr>`).join('') : '<tr><td colspan="5" class="p-3 text-slate-400">No hay enseñanzas con estos filtros.</td></tr>';
            body._items = data;
        } catch (err) {
            body.innerHTML = '';
            showError(err);
        }
    }

    // ---------------- eventos ----------------
    $$('.kg-tab').forEach((btn) => btn.addEventListener('click', () => {
        const tab = btn.dataset.tab;
        $$('.kg-tab').forEach((b) => {
            const on = b === btn;
            b.classList.toggle('bg-datamind-primary', on);
            b.classList.toggle('text-white', on);
            b.classList.toggle('bg-white', !on);
            b.classList.toggle('text-slate-600', !on);
        });
        $('#kgCanvasPane').classList.toggle('hidden', tab !== 'canvas');
        $('#kgConceptsPane').classList.toggle('hidden', tab !== 'concepts');
        $('#kgTeachingsPane').classList.toggle('hidden', tab !== 'teachings');
        $('#kgBtnNewNode').classList.toggle('hidden', tab !== 'canvas');
        $('#kgBtnConnect').classList.toggle('hidden', tab !== 'canvas');
        if (tab === 'teachings') loadTeachings();
        if (tab === 'concepts') renderAllConcepts();
    }));

    $('#kgBtnNewNode').addEventListener('click', openNewNodePanel);
    $('#kgBtnConnect').addEventListener('click', () => {
        if (state.nodes.length < 2) { showError({ message: 'Necesitas al menos dos nodos para conectarlos.' }); return; }
        setConnectMode(!state.connectMode);
    });
    $('#kgCancelConnect').addEventListener('click', () => setConnectMode(false));
    $('#kgClosePanel').addEventListener('click', closeNodePanel);
    $('#kgBtnTeach').addEventListener('click', () => openTeachModal(null));
    $$('.kg-close-teach').forEach((b) => b.addEventListener('click', () => teachModal.classList.add('hidden')));
    $$('.kg-type').forEach((b) => b.addEventListener('click', () => setTeachType(b.dataset.type)));
    teachForm.addEventListener('submit', submitTeaching);
    const onModalNodeChange = (e) => { fillConceptSelect(teachForm.elements.concept_id, e.target.value, false); loadTableOptions(e.target.value); };
    teachForm.elements.node_id.addEventListener('change', onModalNodeChange);

    // Nodo y Concepto como selectores con búsqueda (Select2 local)
    if (window.ConceptPicker) {
        ConceptPicker.ensureSelect2().then((ok) => {
            if (!ok) return;
            ConceptPicker.enhance(teachForm.elements.node_id, 'Selecciona un nodo…');
            ConceptPicker.enhance(teachForm.elements.concept_id, 'Selecciona un concepto…');
            teachForm.elements.node_id.removeEventListener('change', onModalNodeChange);
            jQuery(teachForm.elements.node_id).on('change', onModalNodeChange);   // Select2 emite el evento por jQuery
        });
    }

    // Crear nodo / concepto sin salir del formulario de enseñanza
    $('#kgBtnModalNode').addEventListener('click', async () => {
        const v = await prompt2('Nuevo nodo', [
            { name: 'name', label: 'Nombre', placeholder: 'Producción', required: true },
            { name: 'description', label: 'Descripción', textarea: true },
        ]);
        if (!v) return;
        try {
            const { data } = await http.post('/nodes', { name: v.name, description: v.description || null });
            toastOk('Nodo creado.');
            await loadGraph();
            fillNodeSelect(teachForm.elements.node_id, false);
            teachForm.elements.node_id.value = data.id;
            refreshPicker(teachForm.elements.node_id);
            await fillConceptSelect(teachForm.elements.concept_id, data.id, false);
        } catch (err) { showError(err); }
    });
    $('#kgBtnModalConcept').addEventListener('click', async () => {
        const nodeId = teachForm.elements.node_id.value;
        if (!nodeId) { showError({ message: 'Primero elige (o crea) el nodo al que pertenecerá el concepto.' }); return; }
        const v = await prompt2('Nuevo concepto', [
            { name: 'name', label: 'Nombre', placeholder: 'Movimiento por OP', required: true },
            { name: 'description', label: 'Descripción', textarea: true },
        ]);
        if (!v) return;
        try {
            const { data } = await http.post(`/nodes/${nodeId}/concepts`, { name: v.name, description: v.description || null });
            toastOk('Concepto creado.');
            await fillConceptSelect(teachForm.elements.concept_id, nodeId, false);
            teachForm.elements.concept_id.value = data.id;
            refreshPicker(teachForm.elements.concept_id);
            loadGraph();
        } catch (err) { showError(err); }
    });
    teachForm.addEventListener('click', (e) => {
        const add = e.target.closest('.kg-add-row');
        if (add) addRow(add.dataset.target);
        const del = e.target.closest('.kg-del-row');
        if (del) del.closest('.kg-row').remove();
    });

    nodeForm.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const f = nodeForm.elements;
        const payload = {
            name: f.name.value.trim(),
            description: f.description.value.trim() || null,
            scope_description: f.scope_description.value.trim() || null,
            connection_id: f.connection_id.value || null,
        };
        try {
            if (f.id.value) {
                await http.patch(`/nodes/${f.id.value}`, payload);
                toastOk('Nodo actualizado.');
            } else {
                const { data } = await http.post('/nodes', payload);
                state.selectedNodeId = data.id;
                toastOk('Nodo creado. Ahora agrega sus conceptos.');
            }
            await loadGraph();
        } catch (err) { showError(err); }
    });

    $('#kgDeleteNode').addEventListener('click', async () => {
        const id = nodeForm.elements.id.value;
        if (!id || !(await confirmDanger('Se eliminará el nodo con todos sus conceptos, léxico y enseñanzas (también sus vectores).'))) return;
        try {
            await http.delete(`/nodes/${id}`);
            delete state.positions[id];
            savePositions();
            closeNodePanel();
            toastOk('Nodo eliminado.');
            await loadGraph();
        } catch (err) { showError(err); }
    });

    $('#kgNodeEdges').addEventListener('click', async (e) => {
        const btn = e.target.closest('.kg-del-edge');
        if (!btn || !(await confirmDanger('Se quitará esta conexión entre nodos.'))) return;
        try { await http.delete(`/edges/${btn.dataset.id}`); await loadGraph(); } catch (err) { showError(err); }
    });

    $('#kgBtnNewConcept').addEventListener('click', async () => {
        const nodeId = state.selectedNodeId;
        if (!nodeId) return;
        const v = await prompt2('Nuevo concepto', [
            { name: 'name', label: 'Nombre', placeholder: 'Movimiento por OP', required: true },
            { name: 'description', label: 'Descripción', textarea: true },
        ]);
        if (!v) return;
        try {
            await http.post(`/nodes/${nodeId}/concepts`, { name: v.name, description: v.description || null });
            toastOk('Concepto creado y asignado a este nodo.');
            await refreshConceptViews();
        } catch (err) { showError(err); }
    });

    const onConceptClick = async (e) => {
        const container = e.currentTarget;
        const card = e.target.closest('[data-concept]');
        if (!card) return;
        const conceptId = card.dataset.concept;
        const concept = (container._concepts || []).find((c) => c.id === conceptId) || {};
        const lexBox = card.querySelector('.kg-lexicon');

        if (e.target.closest('.kg-assign-concept')) {
            const picked = await assignDialog(concept);
            if (!picked) return;
            try { await http.patch(`/concepts/${conceptId}`, { node_ids: picked }); toastOk('Asignación guardada.'); await refreshConceptViews(); } catch (err) { showError(err); }
            return;
        }
        if (e.target.closest('.kg-unassign-concept')) {
            if (!(await confirmDanger(`Se quitará «${concept.name}» de este nodo. El concepto, su léxico y sus otros nodos no cambian.`, 'Sí, quitar'))) return;
            try { await http.delete(`/nodes/${state.selectedNodeId}/concepts/${conceptId}`); toastOk('Concepto quitado del nodo.'); await refreshConceptViews(); } catch (err) { showError(err); }
            return;
        }

        if (e.target.closest('.kg-toggle-concept')) {
            const open = lexBox.classList.toggle('hidden') === false;
            card.querySelector('.kg-toggle-concept i').className = `fa-solid ${open ? 'fa-chevron-down' : 'fa-chevron-right'} text-[9px] mr-1`;
            if (open) await renderLexicon(lexBox, conceptId);
            return;
        }
        if (e.target.closest('.kg-edit-concept')) {
            const v = await prompt2('Editar concepto', [
                { name: 'name', label: 'Nombre', value: concept.name, required: true },
                { name: 'description', label: 'Descripción', value: concept.description, textarea: true },
            ]);
            if (!v) return;
            try { await http.patch(`/concepts/${conceptId}`, { name: v.name, description: v.description || null }); await refreshConceptViews(); } catch (err) { showError(err); }
            return;
        }
        if (e.target.closest('.kg-del-concept')) {
            if (!(await confirmDanger(`Se eliminará «${concept.name}» de todos los nodos, con su léxico y sus enseñanzas (también sus vectores).`))) return;
            try { await http.delete(`/concepts/${conceptId}`); toastOk('Concepto eliminado.'); await refreshConceptViews(); } catch (err) { showError(err); }
            return;
        }
        const termRow = e.target.closest('[data-term]');
        const term = termRow ? (lexBox._terms || []).find((t) => t.id === termRow.dataset.term) : null;
        if (e.target.closest('.kg-new-term') || e.target.closest('.kg-edit-term')) {
            const v = await prompt2(term ? 'Editar término' : 'Nuevo término del léxico', [
                { name: 'term', label: 'Término', value: term?.term, placeholder: 'OP', required: true },
                { name: 'meaning', label: 'Significado', value: term?.meaning, placeholder: 'Operación de producción', required: true },
                { name: 'synonyms', label: 'Sinónimos (separados por coma)', value: (term?.synonyms || []).join(', ') },
            ]);
            if (!v) return;
            const payload = { term: v.term, meaning: v.meaning, synonyms: csv(v.synonyms) };
            try {
                if (term) await http.patch(`/lexicon/${term.id}`, payload);
                else await http.post(`/concepts/${conceptId}/lexicon`, payload);
                toastOk('Léxico guardado y vectorizado.');
                await renderLexicon(lexBox, conceptId);
            } catch (err) { showError(err); }
            return;
        }
        if (e.target.closest('.kg-del-term') && term) {
            if (!(await confirmDanger(`Se eliminará el término «${term.term}».`))) return;
            try { await http.delete(`/lexicon/${term.id}`); await renderLexicon(lexBox, conceptId); } catch (err) { showError(err); }
        }
    };
    $('#kgConceptList').addEventListener('click', onConceptClick);
    $('#kgAllConcepts').addEventListener('click', onConceptClick);

    // Catálogo: crear un concepto aparte, buscar y asignar
    $('#kgBtnCatalogConcept').addEventListener('click', async () => {
        const v = await prompt2('Nuevo concepto', [
            { name: 'name', label: 'Nombre', placeholder: 'Movimiento por OP', required: true },
            { name: 'description', label: 'Descripción', textarea: true },
        ]);
        if (!v) return;
        try {
            const { data } = await http.post('/concepts', { name: v.name, description: v.description || null, node_ids: [] });
            toastOk('Concepto creado. Ahora asígnalo a uno o varios nodos.');
            await refreshConceptViews();
            const picked = await assignDialog(data);
            if (picked && picked.length) { await http.patch(`/concepts/${data.id}`, { node_ids: picked }); toastOk('Asignación guardada.'); await refreshConceptViews(); }
        } catch (err) { showError(err); }
    });
    let conceptSearchTimer = null;
    $('#kgConceptSearch').addEventListener('input', () => { clearTimeout(conceptSearchTimer); conceptSearchTimer = setTimeout(renderAllConcepts, 250); });

    // Nodo: asignar un concepto que ya existe
    if (window.ConceptPicker) {
        ConceptPicker.ensureSelect2().then((ok) => { if (ok) ConceptPicker.enhance($('#kgAssignConcept'), 'Asignar un concepto existente…'); });
    }
    $('#kgBtnAssign').addEventListener('click', async () => {
        const conceptId = $('#kgAssignConcept').value;
        if (!conceptId || !state.selectedNodeId) { showError({ message: 'Elige el concepto que quieres asignar a este nodo.' }); return; }
        try { await http.put(`/nodes/${state.selectedNodeId}/concepts/${conceptId}`); toastOk('Concepto asignado al nodo.'); await refreshConceptViews(); } catch (err) { showError(err); }
    });

    $('#kgFilterNode').addEventListener('change', async (e) => {
        await fillConceptSelect($('#kgFilterConcept'), e.target.value, true);
        loadTeachings();
    });
    ['#kgFilterConcept', '#kgFilterType', '#kgFilterStatus'].forEach((s) => $(s).addEventListener('change', loadTeachings));

    $('#kgTeachingsBody').addEventListener('click', async (e) => {
        const row = e.target.closest('tr[data-id]');
        if (!row) return;
        const item = ($('#kgTeachingsBody')._items || []).find((t) => t.id === row.dataset.id);
        const type = row.dataset.type;
        try {
            if (e.target.closest('.kg-t-edit') && item) {
                await openTeachModal(item);
            } else if (e.target.closest('.kg-t-status')) {
                const status = e.target.closest('.kg-t-status').dataset.status;
                await http.post(`/teachings/${type}/${row.dataset.id}/status`, { status });
                toastOk(status === 'active' ? 'Enseñanza activada y vectorizada.' : 'Enseñanza archivada (vectores eliminados).');
                await loadTeachings();
            } else if (e.target.closest('.kg-t-del')) {
                if (!(await confirmDanger('Se eliminará la enseñanza y sus vectores.'))) return;
                await http.delete(`/teachings/${type}/${row.dataset.id}`);
                toastOk('Enseñanza eliminada.');
                await loadTeachings();
            }
        } catch (err) { showError(err); }
    });

    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            if (!teachModal.classList.contains('hidden')) teachModal.classList.add('hidden');
            else if (state.connectMode) setConnectMode(false);
        }
    });

    fillConnections();
    loadGraph();
})();
