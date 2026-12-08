/**
 * Mapa de relaciones y salud del esquema (spec 020).
 * - Mapa tipo «neurona»: las tablas elegidas quedan al centro con todas sus relaciones alrededor; hacer clic en una
 *   vecina la convierte en nuevo centro. Layout de fuerzas propio, SVG, sin librerías externas.
 * - Salud: hallazgos con recomendaciones y SQL sugerido (solo texto; nunca se ejecuta).
 */
(function () {
    'use strict';

    const mapPane = document.getElementById('schemaMapPane');
    if (!mapPane) return;

    const $ = (sel, root = document) => root.querySelector(sel);
    const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const SVGNS = 'http://www.w3.org/2000/svg';

    const connSelect = document.getElementById('connSelectorSelect');
    const healthPane = document.getElementById('schemaHealthPane');
    const toolsBar = document.getElementById('schemaToolsBar');
    const svg = $('#mapSvg');
    const viewport = $('#mapViewport');
    const gEdges = $('#mapEdges');
    const gNodes = $('#mapNodes');

    const http = axios.create({
        headers: { 'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.content || '', Accept: 'application/json' },
    });

    const KIND = {
        explicit_fk: { label: 'FK declarada', color: '#0476D9', dash: '' },
        inferred_name: { label: 'Inferida', color: '#d97706', dash: '6 4' },
        inferred_values: { label: 'Inferida por valores', color: '#d97706', dash: '6 4' },
        view_join: { label: 'Join de vista', color: '#7c3aed', dash: '' },
        manual: { label: 'Manual', color: '#059669', dash: '' },
        view_dependency: { label: 'Vista usa', color: '#94a3b8', dash: '2 4' },
        routine_dependency: { label: 'Función usa', color: '#94a3b8', dash: '2 4' },
    };
    const TYPE_STYLE = {
        table: { stroke: '#64748b', icon: 'fa-table' },
        view: { stroke: '#7c3aed', icon: 'fa-eye' },
        routine: { stroke: '#d97706', icon: 'fa-code' },
        trigger: { stroke: '#d97706', icon: 'fa-bolt' },
    };
    const RULES = {
        no_primary_key: 'Sin llave primaria', missing_fk: 'Relación sin FK real', fk_without_index: 'Relación sin índice',
        orphan_table: 'Tabla huérfana', missing_comment: 'Sin comentarios', duplicate_index: 'Índice duplicado',
        naming_inconsistent: 'Nombres inconsistentes',
    };
    const SEVERITY = {
        high: 'bg-rose-50 text-rose-700 border-rose-200', medium: 'bg-amber-50 text-amber-800 border-amber-200', low: 'bg-slate-50 text-slate-600 border-slate-200',
    };

    const state = {
        seeds: new Map(),          // id → {id, name}
        nodes: [], edges: [],
        pos: new Map(),            // id → {x, y, vx, vy, pinned}
        selectedId: null,
        selectedEdgeId: null,
        view: { x: 0, y: 0, k: 1 },
        objectsCache: new Map(),   // nombre → id (para la relación manual)
        sim: null,
        loadSeq: 0,
        pollTimer: null,
        activeRun: null,
    };

    // ------------------------------------------------------------ utilidades
    const connId = () => connSelect?.value || '';
    const url = (path) => `/connections/${connId()}/schema${path}`;
    const toastOk = (m) => (window.toastr ? toastr.success(m) : console.log(m));
    const errMsg = (e) => e?.response?.data?.message || e?.response?.data?.detail || e?.message || 'Error inesperado.';
    const toastErr = (e) => (window.Swal ? Swal.fire({ icon: 'error', title: 'No se pudo completar', text: errMsg(e) }) : alert(errMsg(e)));
    const fmt = (n) => (n == null ? '—' : Number(n).toLocaleString('es'));
    const pct = (c) => `${Math.round(Number(c) * 100)}%`;

    function showPane(which) {
        ['tablesGridWrapper', 'routinesGridWrapper', 'tablesEmptyPlaceholder'].forEach((id) => document.getElementById(id)?.classList.add('hidden'));
        mapPane.classList.toggle('hidden', which !== 'map');
        mapPane.classList.toggle('flex', which === 'map');
        healthPane.classList.toggle('hidden', which !== 'health');
        healthPane.classList.toggle('flex', which === 'health');
        toolsBar.classList.remove('hidden');
        toolsBar.classList.add('flex');
        const on = ['bg-datamind-primary', 'text-white', 'border-datamind-primary'];
        const off = ['bg-white', 'text-slate-700', 'border-slate-200'];
        [['btnTabMap', 'map'], ['btnTabHealth', 'health']].forEach(([id, key]) => {
            const b = document.getElementById(id);
            if (!b) return;
            b.classList.remove(...(key === which ? off : on));
            b.classList.add(...(key === which ? on : off));
        });
        ['btnTabTables', 'btnTabRoutines'].forEach((id) => {
            const b = document.getElementById(id);
            b?.classList.remove(...on);
            b?.classList.add(...off);
        });
    }

    function hideOwnPanes() {
        mapPane.classList.add('hidden'); mapPane.classList.remove('flex');
        healthPane.classList.add('hidden'); healthPane.classList.remove('flex');
        toolsBar.classList.add('hidden'); toolsBar.classList.remove('flex');
        ['btnTabMap', 'btnTabHealth'].forEach((id) => {
            const b = document.getElementById(id);
            b?.classList.remove('bg-datamind-primary', 'text-white', 'border-datamind-primary');
            b?.classList.add('bg-white', 'text-slate-700', 'border-slate-200');
        });
    }

    // ----------------------------------------------------- análisis (barra)
    function runSummary(run) {
        const st = run.stats || {};
        const parts = [];
        if (st.objects) parts.push(`${fmt(st.objects.total)} objetos (${st.objects.new} nuevos, ${st.objects.changed} cambiados, ${st.objects.missing} eliminados)`);
        if (st.relations) parts.push(`${fmt(st.relations.detected)} relaciones`);
        if (st.sampling) parts.push(`${st.sampling.checked} verificadas por valores`);
        if (st.findings) parts.push(`${st.findings.new + st.findings.kept} hallazgos`);
        if (st.vectorization) parts.push(`${st.vectorization.embedded} vectorizados, ${st.vectorization.skipped} sin cambios`);
        return parts.join(' · ');
    }

    function renderRun(run) {
        const box = $('#schemaRunStatus');
        const cancel = $('#schemaBtnCancel');
        const phases = { introspection: 'leyendo el esquema', relations: 'detectando relaciones', health: 'revisando la salud', enrichment: 'generando descripciones', vectorization: 'vectorizando' };
        if (run.status === 'running') {
            box.innerHTML = `<i class="fa-solid fa-circle-notch fa-spin text-datamind-primary"></i> Analizando: ${esc(phases[run.stats?.phase] || 'iniciando')}…`;
            cancel.classList.remove('hidden');
        } else {
            cancel.classList.add('hidden');
            if (run.status === 'completed') {
                const secs = run.stats?.timings ? Object.values(run.stats.timings).reduce((a, b) => a + b, 0).toFixed(1) : null;
                box.innerHTML = `<i class="fa-solid fa-circle-check text-emerald-600"></i> ${esc(runSummary(run))}${secs ? ` <span class="text-slate-400">(${secs} s)</span>` : ''}`;
            } else if (run.status === 'failed') {
                box.innerHTML = `<i class="fa-solid fa-circle-xmark text-rose-600"></i> Falló el análisis: ${esc(run.error || '')}`;
            } else if (run.status === 'cancelled') {
                box.innerHTML = '<i class="fa-solid fa-ban text-slate-500"></i> Análisis cancelado.';
            }
        }
    }

    async function pollRun(runId) {
        clearTimeout(state.pollTimer);
        try {
            const { data } = await http.get(url(`/runs/${runId}`));
            renderRun(data);
            if (data.status === 'running') {
                state.pollTimer = setTimeout(() => pollRun(runId), 1500);
                return;
            }
            state.activeRun = null;
            $('#schemaBtnAnalyze').disabled = false;
            if (data.status === 'completed') {
                toastOk('Análisis completado.');
                await onCatalogChanged();
            }
        } catch (e) {
            state.activeRun = null;
            $('#schemaBtnAnalyze').disabled = false;
            toastErr(e);
        }
    }

    async function startAnalysis() {
        if (!connId()) { toastErr({ message: 'Selecciona una base de datos.' }); return; }
        $('#schemaBtnAnalyze').disabled = true;
        try {
            const { data } = await http.post(url('/analyze'), {
                sample_values: $('#optSample').checked,
                enrich: $('#optEnrich').checked,
                vectorize: true,
                all_objects: $('#optVectorize').checked,
                include_routines: $('#optRoutines').checked,
            });
            state.activeRun = data.id;
            renderRun(data);
            pollRun(data.id);
        } catch (e) {
            $('#schemaBtnAnalyze').disabled = false;
            toastErr(e);
        }
    }

    async function onCatalogChanged() {
        state.objectsCache.clear();
        await refreshMap();
        if (!healthPane.classList.contains('hidden')) loadHealth();
    }

    async function resumeLastRun() {
        if (!connId()) return;
        try {
            const { data } = await http.get(url('/runs'));
            const last = data[0];
            if (!last) return;
            renderRun(last);
            if (last.status === 'running' && (Date.now() - new Date(last.started_at).getTime()) < 900000) {
                state.activeRun = last.id;
                $('#schemaBtnAnalyze').disabled = true;
                pollRun(last.id);
            }
        } catch (e) { /* sin permisos o sin corridas */ }
    }

    // ------------------------------------------------------------------ mapa
    function palette(kind) { return KIND[kind] || { color: '#94a3b8', dash: '' }; }

    function activeKinds() {
        const kinds = $$('.map-kind:checked').map((c) => c.value);
        if ($('#mapDeps').checked) kinds.push('view_dependency', 'routine_dependency');
        return kinds;
    }

    function radius(node) {
        const base = 9 + 3 * Math.sqrt((node.degree_in || 0) + (node.degree_out || 0));
        return Math.min(34, base) + (state.seeds.has(node.id) ? 6 : 0);
    }

    async function refreshMap() {
        const seq = ++state.loadSeq;
        const emptyBox = $('#mapEmpty');
        const seeds = [...state.seeds.keys()];
        if (!connId()) { emptyBox.textContent = 'Selecciona una base de datos.'; return; }
        if (!seeds.length) {
            state.nodes = []; state.edges = [];
            draw();
            try {
                const { data } = await http.get(url('/objects'), { params: { type: 'table', limit: 1 } });
                emptyBox.innerHTML = '<div>' + (data.length
                    ? 'Busca una tabla o usa <b>Más conectadas</b> para empezar.<br>Cada tabla que agregues mostrará todas sus relaciones.'
                    : 'Esta base aún no se ha analizado.<br>Pulsa <b>Analizar esquema</b> para detectar sus relaciones.') + '</div>';
            } catch (e) { emptyBox.textContent = errMsg(e); }
            return;
        }
        emptyBox.textContent = '';
        try {
            const { data } = await http.get(url('/graph'), {
                params: {
                    objects: seeds.join(','), depth: $('#mapDepth').value, min_confidence: $('#mapConf').value,
                    kinds: activeKinds().join(','), limit: $('#mapLimit').value,
                },
            });
            if (seq !== state.loadSeq) return;
            state.nodes = data.nodes; state.edges = data.edges;
            for (const n of state.nodes) if (state.seeds.has(n.id)) state.seeds.set(n.id, { id: n.id, name: n.name });
            const notice = $('#mapNotice');
            notice.classList.toggle('hidden', !data.truncated);
            notice.textContent = data.truncated ? `Se muestran ${$('#mapLimit').value} objetos (las relaciones más confiables primero). Sube la confianza mínima, reduce la profundidad o aumenta el máximo.` : '';
            $('#mapStats').textContent = `${state.nodes.length} objetos · ${state.edges.length} relaciones`;
            if (!state.nodes.length) emptyBox.textContent = 'No se encontraron objetos para esa selección.';
            layout(true);
            renderSeeds();
        } catch (e) { toastErr(e); }
    }

    // ---- layout de fuerzas
    function layout(animate) {
        const rect = svg.getBoundingClientRect();
        const w = rect.width || 800, h = rect.height || 500;
        const cx = w / 2, cy = h / 2;
        const ids = new Set(state.nodes.map((n) => n.id));
        for (const id of [...state.pos.keys()]) if (!ids.has(id)) state.pos.delete(id);

        const seedNodes = state.nodes.filter((n) => state.seeds.has(n.id));
        const neighborOf = new Map();
        for (const e of state.edges) {
            (neighborOf.get(e.source) || neighborOf.set(e.source, []).get(e.source)).push(e.target);
            (neighborOf.get(e.target) || neighborOf.set(e.target, []).get(e.target)).push(e.source);
        }
        let seedIdx = 0;
        for (const n of state.nodes) {
            if (state.pos.has(n.id)) continue;
            let x, y;
            if (state.seeds.has(n.id)) {
                const ang = (seedIdx++ / Math.max(1, seedNodes.length)) * Math.PI * 2;
                const r = seedNodes.length > 1 ? Math.min(w, h) * 0.18 : 0;
                x = cx + Math.cos(ang) * r; y = cy + Math.sin(ang) * r;
            } else {
                const anchor = (neighborOf.get(n.id) || []).map((id) => state.pos.get(id)).find(Boolean);
                const ang = Math.random() * Math.PI * 2;
                x = (anchor ? anchor.x : cx) + Math.cos(ang) * 90; y = (anchor ? anchor.y : cy) + Math.sin(ang) * 90;
            }
            state.pos.set(n.id, { x, y, vx: 0, vy: 0, pinned: false });
        }

        const byId = new Map(state.nodes.map((n) => [n.id, n]));
        const edges = state.edges.filter((e) => byId.has(e.source) && byId.has(e.target));
        cancelAnimationFrame(state.sim);
        let tick = 0;
        const total = animate ? 220 : 60;

        const step = () => {
            const alpha = Math.max(0.02, 1 - tick / total);
            const list = state.nodes;
            for (let i = 0; i < list.length; i++) {
                const a = state.pos.get(list[i].id), ra = radius(list[i]);
                for (let j = i + 1; j < list.length; j++) {
                    const b = state.pos.get(list[j].id), rb = radius(list[j]);
                    let dx = b.x - a.x, dy = b.y - a.y;
                    let d2 = dx * dx + dy * dy;
                    if (d2 < 1) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; d2 = 1; }
                    const d = Math.sqrt(d2);
                    const f = (5200 * (1 + list.length / 50) / d2) * alpha;
                    const minD = ra + rb + 26;
                    const push = f + (d < minD ? (minD - d) * 0.35 : 0);
                    const fx = (dx / d) * push, fy = (dy / d) * push;
                    a.vx -= fx; a.vy -= fy; b.vx += fx; b.vy += fy;
                }
            }
            for (const e of edges) {
                const a = state.pos.get(e.source), b = state.pos.get(e.target);
                const dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
                const seedLink = state.seeds.has(e.source) || state.seeds.has(e.target);
                const target = seedLink ? 150 : 115;
                const f = (d - target) * 0.012 * (0.5 + e.confidence * 0.5);
                const fx = (dx / d) * f, fy = (dy / d) * f;
                a.vx += fx; a.vy += fy; b.vx -= fx; b.vy -= fy;
            }
            for (const n of list) {
                const p = state.pos.get(n.id);
                const g = state.seeds.has(n.id) ? 0.025 : 0.006;
                p.vx += (cx - p.x) * g; p.vy += (cy - p.y) * g;
                if (p.pinned) { p.vx = 0; p.vy = 0; continue; }
                p.vx *= 0.82; p.vy *= 0.82;
                p.x += Math.max(-18, Math.min(18, p.vx)); p.y += Math.max(-18, Math.min(18, p.vy));
            }
            draw();
            tick++;
            if (tick < total) state.sim = requestAnimationFrame(step);
            else fit();
        };
        if (animate) state.sim = requestAnimationFrame(step);
        else { for (let i = 0; i < total; i++) { tick = i; step(); cancelAnimationFrame(state.sim); } fit(); }
    }

    // ---- dibujo
    function applyView() {
        viewport.setAttribute('transform', `translate(${state.view.x},${state.view.y}) scale(${state.view.k})`);
    }

    function fit() {
        if (!state.nodes.length) { state.view = { x: 0, y: 0, k: 1 }; applyView(); return; }
        const rect = svg.getBoundingClientRect();
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (const n of state.nodes) {
            const p = state.pos.get(n.id); if (!p) continue;
            const r = radius(n) + 60;
            minX = Math.min(minX, p.x - r); maxX = Math.max(maxX, p.x + r);
            minY = Math.min(minY, p.y - r); maxY = Math.max(maxY, p.y + r);
        }
        const k = Math.max(0.25, Math.min(1.4, Math.min(rect.width / (maxX - minX), rect.height / (maxY - minY))));
        state.view = { k, x: rect.width / 2 - ((minX + maxX) / 2) * k, y: rect.height / 2 - ((minY + maxY) / 2) * k };
        applyView();
    }

    function curve(a, b, idx, count) {
        // varias aristas entre el mismo par se separan con un arco
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        if (count <= 1) return `M${a.x},${a.y} L${b.x},${b.y}`;
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
        const off = (idx - (count - 1) / 2) * 26;
        return `M${a.x},${a.y} Q${mx - (dy / d) * off},${my + (dx / d) * off} ${b.x},${b.y}`;
    }

    function draw() {
        gEdges.innerHTML = '';
        gNodes.innerHTML = '';
        const byId = new Map(state.nodes.map((n) => [n.id, n]));
        const pairCount = new Map(), pairSeen = new Map();
        const pairKey = (e) => [e.source, e.target].sort().join('|');
        for (const e of state.edges) pairCount.set(pairKey(e), (pairCount.get(pairKey(e)) || 0) + 1);

        const selected = state.selectedId;
        const neighborhood = new Set();
        if (selected) for (const e of state.edges) { if (e.source === selected) neighborhood.add(e.target); if (e.target === selected) neighborhood.add(e.source); }

        for (const e of state.edges) {
            const a = state.pos.get(e.source), b = state.pos.get(e.target);
            const na = byId.get(e.source), nb = byId.get(e.target);
            if (!a || !b || !na || !nb) continue;
            const k = pairKey(e), idx = pairSeen.get(k) || 0; pairSeen.set(k, idx + 1);
            const st = palette(e.kind);
            const path = document.createElementNS(SVGNS, 'path');
            path.setAttribute('d', curve(a, b, idx, pairCount.get(k)));
            path.setAttribute('fill', 'none');
            path.setAttribute('stroke', st.color);
            path.setAttribute('stroke-width', e.id === state.selectedEdgeId ? 3.5 : (1 + 2 * e.confidence).toFixed(2));
            const dash = e.status === 'confirmed' ? '' : st.dash;
            if (dash) path.setAttribute('stroke-dasharray', dash);
            const dim = selected && e.source !== selected && e.target !== selected;
            path.setAttribute('opacity', dim ? 0.15 : (0.35 + 0.65 * e.confidence).toFixed(2));
            path.setAttribute('marker-end', 'url(#mapArrow)');
            path.style.cursor = 'pointer';
            const tip = document.createElementNS(SVGNS, 'title');
            tip.textContent = `${na.name}.${(e.source_columns || []).join(',') || '·'} → ${nb.name}.${(e.target_columns || []).join(',') || '·'}\n${palette(e.kind).label || e.kind} · confianza ${pct(e.confidence)} · ${e.status}`;
            path.appendChild(tip);
            path.addEventListener('click', (ev) => { ev.stopPropagation(); state.selectedEdgeId = e.id; draw(); showEdgeInfo(e, na, nb); });
            gEdges.appendChild(path);
        }

        for (const n of state.nodes) {
            const p = state.pos.get(n.id);
            if (!p) continue;
            const r = radius(n), isSeed = state.seeds.has(n.id), ts = TYPE_STYLE[n.type] || TYPE_STYLE.table;
            const g = document.createElementNS(SVGNS, 'g');
            g.setAttribute('transform', `translate(${p.x},${p.y})`);
            g.style.cursor = 'pointer';
            const dim = selected && n.id !== selected && !neighborhood.has(n.id);
            g.setAttribute('opacity', dim ? 0.3 : 1);
            const c = document.createElementNS(SVGNS, 'circle');
            c.setAttribute('r', r);
            c.setAttribute('fill', isSeed ? '#0476D9' : '#ffffff');
            c.setAttribute('stroke', n.id === selected ? '#0f172a' : (isSeed ? '#0360b0' : ts.stroke));
            c.setAttribute('stroke-width', n.id === selected ? 3 : 2);
            if (n.semantic_status === 'none' && n.type === 'table' && !isSeed) c.setAttribute('stroke-dasharray', '3 2');
            g.appendChild(c);
            const showLabel = isSeed || n.id === selected || neighborhood.has(n.id) || state.nodes.length <= 45 || (n.degree_in + n.degree_out) >= 8;
            const label = document.createElementNS(SVGNS, 'text');
            label.setAttribute('y', r + 13);
            if (!showLabel) label.setAttribute('display', 'none');
            label.setAttribute('text-anchor', 'middle');
            label.setAttribute('font-size', isSeed ? 12 : 11);
            label.setAttribute('font-weight', isSeed ? 700 : 500);
            label.setAttribute('fill', '#1e293b');
            label.style.paintOrder = 'stroke'; label.style.stroke = '#f8fafc'; label.style.strokeWidth = '3px';
            label.textContent = n.name.length > 24 ? n.name.slice(0, 23) + '…' : n.name;
            g.appendChild(label);
            if (r >= 15) {
                const deg = document.createElementNS(SVGNS, 'text');
                deg.setAttribute('text-anchor', 'middle'); deg.setAttribute('dy', '0.35em'); deg.setAttribute('font-size', 10);
                deg.setAttribute('fill', isSeed ? '#fff' : '#475569'); deg.setAttribute('font-weight', 700);
                deg.textContent = (n.degree_in || 0) + (n.degree_out || 0);
                g.appendChild(deg);
            }
            const tip = document.createElementNS(SVGNS, 'title');
            tip.textContent = `${n.name}${n.business_name ? ' — ' + n.business_name : ''}\n${ts.icon === 'fa-table' ? 'Tabla' : n.type} · ${fmt(n.row_estimate)} filas · ${n.degree_in} entrantes / ${n.degree_out} salientes`;
            g.appendChild(tip);
            enableNodeDrag(g, n);
            gNodes.appendChild(g);
        }
        applyView();
    }

    function enableNodeDrag(g, node) {
        g.addEventListener('mousedown', (ev) => {
            if (ev.button !== 0) return;
            ev.stopPropagation();
            const p = state.pos.get(node.id);
            const sx = ev.clientX, sy = ev.clientY, ox = p.x, oy = p.y;
            let moved = false;
            const move = (e) => {
                const dx = (e.clientX - sx) / state.view.k, dy = (e.clientY - sy) / state.view.k;
                if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
                if (moved) { p.x = ox + dx; p.y = oy + dy; p.pinned = true; p.vx = p.vy = 0; draw(); }
            };
            const up = () => {
                document.removeEventListener('mousemove', move);
                document.removeEventListener('mouseup', up);
                if (!moved) onNodeClick(node);
            };
            document.addEventListener('mousemove', move);
            document.addEventListener('mouseup', up);
        });
    }

    async function onNodeClick(node) {
        state.selectedEdgeId = null;
        if (!state.seeds.has(node.id)) {
            state.seeds.set(node.id, { id: node.id, name: node.name });
            state.selectedId = node.id;
            await refreshMap();
        } else {
            state.selectedId = node.id;
            draw();
        }
        openDetail(node.id);
    }

    // ---- pan / zoom
    let panning = null;
    svg.addEventListener('mousedown', (ev) => {
        if (ev.button !== 0) return;
        panning = { x: ev.clientX - state.view.x, y: ev.clientY - state.view.y, moved: false };
        svg.style.cursor = 'grabbing';
    });
    document.addEventListener('mousemove', (ev) => {
        if (!panning) return;
        state.view.x = ev.clientX - panning.x; state.view.y = ev.clientY - panning.y; panning.moved = true;
        applyView();
    });
    document.addEventListener('mouseup', () => {
        if (panning && !panning.moved) { state.selectedId = null; state.selectedEdgeId = null; draw(); closeDetail(); }
        panning = null; svg.style.cursor = 'grab';
    });
    function zoomAt(factor, cx, cy) {
        const k = Math.max(0.2, Math.min(3, state.view.k * factor));
        state.view.x = cx - ((cx - state.view.x) / state.view.k) * k;
        state.view.y = cy - ((cy - state.view.y) / state.view.k) * k;
        state.view.k = k;
        applyView();
    }
    svg.addEventListener('wheel', (ev) => {
        ev.preventDefault();
        const r = svg.getBoundingClientRect();
        zoomAt(ev.deltaY < 0 ? 1.12 : 1 / 1.12, ev.clientX - r.left, ev.clientY - r.top);
    }, { passive: false });
    $('#mapZoomIn').addEventListener('click', () => { const r = svg.getBoundingClientRect(); zoomAt(1.25, r.width / 2, r.height / 2); });
    $('#mapZoomOut').addEventListener('click', () => { const r = svg.getBoundingClientRect(); zoomAt(0.8, r.width / 2, r.height / 2); });
    $('#mapFit').addEventListener('click', fit);

    // ------------------------------------------------- semillas y búsqueda
    function renderSeeds() {
        const box = $('#mapSeeds');
        box.innerHTML = state.seeds.size ? [...state.seeds.values()].map((s) => `
            <span class="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#0476D9]/10 border border-[#0476D9]/30 text-[11px] font-semibold text-[#0360b0]">
                ${esc(s.name)} <button type="button" class="map-seed-x text-slate-400 hover:text-rose-600" data-id="${s.id}" title="Quitar"><i class="fa-solid fa-xmark"></i></button>
            </span>`).join('') : '<span class="text-[11px] text-slate-400">Sin tablas en el mapa</span>';
    }

    $('#mapSeeds').addEventListener('click', (e) => {
        const b = e.target.closest('.map-seed-x');
        if (!b) return;
        state.seeds.delete(b.dataset.id);
        if (state.selectedId === b.dataset.id) { state.selectedId = null; closeDetail(); }
        state.pos.clear();
        refreshMap();
        renderSeeds();
    });

    async function addSeedsByName(names) {
        let added = 0;
        for (const name of names) {
            try {
                const { data } = await http.get(url('/objects'), { params: { q: name, limit: 20 } });
                const hit = data.find((o) => o.object_name.toLowerCase() === name.toLowerCase());
                if (hit && !state.seeds.has(hit.id)) { state.seeds.set(hit.id, { id: hit.id, name: hit.object_name }); added++; }
            } catch (e) { toastErr(e); return added; }
        }
        return added;
    }

    let searchTimer = null;
    async function runSearch() {
        const q = $('#mapSearch').value.trim();
        const box = $('#mapSearchResults');
        if (!connId()) return;
        try {
            const { data } = await http.get(url('/objects'), { params: { q: q || undefined, type: 'table', sort: 'degree', limit: 40 } });
            box.innerHTML = data.length ? data.map((o) => `
                <button type="button" class="map-result w-full text-left px-2.5 py-1.5 border-b border-slate-100 hover:bg-slate-50 flex items-center gap-2 ${state.seeds.has(o.id) ? 'opacity-40' : ''}" data-id="${o.id}" data-name="${esc(o.object_name)}">
                    <i class="fa-solid fa-table text-slate-400 text-[11px]"></i>
                    <span class="flex-1 min-w-0"><span class="block text-xs font-semibold text-slate-800 truncate">${esc(o.object_name)}</span>
                    ${o.business_name ? `<span class="block text-[10px] text-slate-400 truncate">${esc(o.business_name)}</span>` : ''}</span>
                    <span class="text-[10px] font-mono text-slate-500" title="Relaciones">${o.degree_in + o.degree_out}</span>
                </button>`).join('') : `<p class="p-3 text-[11px] text-slate-400">${q ? 'Sin coincidencias.' : 'Aún no hay tablas analizadas.'}</p>`;
        } catch (e) { box.innerHTML = `<p class="p-3 text-[11px] text-rose-600">${esc(errMsg(e))}</p>`; }
    }
    $('#mapSearch').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(runSearch, 250); });
    $('#mapSearchResults').addEventListener('click', async (e) => {
        const b = e.target.closest('.map-result');
        if (!b || state.seeds.has(b.dataset.id)) return;
        state.seeds.set(b.dataset.id, { id: b.dataset.id, name: b.dataset.name });
        state.selectedId = b.dataset.id;
        await refreshMap(); renderSeeds(); runSearch(); openDetail(b.dataset.id);
    });
    $('#mapBtnSelected').addEventListener('click', async () => {
        const names = $$('#tablesListBody .chk-table-item:checked').map((c) => c.closest('tr')?.dataset.tableName).filter(Boolean);
        if (!names.length) { toastErr({ message: 'Marca primero una o más tablas en la pestaña «Tablas».' }); return; }
        const added = await addSeedsByName(names.slice(0, 30));
        if (!added) toastErr({ message: 'Esas tablas aún no están en el catálogo. Pulsa «Analizar esquema».' });
        await refreshMap(); renderSeeds(); runSearch();
    });
    $('#mapBtnTop').addEventListener('click', async () => {
        try {
            const { data } = await http.get(url('/objects'), { params: { type: 'table', sort: 'degree', limit: 2 } });
            data.filter((o) => o.degree_in + o.degree_out > 0).forEach((o) => state.seeds.set(o.id, { id: o.id, name: o.object_name }));
            await refreshMap(); renderSeeds(); runSearch();
        } catch (e) { toastErr(e); }
    });
    $('#mapBtnClear').addEventListener('click', () => { state.seeds.clear(); state.pos.clear(); state.selectedId = null; closeDetail(); refreshMap(); renderSeeds(); runSearch(); });
    $('#mapDepth').addEventListener('change', refreshMap);
    $('#mapLimit').addEventListener('change', refreshMap);
    $('#mapConf').addEventListener('input', () => { $('#mapConfLabel').textContent = pct($('#mapConf').value); });
    $('#mapConf').addEventListener('change', refreshMap);
    $$('.map-kind').forEach((c) => c.addEventListener('change', refreshMap));
    $('#mapDeps').addEventListener('change', refreshMap);

    // --------------------------------------------------------------- detalle
    const detailBox = $('#mapDetail');
    function closeDetail() {
        const wasOpen = !detailBox.classList.contains('hidden');
        detailBox.classList.add('hidden'); detailBox.innerHTML = '';
        if (wasOpen && state.nodes.length) requestAnimationFrame(fit);   // el lienzo recupera el ancho
    }

    function showEdgeInfo(e, na, nb) {
        const wasHidden = detailBox.classList.contains('hidden');
        detailBox.classList.remove('hidden');
        if (wasHidden && state.nodes.length) requestAnimationFrame(fit);
        const st = palette(e.kind);
        detailBox.innerHTML = `
            <div class="p-3 space-y-3 text-xs">
                <div class="flex items-center justify-between"><span class="font-bold uppercase tracking-wide text-slate-600">Relación</span>
                    <button type="button" id="detailClose" class="text-slate-400 hover:text-slate-700"><i class="fa-solid fa-xmark"></i></button></div>
                <div class="font-mono text-[11px] bg-slate-50 border border-slate-200 p-2">
                    ${esc(na.name)}.<b>${esc((e.source_columns || []).join(', ') || '—')}</b><br>→ ${esc(nb.name)}.<b>${esc((e.target_columns || []).join(', ') || '—')}</b></div>
                <div class="flex items-center gap-2"><span class="px-1.5 py-0.5 text-[10px] font-bold text-white" style="background:${st.color}">${esc(st.label || e.kind)}</span>
                    <span>Confianza <b>${pct(e.confidence)}</b></span><span class="text-slate-500">${esc(e.status)}</span></div>
                ${relationButtons(e)}
            </div>`;
        $('#detailClose').addEventListener('click', closeDetail);
        bindRelationButtons();
    }

    function relationButtons(r) {
        if (['view_dependency', 'routine_dependency'].includes(r.kind)) return '';
        return `<div class="flex gap-1.5">
            <button type="button" class="rel-act px-2 py-1 border border-emerald-300 text-emerald-700 font-semibold hover:bg-emerald-50 ${r.status === 'confirmed' ? 'opacity-40' : ''}" data-id="${r.id}" data-status="confirmed"><i class="fa-solid fa-check"></i> Confirmar</button>
            <button type="button" class="rel-act px-2 py-1 border border-rose-300 text-rose-600 font-semibold hover:bg-rose-50" data-id="${r.id}" data-status="rejected"><i class="fa-solid fa-xmark"></i> Rechazar</button>
        </div>`;
    }

    function bindRelationButtons() {
        $$('.rel-act', detailBox).forEach((b) => b.addEventListener('click', async () => {
            $$('.rel-act', detailBox).forEach((x) => { x.disabled = true; });
            b.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Guardando…';   // re-vectoriza los objetos afectados
            try {
                await http.patch(url(`/relations/${b.dataset.id}`), { status: b.dataset.status });
                toastOk(b.dataset.status === 'confirmed' ? 'Relación confirmada.' : 'Relación rechazada: ya no aparece en el mapa ni en las respuestas.');
                state.selectedEdgeId = null;
                await refreshMap();
                if (state.selectedId) openDetail(state.selectedId);
                else closeDetail();
            } catch (e) { toastErr(e); if (state.selectedId) openDetail(state.selectedId); }
        }));
    }

    async function openDetail(objectId) {
        const wasHidden = detailBox.classList.contains('hidden');
        detailBox.classList.remove('hidden');
        if (wasHidden && state.nodes.length) requestAnimationFrame(fit);   // el lienzo cede ancho al panel
        detailBox.innerHTML = '<p class="p-4 text-xs text-slate-400"><i class="fa-solid fa-circle-notch fa-spin"></i> Cargando…</p>';
        let o;
        try { o = (await http.get(url(`/objects/${objectId}`))).data; } catch (e) { toastErr(e); closeDetail(); return; }
        if (state.selectedId !== objectId) state.selectedId = objectId;
        const fkCols = new Map(o.relations_out.filter((r) => r.status !== 'rejected').flatMap((r) => r.source_columns.map((c) => [c.toLowerCase(), r.target_name])));
        const cols = (o.columns || []).map((c) => `
            <tr class="border-t border-slate-100"><td class="py-1 pr-2 font-mono ${c.is_pk ? 'font-bold text-[#0360b0]' : ''}">${esc(c.name)}${c.is_pk ? ' <i class="fa-solid fa-key text-[9px]"></i>' : ''}</td>
            <td class="py-1 pr-2 text-slate-500">${esc(c.type)}</td><td class="py-1 text-[10px] text-slate-500">${fkCols.has(c.name.toLowerCase()) ? '→ ' + esc(fkCols.get(c.name.toLowerCase())) : ''}</td></tr>`);
        const rel = (r, dir) => `
            <div class="py-1.5 border-t border-slate-100" data-rel="${r.id}">
                <div class="flex items-center gap-1.5 flex-wrap">
                    <span class="px-1 py-0.5 text-[9px] font-bold text-white" style="background:${palette(r.kind).color}">${esc(palette(r.kind).label || r.kind)}</span>
                    <button type="button" class="rel-goto font-semibold text-slate-800 hover:underline" data-id="${dir === 'out' ? r.target : r.source}" data-name="${esc(dir === 'out' ? r.target_name : r.source_name)}">${esc(dir === 'out' ? r.target_name : r.source_name)}</button>
                    <span class="text-[10px] text-slate-500">${pct(r.confidence)}${r.status !== 'suggested' ? ' · ' + esc(r.status) : ''}</span>
                </div>
                <div class="text-[10px] font-mono text-slate-500">${esc((dir === 'out' ? r.source_columns : r.target_columns).join(', ') || '—')} ${dir === 'out' ? '→' : '←'} ${esc((dir === 'out' ? r.target_columns : r.source_columns).join(', ') || '—')}</div>
                <div class="mt-1">${relationButtons(r)}</div>
            </div>`;
        const statusBadge = { none: 'Sin descripción', generated: 'Generada por IA', edited: 'Editada', confirmed: 'Confirmada' }[o.semantic_status] || o.semantic_status;
        detailBox.innerHTML = `
            <div class="p-3 space-y-3 text-xs">
                <div class="flex items-start justify-between gap-2">
                    <div><div class="text-[10px] font-bold uppercase text-slate-400">${esc(o.object_type)}</div>
                        <div class="text-sm font-bold text-slate-900 break-all">${esc(o.schema_name ? o.schema_name + '.' : '')}${esc(o.object_name)}</div>
                        <div class="text-[10px] text-slate-500">${fmt(o.row_estimate)} filas · ${o.degree_in} entrantes / ${o.degree_out} salientes · ${o.vectorized ? '<span class="text-emerald-600">vectorizada</span>' : 'sin vectorizar'}</div></div>
                    <button type="button" id="detailClose" class="text-slate-400 hover:text-slate-700"><i class="fa-solid fa-xmark"></i></button>
                </div>

                <div class="space-y-1.5">
                    <div class="flex items-center justify-between"><span class="text-[10px] font-bold uppercase text-slate-500">Significado para el negocio</span>
                        <span class="text-[10px] text-slate-400">${esc(statusBadge)}</span></div>
                    <input id="detName" class="w-full border border-slate-200 p-1.5" placeholder="Nombre de negocio (ej. Orden de producción)" value="${esc(o.business_name || '')}">
                    <textarea id="detDesc" rows="3" class="w-full border border-slate-200 p-1.5" placeholder="Qué representa esta ${esc(o.object_type)}…">${esc(o.semantic_description || '')}</textarea>
                    <div class="flex gap-1.5">
                        <button type="button" id="detSave" class="px-2.5 py-1 bg-datamind-primary text-white font-semibold">Guardar y vectorizar</button>
                        <button type="button" id="detConfirm" class="px-2.5 py-1 border border-slate-300 text-slate-700 font-semibold" title="Marca la descripción como revisada">Confirmar</button>
                    </div>
                    ${o.comment ? `<p class="text-[10px] text-slate-400">Comentario en la base: ${esc(o.comment)}</p>` : ''}
                </div>

                <div>
                    <div class="text-[10px] font-bold uppercase text-slate-500 mb-1">Salientes (${o.relations_out.length})</div>
                    ${o.relations_out.map((r) => rel(r, 'out')).join('') || '<p class="text-[11px] text-slate-400">Ninguna.</p>'}
                </div>
                <div>
                    <div class="text-[10px] font-bold uppercase text-slate-500 mb-1">Entrantes (${o.relations_in.length})</div>
                    ${o.relations_in.map((r) => rel(r, 'in')).join('') || '<p class="text-[11px] text-slate-400">Ninguna.</p>'}
                </div>

                ${o.object_type === 'table' ? `
                <details class="border border-slate-200 p-2"><summary class="cursor-pointer font-semibold text-slate-700"><i class="fa-solid fa-link text-emerald-600"></i> Agregar relación manual</summary>
                    <div class="mt-2 space-y-1.5">
                        <select id="manSrcCol" class="w-full border border-slate-200 p-1">${(o.columns || []).map((c) => `<option>${esc(c.name)}</option>`).join('')}</select>
                        <input id="manTarget" list="manTargetList" class="w-full border border-slate-200 p-1" placeholder="Tabla destino…">
                        <datalist id="manTargetList"></datalist>
                        <select id="manTgtCol" class="w-full border border-slate-200 p-1"><option value="">Columna destino</option></select>
                        <button type="button" id="manSave" class="px-2.5 py-1 bg-emerald-600 text-white font-semibold">Crear relación</button>
                    </div></details>` : ''}

                <details class="border border-slate-200 p-2"><summary class="cursor-pointer font-semibold text-slate-700">Columnas (${(o.columns || []).length})</summary>
                    <table class="w-full mt-1.5"><tbody>${cols.join('')}</tbody></table></details>
                ${o.definition ? `<details class="border border-slate-200 p-2"><summary class="cursor-pointer font-semibold text-slate-700">Definición SQL</summary>
                    <pre class="mt-1.5 bg-slate-950 text-emerald-400 p-2 text-[10px] whitespace-pre-wrap overflow-x-auto max-h-60">${esc(o.definition)}</pre></details>` : ''}
            </div>`;

        $('#detailClose').addEventListener('click', () => { state.selectedId = null; draw(); closeDetail(); });
        bindRelationButtons();
        $$('.rel-goto', detailBox).forEach((b) => b.addEventListener('click', async () => {
            state.seeds.set(b.dataset.id, { id: b.dataset.id, name: b.dataset.name });
            state.selectedId = b.dataset.id;
            await refreshMap(); renderSeeds(); openDetail(b.dataset.id);
        }));
        const save = async (confirm) => {
            try {
                await http.patch(url(`/objects/${objectId}`), { business_name: $('#detName').value.trim() || null, semantic_description: $('#detDesc').value.trim() || null, confirm });
                toastOk('Guardado y vectorizado.');
                openDetail(objectId);
            } catch (e) { toastErr(e); }
        };
        $('#detSave').addEventListener('click', () => save(false));
        $('#detConfirm').addEventListener('click', () => save(true));
        if ($('#manSave')) bindManualRelation(o);
    }

    function bindManualRelation(o) {
        const list = $('#manTargetList');
        const tgt = $('#manTarget');
        let timer;
        tgt.addEventListener('input', () => {
            clearTimeout(timer);
            timer = setTimeout(async () => {
                try {
                    const { data } = await http.get(url('/objects'), { params: { q: tgt.value.trim() || undefined, type: 'table', limit: 20 } });
                    list.innerHTML = data.map((x) => { state.objectsCache.set(x.object_name.toLowerCase(), x.id); return `<option value="${esc(x.object_name)}"></option>`; }).join('');
                } catch (e) { /* ignorar */ }
            }, 250);
        });
        tgt.addEventListener('change', async () => {
            const id = state.objectsCache.get(tgt.value.trim().toLowerCase());
            const sel = $('#manTgtCol');
            sel.innerHTML = '<option value="">Columna destino</option>';
            if (!id) return;
            try { (await http.get(url(`/objects/${id}`))).data.columns.forEach((c) => { sel.insertAdjacentHTML('beforeend', `<option>${esc(c.name)}</option>`); }); } catch (e) { toastErr(e); }
        });
        $('#manSave').addEventListener('click', async () => {
            const targetId = state.objectsCache.get(tgt.value.trim().toLowerCase());
            const tcol = $('#manTgtCol').value;
            if (!targetId || !tcol) { toastErr({ message: 'Elige la tabla y la columna de destino.' }); return; }
            try {
                await http.post(url('/relations'), { source_object_id: o.id, target_object_id: targetId, source_columns: [$('#manSrcCol').value], target_columns: [tcol] });
                toastOk('Relación creada y confirmada.');
                await refreshMap(); openDetail(o.id);
            } catch (e) { toastErr(e); }
        });
    }

    // ----------------------------------------------------------------- salud
    async function loadHealth() {
        const body = $('#healthBody');
        if (!connId()) return;
        body.innerHTML = '<tr><td colspan="5" class="p-4 text-slate-400">Cargando…</td></tr>';
        try {
            const { data } = await http.get(url('/health'), { params: { severity: $('#healthSeverity').value || undefined, status: $('#healthStatus').value } });
            $('#healthCount').textContent = `${data.length} hallazgo(s)`;
            body.innerHTML = data.length ? data.map((f) => `
                <tr class="align-top" data-id="${f.id}">
                    <td class="py-2 px-3"><span class="px-1.5 py-0.5 text-[10px] font-bold border ${SEVERITY[f.severity] || ''}">${f.severity === 'high' ? 'Alta' : f.severity === 'medium' ? 'Media' : 'Baja'}</span></td>
                    <td class="py-2 px-3 font-semibold text-slate-700">${esc(RULES[f.rule] || f.rule)}</td>
                    <td class="py-2 px-3 font-mono text-[11px]">${f.object_name ? `<button type="button" class="health-goto hover:underline" data-id="${f.object_id}" data-name="${esc(f.object_name)}">${esc(f.object_name)}</button>` : '<span class="text-slate-400">General</span>'}</td>
                    <td class="py-2 px-3 text-slate-700">${esc(f.message)}
                        ${f.suggested_sql ? `<details class="mt-1"><summary class="cursor-pointer text-[11px] text-datamind-primary font-semibold">Ver SQL sugerido (solo para revisión)</summary>
                            <pre class="mt-1 bg-slate-950 text-emerald-400 p-2 text-[10px] whitespace-pre-wrap overflow-x-auto">${esc(f.suggested_sql)}</pre>
                            <button type="button" class="health-copy mt-1 px-2 py-0.5 border border-slate-300 text-[11px] hover:bg-slate-100" data-sql="${esc(f.suggested_sql)}"><i class="fa-regular fa-copy"></i> Copiar</button></details>` : ''}</td>
                    <td class="py-2 px-3 text-right"><button type="button" class="health-toggle px-2 py-1 border border-slate-300 text-[11px] hover:bg-slate-100" data-status="${f.status === 'open' ? 'dismissed' : 'open'}">${f.status === 'open' ? 'Descartar' : 'Reabrir'}</button></td>
                </tr>`).join('') : '<tr><td colspan="5" class="p-6 text-center text-slate-400">Sin hallazgos. Si aún no analizaste esta base, pulsa «Analizar esquema».</td></tr>';
        } catch (e) { body.innerHTML = `<tr><td colspan="5" class="p-4 text-rose-600">${esc(errMsg(e))}</td></tr>`; }
    }
    $('#healthSeverity').addEventListener('change', loadHealth);
    $('#healthStatus').addEventListener('change', loadHealth);
    $('#healthBody').addEventListener('click', async (e) => {
        const row = e.target.closest('tr[data-id]');
        if (!row) return;
        const copy = e.target.closest('.health-copy');
        if (copy) { navigator.clipboard?.writeText(copy.dataset.sql); toastOk('SQL copiado. Revísalo antes de ejecutarlo en tu base.'); return; }
        const toggle = e.target.closest('.health-toggle');
        if (toggle) {
            try { await http.patch(url(`/findings/${row.dataset.id}`), { status: toggle.dataset.status }); loadHealth(); } catch (err) { toastErr(err); }
            return;
        }
        const go = e.target.closest('.health-goto');
        if (go) {
            state.seeds.set(go.dataset.id, { id: go.dataset.id, name: go.dataset.name });
            state.selectedId = go.dataset.id;
            showPane('map');
            await refreshMap(); renderSeeds(); runSearch(); openDetail(go.dataset.id);
        }
    });

    // ----------------------------------------------------- barra y pestañas
    $('#schemaBtnAnalyze').addEventListener('click', startAnalysis);
    $('#schemaBtnOptions').addEventListener('click', () => {
        const p = $('#schemaOptionsPanel');
        p.classList.toggle('hidden'); p.classList.toggle('flex');
    });
    $('#schemaBtnCancel').addEventListener('click', async () => {
        if (!state.activeRun) return;
        try { await http.post(url(`/runs/${state.activeRun}/cancel`)); toastOk('Cancelando…'); } catch (e) { toastErr(e); }
    });
    $('#schemaBtnVectorize').addEventListener('click', async () => {
        const btn = $('#schemaBtnVectorize'); btn.disabled = true;
        try {
            const { data } = await http.post(url('/vectorize'), {});
            toastOk(`Vectorización incremental: ${data.embedded} nuevos, ${data.skipped} sin cambios, ${data.removed} eliminados.`);
        } catch (e) { toastErr(e); } finally { btn.disabled = false; }
    });

    document.getElementById('btnTabMap')?.addEventListener('click', async () => {
        showPane('map');
        renderSeeds(); runSearch(); resumeLastRun();
        if (!state.seeds.size) {
            // abre con las tablas marcadas en la pestaña «Tablas», si las hay
            const names = $$('#tablesListBody .chk-table-item:checked').map((c) => c.closest('tr')?.dataset.tableName).filter(Boolean);
            if (names.length) await addSeedsByName(names.slice(0, 30));
        }
        await refreshMap(); renderSeeds();
    });
    document.getElementById('btnTabHealth')?.addEventListener('click', () => { showPane('health'); resumeLastRun(); loadHealth(); });
    ['btnTabTables', 'btnTabRoutines'].forEach((id) => document.getElementById(id)?.addEventListener('click', hideOwnPanes));

    connSelect?.addEventListener('change', () => {
        state.seeds.clear(); state.pos.clear(); state.nodes = []; state.edges = []; state.selectedId = null; state.objectsCache.clear();
        closeDetail(); renderSeeds();
        $('#schemaRunStatus').textContent = '';
        if (!mapPane.classList.contains('hidden')) { refreshMap(); runSearch(); resumeLastRun(); }
        if (!healthPane.classList.contains('hidden')) { loadHealth(); resumeLastRun(); }
    });
    window.addEventListener('resize', () => { if (!mapPane.classList.contains('hidden') && state.nodes.length) fit(); });
})();
