// Visor de ejecución e ingesta con vista previa. Sin librerías externas. Todo texto se inserta con textContent.
(function () {
    'use strict';

    const config = JSON.parse(document.getElementById('flow-config').textContent);
    const csrf = document.querySelector('meta[name="csrf-token"]').content;
    const $ = (id) => document.getElementById(id);
    const NS = 'http://www.w3.org/2000/svg';
    const COLORS = { idle: '#ffffff', running: '#fef3c7', ok: '#d1fae5', error: '#fee2e2' };

    const el = (tag, className, text) => {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    };
    const svg = (tag, attrs, text) => {
        const node = document.createElementNS(NS, tag);
        Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
        if (text !== undefined) node.textContent = text;
        return node;
    };
    const post = (url, body, accept) => fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf, Accept: accept || 'application/json' },
        body: JSON.stringify(body),
    });

    document.querySelectorAll('.flow-tab').forEach((button) => button.addEventListener('click', () => {
        ['run', 'ingest'].forEach((name) => {
            $('tab-' + name).classList.toggle('hidden', name !== button.dataset.tab);
            $('tab-' + name).classList.toggle('flex', name === button.dataset.tab);
        });
        document.querySelectorAll('.flow-tab').forEach((b) => b.classList.toggle('font-semibold', b === button));
    }));

    // ---------- Grafo ----------
    // [columna, fila]: la columna 0 es el camino principal; la 1, las salidas laterales.
    const POSITIONS = {
        prepare_connection: [0, 0], retrieve_schema: [0, 1], check_ambiguity: [0, 2], clarify: [1, 2],
        retrieve_rules: [0, 3], retrieve_directives: [0, 4], build_sql_prompt: [0, 5], generate_sql: [0, 6],
        validate_sql: [0, 7], repair_sql: [1, 8], execute_sql: [0, 8], give_up: [1, 9],
        present_results: [0, 9], empty_results: [1, 10], scrub_answer: [0, 10],
    };
    const W = 190, H = 34, GAP_X = 270, GAP_Y = 58;
    const boxes = {};
    const runs = {};
    const place = (id, index) => {
        const [col, row] = POSITIONS[id] || [2, index];
        return { x: 20 + col * GAP_X, y: 16 + row * GAP_Y };
    };

    function drawGraph() {
        const graph = $('flow-graph');
        const def = config.definition;
        if (!def) return;
        graph.setAttribute('width', 600);
        graph.setAttribute('height', 16 + 11 * GAP_Y);
        const at = {};
        def.nodes.forEach((n, i) => { at[n.id] = place(n.id, i); });
        def.edges.forEach((e) => {
            const a = at[e.from], b = at[e.to];
            if (!a || !b || e.from === e.to) return;
            const sameColumn = a.x === b.x;
            const from = sameColumn ? [a.x + W / 2, a.y + H] : [a.x + (b.x > a.x ? W : 0), a.y + H / 2];
            const to = sameColumn ? [b.x + W / 2, b.y] : [b.x + (b.x > a.x ? 0 : W), b.y + H / 2];
            graph.appendChild(svg('path', { d: `M${from} L${to}`, fill: 'none', stroke: '#94a3b8', 'stroke-width': 1 }));
        });
        def.nodes.forEach((n) => {
            const p = at[n.id];
            const group = svg('g', { tabindex: 0, cursor: 'pointer' });
            const rect = svg('rect', { x: p.x, y: p.y, width: W, height: H, fill: COLORS.idle, stroke: '#475569' });
            const label = svg('text', { x: p.x + W / 2, y: p.y + 21, 'text-anchor': 'middle', 'font-size': 11, fill: '#0f172a' }, n.label);
            group.append(rect, label);
            group.addEventListener('click', () => showDetail(n.id, n.label));
            group.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') showDetail(n.id, n.label); });
            graph.appendChild(group);
            boxes[n.id] = { rect, label, text: n.label };
        });
    }

    function showDetail(id, label) {
        $('flow-detail-title').textContent = label;
        $('flow-detail').textContent = (runs[id] || [])
            .map((r, i) => `Ejecución ${i + 1} · ${r.status} · ${r.duration_ms} ms\n${JSON.stringify(r.summary, null, 2)}`)
            .join('\n\n') || 'Este nodo no se ejecutó.';
    }

    function onNode(event, data) {
        const box = boxes[data.node];
        if (event === 'node_end') (runs[data.node] = runs[data.node] || []).push(data);
        if (box) {
            box.rect.setAttribute('fill', event === 'node_start' ? COLORS.running : COLORS[data.status] || COLORS.ok);
            const times = (runs[data.node] || []).length;
            box.label.textContent = times > 1 ? `${box.text} ×${times}` : box.text;
        } else if (event === 'node_end') {
            const intent = data.summary && data.summary.route ? ` (${data.summary.route})` : '';
            const chip = el('button', 'px-2 py-1 border border-emerald-300 bg-emerald-50', `${data.label}${intent} · ${data.duration_ms} ms`);
            chip.type = 'button';
            chip.addEventListener('click', () => showDetail(data.node, data.label));
            $('flow-route').appendChild(chip);
        }
    }

    function resetRun() {
        Object.keys(runs).forEach((k) => delete runs[k]);
        Object.values(boxes).forEach((b) => { b.rect.setAttribute('fill', COLORS.idle); b.label.textContent = b.text; });
        $('flow-route').textContent = '';
        $('flow-answer').textContent = '';
        $('flow-detail').textContent = '';
    }

    function handleSse(block) {
        const event = (block.match(/^event: (.*)$/m) || [])[1];
        const raw = (block.match(/^data: (.*)$/m) || [])[1];
        if (!event || !raw) return;
        const data = JSON.parse(raw);
        if (event === 'node_start' || event === 'node_end') onNode(event, data);
        else if (event === 'token') $('flow-answer').textContent += data.text;
        else if (event === 'error') $('flow-answer').textContent = 'Error: ' + (data.detail || data.error);
    }

    $('flow-form').addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const button = ev.target.querySelector('button');
        button.disabled = true;
        resetRun();
        try {
            const response = await post(config.urls.run, { prompt: $('flow-prompt').value }, 'text/event-stream');
            if (!response.ok) throw new Error('HTTP ' + response.status);
            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';
            for (;;) {
                const { value, done } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const blocks = buffer.split('\n\n');
                buffer = blocks.pop();
                blocks.forEach(handleSse);
            }
        } catch (error) {
            $('flow-answer').textContent = 'No se pudo ejecutar: ' + error.message;
        } finally {
            button.disabled = false;
        }
    });

    // ---------- Ingesta ----------
    const form = $('ingest-form');
    const confirmButton = $('ingest-confirm');
    const values = () => Object.fromEntries(new FormData(form).entries());
    let previewed = null;

    form.addEventListener('input', () => { confirmButton.disabled = JSON.stringify(values()) !== previewed; });

    $('ingest-file').addEventListener('change', async (ev) => {
        const file = ev.target.files[0];
        if (!file) return;
        form.elements.content.value = await file.text();
        if (!form.elements.title.value) form.elements.title.value = file.name.replace(/\.(md|txt)$/i, '');
        confirmButton.disabled = true;
    });

    form.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const sent = values();
        confirmButton.disabled = true;
        $('ingest-preview').textContent = '';
        $('ingest-summary').textContent = 'Preparando vista previa…';
        const result = await post(config.urls.preview, sent).then((r) => r.json()).catch(() => ({}));
        if (!result.success) {
            $('ingest-summary').textContent = result.message || 'No se pudo generar la vista previa.';
            return;
        }
        const data = result.data;
        $('ingest-summary').textContent = `${data.total_documents} documento(s), ${data.total_chunks} fragmento(s) · tamaño ${data.chunk_size}, solape ${data.chunk_overlap} · `
            + [data.embedding.ollama_model, data.embedding.gemini_model].filter(Boolean).join(' + ') + ` (${data.embedding.dimensions} dimensiones)`;
        data.capsules.forEach((capsule) => {
            const card = el('details', 'border border-slate-200 bg-white p-3 text-xs');
            card.open = data.capsules.length <= 5;
            card.appendChild(el('summary', 'font-bold cursor-pointer', `${capsule.title} · ${capsule.category} · ${capsule.chunks.length} fragmento(s)`));
            const tables = (capsule.metadata.related_tables || []).join(', ') || 'ninguna';
            card.appendChild(el('div', 'mt-1 text-slate-500', `Tipo: ${capsule.metadata.qtype} · Tablas: ${tables}`));
            capsule.chunks.forEach((chunk, i) => {
                card.appendChild(el('div', 'mt-2 font-semibold', `Fragmento ${i + 1} · ${chunk.length} caracteres`));
                card.appendChild(el('pre', 'whitespace-pre-wrap break-words bg-slate-50 border border-slate-200 p-2', chunk));
            });
            $('ingest-preview').appendChild(card);
        });
        previewed = JSON.stringify(sent);
        confirmButton.disabled = JSON.stringify(values()) !== previewed;
    });

    confirmButton.addEventListener('click', async () => {
        confirmButton.disabled = true;
        $('ingest-summary').textContent = 'Vectorizando…';
        const result = await post(config.urls.ingest, values()).then((r) => r.json()).catch(() => ({}));
        $('ingest-summary').textContent = result.success
            ? `Ingestado: ${result.data.chunks_created} fragmento(s).`
            : (result.message || 'No se pudo vectorizar.');
        previewed = null;
    });

    drawGraph();
})();
