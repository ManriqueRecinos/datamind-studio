/**
 * Centro de Aprendizaje: grafo de conocimiento de negocio (spec 019).
 * Lienzo de nodos (sin dependencias externas) y modal único de enseñanza. Los conceptos viven en el Diccionario de negocio.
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
        file_rule: 'Regla (archivo)',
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
        areaId: sessionStorage.getItem('kg_area_id') || null,   // super nodo abierto (null = nivel superior)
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
    function toastErr(msg) { (window.toastr ? toastr.warning(msg) : console.warn(msg)); }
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

    // Nivel superior: super nodos y nodos sueltos. Dentro de un super nodo: solo sus hijos.
    function visibleNodes() {
        if (state.areaId && state.nodes.some((n) => n.id === state.areaId)) return state.nodes.filter((n) => n.parent_id === state.areaId);
        state.areaId = null;
        return state.nodes.filter((n) => !n.parent_id);
    }

    function updateAreaBar() {
        const bar = $('#kgAreaBar');
        const area = state.areaId ? state.nodes.find((n) => n.id === state.areaId) : null;
        bar.classList.toggle('hidden', !area);
        bar.classList.toggle('flex', !!area);
        if (area) {
            $('#kgAreaName').textContent = area.name;
            $('#kgAreaCount').textContent = `· ${visibleNodes().length} nodo(s)`;
        }
    }

    function enterArea(id) {
        state.areaId = id;
        if (id) sessionStorage.setItem('kg_area_id', id); else sessionStorage.removeItem('kg_area_id');
        closeNodePanel();
        state.selectedNodeId = null;
        renderCanvas();
        const pane = $('#kgCanvasPane');
        if (pane) { pane.scrollTop = 0; pane.scrollLeft = 0; }
    }

    function nodePos(node) {
        if (!state.positions[node.id]) {
            // primer hueco libre de la cuadrícula que no choque con nodos ya ubicados
            const taken = visibleNodes().filter((n) => n.id !== node.id && state.positions[n.id]).map((n) => state.positions[n.id]);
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
        visibleNodes().forEach((n) => {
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
        updateAreaBar();
        const shown = visibleNodes();
        $('#kgEmpty').classList.toggle('hidden', shown.length > 0);

        shown.forEach((node) => {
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
                    <i class="fa-solid ${node.node_type === 'area' ? 'fa-layer-group text-purple-600' : 'fa-cube text-datamind-primary'}"></i>
                    <span class="text-xs font-bold text-slate-800 truncate">${esc(node.name)}</span>
                    ${node.is_active ? '' : '<span class="ml-auto text-[9px] font-bold text-slate-400">INACTIVO</span>'}
                </div>
                <div class="px-3 py-2 text-[11px] text-slate-600 space-y-0.5">
                    <div><i class="fa-solid fa-book-open w-4 text-amber-500"></i> ${node.rule_count} regla(s)</div>
                    ${node.node_type === 'area' ? `<div class="text-purple-700 font-bold"><i class="fa-solid fa-layer-group w-4"></i> Super nodo · ${node.child_count} nodo(s)</div>` : ''}
                    ${node.view_name ? `<div class="text-slate-500"><i class="fa-solid fa-window-maximize w-4"></i> Vista: ${esc(node.view_name)}</div>` : ''}
                    ${node.parent_id ? `<div class="text-slate-400"><i class="fa-solid fa-sitemap w-4"></i> ${esc((state.nodes.find((p) => p.id === node.parent_id) || {}).name || '')}</div>` : ''}
                    ${node.description ? `<div class="text-slate-500 line-clamp-2">${esc(node.description)}</div>` : ''}
                </div>`;
            if (node.node_type === 'area') el.classList.add('border-purple-400');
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
        const ok = await confirmDanger(`Se desconectarán «${name(edge.source_node_id)}» → «${name(edge.target_node_id)}» (${edge.relation}). Los nodos y sus reglas no se borran.`, 'Sí, desconectar');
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
        if (node.node_type === 'area') { enterArea(node.id); return; }   // clic en un super nodo = abrir sus nodos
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
        renderNodeEdges(node);
        loadNodeRules(nodeId);
    }

    // ---------------- reglas del nodo (lista + modal) ----------------
    async function loadNodeRules(nodeId) {
        const box = $('#kgNodeRulesBox'), list = $('#kgNodeRules');
        box.classList.toggle('hidden', !nodeId);
        if (!nodeId) return;
        list.innerHTML = '<p class="text-[11px] text-slate-400">Cargando…</p>';
        try {
            const { data } = await http.get('/teachings', { params: { node_id: nodeId, limit: 500 } });
            if (state.selectedNodeId !== nodeId) return;   // se cambió de nodo mientras cargaba
            data.sort((a, b) => String(a.title).localeCompare(String(b.title)));
            state.nodeRules = data;
            $('#kgNodeRuleCount').textContent = data.length;
            list.innerHTML = data.length ? data.map((t, i) => {
                const text = (t.payload && (t.payload.text || t.payload.question || t.payload.formula || t.payload.kpi_name || t.payload.table_name)) || t.description || '';
                const file = t.teaching_type === 'file_rule';
                return `<button type="button" data-i="${i}" class="kg-node-rule w-full text-left border border-slate-200 hover:border-datamind-primary bg-white px-2.5 py-2">
                    <div class="flex items-center gap-1.5"><span class="text-[11px] font-bold text-slate-800 truncate">${esc(t.title)}</span>
                        <span class="ml-auto shrink-0 text-[9px] font-bold uppercase ${file ? 'text-slate-500' : 'text-datamind-primary'}">${esc(TYPE_LABELS[t.teaching_type] || t.teaching_type)}</span></div>
                    <div class="text-[11px] text-slate-500 line-clamp-2 mt-0.5">${esc(text)}</div></button>`;
            }).join('') : '<p class="text-[11px] text-slate-400">Este nodo todavía no tiene reglas.</p>';
        } catch (err) { list.innerHTML = ''; showError(err); }
    }

    const ruleModal = $('#kgRuleModal');
    const ruleForm = $('#kgRuleForm');

    async function openFileRuleModal(item) {
        const p = item.payload || {};
        ruleForm.elements.teaching_id.value = item.id;
        ruleForm.elements.rule_type.value = p.rule_type || 'semantica';
        ruleForm.elements.text.value = p.text || '';
        ruleForm.elements.tables.value = (p.tables || []).join(', ');
        $('#kgRuleId').textContent = p.id || '';
        $('#kgRuleNode').textContent = state.nodes.find((n) => n.id === item.node_id)?.name || '';
        $('#kgRuleSqlBox').classList.toggle('hidden', !p.sql);
        $('#kgRuleSqlRef').textContent = p.sql_ref || '';
        $('#kgRuleSql').textContent = p.sql || '';
        ruleModal.classList.remove('hidden');
        const cid = activeConnectionId(item.node_id);
        const list = $('#kgRuleTablesList');
        list.innerHTML = '';
        if (cid) {
            try {
                if (!objectsCache.has(cid)) {
                    const { data } = await axios.get(`/connections/${cid}/schema/objects`, { params: { type: 'table', limit: 2000 } });
                    objectsCache.set(cid, data);
                    tableOptionsCache.set(cid, data.map((o) => o.object_name));
                }
                list.innerHTML = (objectsCache.get(cid) || []).filter((o) => o.vectorized).map((o) => `<option value="${esc(o.object_name)}"></option>`).join('');
            } catch (e) { /* sin esquema: se escriben a mano */ }
        }
    }

    function openRuleItem(item) {
        if (item.teaching_type === 'file_rule') openFileRuleModal(item);
        else openTeachModal(item);
    }

    ruleForm.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const f = ruleForm.elements;
        const btn = $('#kgRuleSave');
        btn.disabled = true;
        try {
            await http.patch(`/teachings/file_rule/${f.teaching_id.value}`, { payload: { rule_type: f.rule_type.value, text: f.text.value.trim(), tables: csv(f.tables.value) } });
            toastOk('Regla actualizada y vectorizada.');
            ruleModal.classList.add('hidden');
            if (state.selectedNodeId) loadNodeRules(state.selectedNodeId);
            if (!$('#kgTeachingsBody').closest('.hidden')) loadTeachings();
        } catch (err) { showError(err); } finally { btn.disabled = false; }
    });
    $$('.kg-close-rule').forEach((b) => b.addEventListener('click', () => ruleModal.classList.add('hidden')));
    $('#kgNodeRules').addEventListener('click', (e) => {
        const b = e.target.closest('.kg-node-rule');
        if (b && state.nodeRules?.[+b.dataset.i]) openRuleItem(state.nodeRules[+b.dataset.i]);
    });
    $('#kgNodeAddRule').addEventListener('click', () => openTeachModal());

    function openNewNodePanel() {
        state.selectedNodeId = null;
        renderCanvas();
        loadNodeRules(null);
        panel.classList.remove('hidden');
        panel.classList.add('flex');
        nodeForm.reset();
        nodeForm.elements.id.value = '';
        $('#kgDeleteNode').classList.add('hidden');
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
        ['kgJoins', 'kgCodes', 'kgVars', 'kgAliases'].forEach((id) => { document.getElementById(id).innerHTML = ''; });
        state.pendingAliases = {};
        fillNodeSelect(teachForm.elements.node_id, false);
        teachForm.elements.edit_id.value = existing ? existing.id : '';
        teachForm.elements.edit_type.value = existing ? existing.teaching_type : '';
        $$('.kg-type').forEach((b) => { b.disabled = !!existing; b.classList.toggle('opacity-50', !!existing && b.dataset.type !== existing.teaching_type); });
        teachForm.elements.node_id.disabled = !!existing;
        if (window.jQuery) { jQuery(teachForm.elements.node_id).prop('disabled', !!existing); }
        teachForm.elements.activate.closest('label').classList.toggle('hidden', !!existing);

        if (existing) {
            teachForm.elements.node_id.value = existing.node_id;
            teachForm.elements.title.value = existing.title;
            teachForm.elements.description.value = existing.description || '';
            fillPayload(existing.teaching_type, existing.payload || {});
            setTeachType(existing.teaching_type);
        } else {
            const nodeId = state.selectedNodeId || '';
            teachForm.elements.node_id.value = nodeId;
            setTeachType(state.teachType || 'composite_query');
            addRow('kgCodes');
        }
        await loadTableOptions(teachForm.elements.node_id.value);
        teachModal.classList.remove('hidden');
        if (!state.nodes.length && window.Swal) {
            Swal.fire({ icon: 'info', title: 'Primero crea un nodo', text: 'Toda enseñanza pertenece a un nodo. Crea uno en la pestaña Nodos.' });
        }
    }

    // ---- Tablas de cada regla: selector con búsqueda (Select2 con etiquetas) alimentado por el catálogo del esquema ----
    const tableOptionsCache = new Map();
    const objectsCache = new Map();   // connection_id → objetos del catálogo (id, nombre, vectorizada)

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
                    objectsCache.set(cid, data);
                } catch (e) { tableOptionsCache.set(cid, []); objectsCache.set(cid, []); }   // base sin analizar: se pueden escribir a mano
            }
            names = tableOptionsCache.get(cid);
        }
        state.connId = cid;
        const vectorized = ((cid && objectsCache.get(cid)) || []).filter((o) => o.vectorized).map((o) => o.object_name);
        tableSelects().forEach((sel) => {
            const chosen = getTables(sel);
            const pool = sel.classList.contains('kg-vec-only') ? vectorized : names;
            sel.innerHTML = [...new Set([...pool, ...chosen])].map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
            setTables(sel, chosen);
        });
        const hint = $('#kgTablesHint');
        if (hint) hint.textContent = vectorized.length ? '' : (names.length
            ? 'Ninguna tabla está vectorizada todavía: vectoriza el esquema en «Esquemas y Tablas» para poder elegirlas.'
            : 'No hay esquema analizado para este nodo: analiza la base en «Esquemas y Tablas».');
    }

    if (window.ConceptPicker) {
        ConceptPicker.ensureSelect2().then((ok) => {
            if (!ok) return;
            tableSelects().forEach((sel) => {
                jQuery(sel).select2({
                    width: '100%', multiple: true, tags: !sel.classList.contains('kg-vec-only'), placeholder: sel.dataset.placeholder || 'Tablas…',
                    language: { noResults: () => (sel.classList.contains('kg-vec-only') ? 'No hay tablas vectorizadas con ese nombre' : 'Escribe el nombre de la tabla y pulsa Enter'), searching: () => 'Buscando…' },
                });
                if (sel.classList.contains('kg-vec-only')) jQuery(sel).on('change', onCompositeTablesChange);
            });
        });
    }

    // ======================= Consulta compuesta: tablas con alias y joins con tipo y columnas =======================
    const columnsCache = new Map();   // "conn|tabla" → { columns: [...], relations: [...] }
    const JOIN_TYPES = [['INNER', 'INNER JOIN (solo coincidencias)'], ['LEFT', 'LEFT JOIN (todo lo de la izquierda)'], ['RIGHT', 'RIGHT JOIN (todo lo de la derecha)'], ['FULL', 'FULL JOIN (todo de ambas)']];

    function defaultAlias(table, taken) {
        let base = table.split('_').filter(Boolean).map((w) => w[0]).join('').toLowerCase() || table.slice(0, 2).toLowerCase();
        if (/^\d/.test(base)) base = 't' + base;
        let alias = base, n = 2;
        while (taken.has(alias)) alias = base + n++;
        return alias;
    }

    function readAliases() {
        const map = {};
        $$('#kgAliases [data-alias-for]').forEach((i) => { const v = i.value.trim(); if (v) map[i.dataset.aliasFor] = v; });
        return map;
    }

    function renderAliases() {
        const box = $('#kgAliases');
        const tables = getTables(teachForm.elements.tables);
        const current = { ...(state.pendingAliases || {}), ...readAliases() };
        const taken = new Set();
        box.innerHTML = tables.map((t) => {
            let a = current[t];
            if (!a || taken.has(a)) a = defaultAlias(t, taken);
            taken.add(a);
            return `<label class="flex items-center gap-2 text-xs border border-slate-200 bg-white px-2 py-1"><i class="fa-solid fa-table text-slate-400"></i>
                <span class="flex-1 truncate font-semibold text-slate-700" title="${esc(t)}">${esc(t)}</span>
                <span class="text-[10px] text-slate-400">alias</span>
                <input data-alias-for="${esc(t)}" value="${esc(a)}" maxlength="20" class="w-16 text-xs p-1 border border-slate-200 font-mono"></label>`;
        }).join('');
        state.pendingAliases = {};
        refreshJoinTableOptions();
    }

    function onCompositeTablesChange() { renderAliases(); }

    async function tableInfo(table) {
        const cid = state.connId;
        const key = `${cid}|${table}`;
        if (columnsCache.has(key)) return columnsCache.get(key);
        let info = { columns: [], relations: [] };
        const obj = ((cid && objectsCache.get(cid)) || []).find((o) => o.object_name === table);
        if (obj) {
            try {
                const { data } = await axios.get(`/connections/${cid}/schema/objects/${obj.id}`);
                info = { columns: data.columns || [], pk: data.primary_key || [], relations: [...(data.relations_out || []), ...(data.relations_in || [])] };
            } catch (e) { /* sin detalle: las columnas quedan vacías */ }
        }
        columnsCache.set(key, info);
        return info;
    }

    const tableLabel = (t) => { const a = readAliases()[t]; return a ? `${t} (${a})` : t; };

    function refreshJoinTableOptions() {
        const tables = getTables(teachForm.elements.tables);
        $$('#kgJoins .kg-join').forEach((row) => {
            ['left', 'right'].forEach((side) => {
                const sel = $(`[data-key="${side}"]`, row);
                const keep = sel.value;
                sel.innerHTML = '<option value="">Tabla…</option>' + tables.map((t) => `<option value="${esc(t)}">${esc(tableLabel(t))}</option>`).join('');
                if (tables.includes(keep)) sel.value = keep;
            });
        });
    }

    async function fillColumns(row, side, preset) {
        const table = $(`[data-key="${side}"]`, row).value;
        const sel = $(`[data-key="${side}_column"]`, row);
        if (!table) { sel.innerHTML = '<option value="">Columna…</option>'; return; }
        const info = await tableInfo(table);
        const pk = new Set(info.pk || []);
        sel.innerHTML = '<option value="">Columna…</option>' + info.columns.map((c) => {
            const name = c.name || c.column_name;
            return `<option value="${esc(name)}">${esc(name)}${pk.has(name) ? ' (PK)' : ''}</option>`;
        }).join('');
        if (preset) sel.value = preset;
        if (sel.value !== (preset || '') && preset) sel.add(new Option(preset, preset, true, true));   // columna escrita antes y ya sin catálogo
    }

    // Si el catálogo ya conoce una relación entre las dos tablas, propone sus columnas
    async function suggestJoinColumns(row) {
        const left = $('[data-key="left"]', row).value, right = $('[data-key="right"]', row).value;
        if (!left || !right) return;
        await Promise.all([fillColumns(row, 'left'), fillColumns(row, 'right')]);
        const info = await tableInfo(left);
        const rel = (info.relations || []).find((r) => (r.source_name === left && r.target_name === right) || (r.source_name === right && r.target_name === left));
        if (rel && rel.source_columns?.length && rel.target_columns?.length) {
            const [lc, rc] = rel.source_name === left ? [rel.source_columns[0], rel.target_columns[0]] : [rel.target_columns[0], rel.source_columns[0]];
            $('[data-key="left_column"]', row).value = lc;
            $('[data-key="right_column"]', row).value = rc;
            row.querySelector('.kg-join-hint').textContent = 'Columnas sugeridas por la relación detectada en el esquema.';
        }
    }

    function addJoinRow(values = {}) {
        const row = document.createElement('div');
        row.className = 'kg-row kg-join border border-slate-200 bg-white p-2 space-y-1';
        const selCls = 'text-xs p-1.5 border border-slate-200 bg-white min-w-0';
        row.innerHTML = `
            <div class="grid grid-cols-12 gap-1.5 items-center">
                <select data-key="type" class="${selCls} col-span-3">${JOIN_TYPES.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>
                <select data-key="left" class="${selCls} col-span-4"></select>
                <select data-key="right" class="${selCls} col-span-4"></select>
                <button type="button" class="kg-del-row col-span-1 text-rose-500"><i class="fa-solid fa-xmark"></i></button>
            </div>
            <div class="grid grid-cols-12 gap-1.5 items-center">
                <span class="col-span-3 text-[10px] font-bold text-slate-500 uppercase">ON (llave)</span>
                <select data-key="left_column" class="${selCls} col-span-4"><option value="">Columna…</option></select>
                <select data-key="right_column" class="${selCls} col-span-4"><option value="">Columna…</option></select>
                <span class="col-span-1 text-center text-slate-400">=</span>
            </div>
            <p class="kg-join-hint text-[10px] text-slate-400"></p>`;
        $('#kgJoins').appendChild(row);
        refreshJoinTableOptions();
        if (values.type) $('[data-key="type"]', row).value = String(values.type).toUpperCase();
        if (values.left) $('[data-key="left"]', row).value = values.left;
        if (values.right) $('[data-key="right"]', row).value = values.right;
        if (values.left) fillColumns(row, 'left', values.left_column);
        if (values.right) fillColumns(row, 'right', values.right_column);
        ['left', 'right'].forEach((side) => $(`[data-key="${side}"]`, row).addEventListener('change', () => {
            row.querySelector('.kg-join-hint').textContent = '';
            if ($('[data-key="left"]', row).value && $('[data-key="right"]', row).value) suggestJoinColumns(row); else fillColumns(row, side);
        }));
        return row;
    }

    function readJoins() {
        const alias = readAliases();
        return $$('#kgJoins .kg-join').map((row) => {
            const v = (k) => $(`[data-key="${k}"]`, row).value;
            const la = alias[v('left')], ra = alias[v('right')];
            const j = { type: v('type') || 'INNER', left: v('left'), right: v('right'), left_column: v('left_column'), right_column: v('right_column') };
            if (la) j.left_alias = la;
            if (ra) j.right_alias = ra;
            j.on = j.left_column && j.right_column ? `${la || j.left}.${j.left_column} = ${ra || j.right}.${j.right_column}` : '';
            return j;
        }).filter((j) => j.left || j.right || j.left_column || j.right_column);
    }

    const humanize = (t) => String(t).replace(/_/g, ' ');

    function suggestComposite() {
        const f = teachForm.elements;
        const tables = getTables(f.tables);
        if (!tables.length) { toastErr('Primero elige al menos una tabla.'); return; }
        const joins = readJoins().filter((j) => j.left && j.right);
        const main = tables[0], others = [...new Set(joins.map((j) => j.right).filter((t) => t !== main))];
        const rest = (others.length ? others : tables.slice(1));
        const names = [main, ...rest].map(humanize);
        const nodeName = (state.nodes.find((n) => n.id === f.node_id.value) || {}).name || '';
        const lowerKind = { INNER: 'solo las coincidencias', LEFT: `todo lo de ${humanize(main)}, con o sin coincidencia`, RIGHT: 'todo lo de la tabla destino', FULL: 'todo de ambas tablas' };
        if (!f.title.value.trim()) f.title.value = rest.length ? `${humanize(main)} con ${rest.map(humanize).join(' y ')}` : `Consulta de ${humanize(main)}`;
        if (!f.description.value.trim()) {
            const how = joins.length ? ' Une ' + joins.map((j) => `${tableLabel(j.left)} con ${tableLabel(j.right)} por ${j.left_column || '…'} = ${j.right_column || '…'} (${lowerKind[j.type] || j.type})`).join('; ') + '.' : '';
            f.description.value = `Consulta que combina ${names.join(', ')}${nodeName ? ` del nodo ${nodeName}` : ''}.${how}`;
        }
        if (!f.question_examples.value.trim()) {
            const q = rest.length
                ? [`¿Qué ${names[0]} tienen su ${names[1]}?`, `Dame el detalle de ${names[0]} junto con ${names.slice(1).join(' y ')}`, `¿Cuántos ${names[0]} hay por cada ${names[1]}?`]
                : [`Dame el detalle de ${names[0]}`, `¿Cuántos registros hay en ${names[0]}?`];
            f.question_examples.value = q.join('\n');
        }
        toastOk('Sugerencias aplicadas a los campos vacíos; edítalas a tu gusto.');
    }

    function generateCompositeSql() {
        const f = teachForm.elements;
        const tables = getTables(f.tables);
        if (!tables.length) { toastErr('Primero elige al menos una tabla.'); return; }
        const alias = readAliases();
        const joins = readJoins().filter((j) => j.left && j.right && j.on);
        const from = tables[0];
        const ref = (t) => (alias[t] ? `${t} ${alias[t]}` : t);
        const seen = new Set([from]);
        let sql = `SELECT ${alias[from] ? alias[from] + '.*' : '*'}`;
        const parts = [];
        joins.forEach((j) => {
            const target = seen.has(j.right) && !seen.has(j.left) ? j.left : j.right;
            seen.add(j.left); seen.add(j.right);
            parts.push(`${j.type} JOIN ${ref(target)} ON ${j.on}`);
        });
        sql += `\nFROM ${ref(from)}` + (parts.length ? '\n' + parts.join('\n') : '');
        if (f.filters.value.trim()) sql += `\n-- Filtros: ${f.filters.value.trim().replace(/\n/g, ' ')}`;
        f.sql_template.value = sql;
        toastOk('SQL base generado.');
    }

    function fillPayload(type, p) {
        const f = teachForm.elements;
        if (type === 'composite_query') {
            f.question_examples.value = (p.question_examples || []).join('\n');
            setTables(f.tables, p.tables || []);
            state.pendingAliases = p.aliases || {};
            renderAliases();
            (p.joins || []).forEach((j) => addJoinRow(j));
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
                aliases: readAliases(),
                joins: readJoins(),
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
        if (type === 'composite_query' && p.joins.some((j) => !j.left || !j.right || !j.left_column || !j.right_column)) return 'Cada join necesita tabla origen, tabla destino y la columna de cada una.';
        if (type === 'composite_query' && p.joins.some((j) => j.left === j.right && j.left_alias === j.right_alias)) return 'Un join no puede unir una tabla consigo misma sin dos alias distintos.';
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
        const problem = (!editId && !f.node_id.value) ? 'Selecciona el nodo.' : validatePayload(type, payload);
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
            teaching_type: $('#kgFilterType').value || undefined,
            status: $('#kgFilterStatus').value || undefined,
            limit: 500,
        };
        const body = $('#kgTeachingsBody');
        body.innerHTML = '<tr><td colspan="5" class="p-3 text-slate-400">Cargando…</td></tr>';
        try {
            const { data } = await http.get('/teachings', { params });
            const nodeName = (id) => esc(state.nodes.find((n) => n.id === id)?.name || '—');
            body.innerHTML = data.length ? data.map((t) => `
                <tr class="border-t border-slate-100" data-id="${t.id}" data-type="${t.teaching_type}">
                    <td class="p-2 font-semibold text-slate-800">${esc(t.title)}</td>
                    <td class="p-2">${esc(TYPE_LABELS[t.teaching_type] || t.teaching_type)}</td>
                    <td class="p-2">${nodeName(t.node_id)}</td>
                    <td class="p-2"><span class="px-1.5 py-0.5 text-[10px] font-bold border ${t.status === 'active' ? 'border-emerald-300 text-emerald-700 bg-emerald-50' : t.status === 'draft' ? 'border-slate-300 text-slate-600' : 'border-rose-200 text-rose-600 bg-rose-50'}">${STATUS_LABELS[t.status] || t.status}</span></td>
                    <td class="p-2 text-right whitespace-nowrap">
                        ${t.teaching_type === 'file_rule' ? `<span class="text-[10px] text-slate-500" title="${esc((t.payload && t.payload.text) || '')}"><i class="fa-solid fa-file-lines"></i> ${esc(((t.payload && t.payload.tables) || []).join(', ') || 'knowledge/')}</span>` : `
                        <button type="button" class="kg-t-edit px-1.5 text-slate-500 hover:text-slate-800" title="Editar"><i class="fa-solid fa-pen"></i></button>
                        ${t.status === 'active'
                            ? '<button type="button" class="kg-t-status px-1.5 text-amber-600" data-status="archived" title="Archivar"><i class="fa-solid fa-box-archive"></i></button>'
                            : '<button type="button" class="kg-t-status px-1.5 text-emerald-600" data-status="active" title="Activar y vectorizar"><i class="fa-solid fa-bolt"></i></button>'}
                        <button type="button" class="kg-t-del px-1.5 text-rose-500" title="Eliminar"><i class="fa-solid fa-trash"></i></button>`}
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
        $('#kgTeachingsPane').classList.toggle('hidden', tab !== 'teachings');
        $('#kgBtnNewNode').classList.toggle('hidden', tab !== 'canvas');
        $('#kgBtnConnect').classList.toggle('hidden', tab !== 'canvas');
        if (tab === 'teachings') loadTeachings();
    }));

    $('#kgBtnNewNode').addEventListener('click', openNewNodePanel);
    $('#kgAreaBack').addEventListener('click', () => enterArea(null));
    $('#kgAreaEdit').addEventListener('click', () => { if (state.areaId) openNodePanel(state.areaId); });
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
    const onModalNodeChange = (e) => { loadTableOptions(e.target.value); };
    teachForm.elements.node_id.addEventListener('change', onModalNodeChange);

    // Nodo como selector con búsqueda (Select2 local)
    if (window.ConceptPicker) {
        ConceptPicker.ensureSelect2().then((ok) => {
            if (!ok) return;
            ConceptPicker.enhance(teachForm.elements.node_id, 'Selecciona un nodo…');
            teachForm.elements.node_id.removeEventListener('change', onModalNodeChange);
            jQuery(teachForm.elements.node_id).on('change', onModalNodeChange);   // Select2 emite el evento por jQuery
        });
    }

    // Crear un nodo sin salir del formulario de enseñanza
    $('#kgBtnModalNode').addEventListener('click', async () => {
        const v = await prompt2('Nuevo nodo', [
            { name: 'name', label: 'Nombre', placeholder: 'Producción', required: true },
            { name: 'description', label: 'Descripción', textarea: true },
        ]);
        if (!v) return;
        try {
            const { data } = await http.post('/nodes', { name: v.name, description: v.description || null, parent_id: state.areaId || undefined });
            toastOk('Nodo creado.');
            await loadGraph();
            fillNodeSelect(teachForm.elements.node_id, false);
            teachForm.elements.node_id.value = data.id;
            refreshPicker(teachForm.elements.node_id);
            loadTableOptions(data.id);
        } catch (err) { showError(err); }
    });
    teachForm.addEventListener('click', (e) => {
        if (e.target.closest('#kgAddJoin')) { addJoinRow(); return; }
        if (e.target.closest('#kgSuggest')) { suggestComposite(); return; }
        if (e.target.closest('#kgGenSql')) { generateCompositeSql(); return; }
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
        if (!f.id.value && state.areaId) payload.parent_id = state.areaId;
        try {
            if (f.id.value) {
                await http.patch(`/nodes/${f.id.value}`, payload);
                toastOk('Nodo actualizado.');
            } else {
                const { data } = await http.post('/nodes', payload);
                state.selectedNodeId = data.id;
                toastOk('Nodo creado.');
            }
            await loadGraph();
        } catch (err) { showError(err); }
    });

    $('#kgDeleteNode').addEventListener('click', async () => {
        const id = nodeForm.elements.id.value;
        if (!id || !(await confirmDanger('Se eliminará el nodo con todas sus reglas (también sus vectores). El diccionario de negocio no se toca.'))) return;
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

    $('#kgFilterNode').addEventListener('change', async (e) => {
        loadTeachings();
    });
    ['#kgFilterType', '#kgFilterStatus'].forEach((s) => $(s).addEventListener('change', loadTeachings));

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
