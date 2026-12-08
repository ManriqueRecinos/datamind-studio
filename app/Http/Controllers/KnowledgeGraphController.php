<?php

namespace App\Http\Controllers;

use App\Services\FastApiClient;
use App\Services\KnowledgeGraphClient;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

/**
 * Centro de Aprendizaje: grafo de conocimiento de negocio (spec 019).
 * Proxy delgado hacia DataMind Core /api/v1/knowledge-graph.
 */
class KnowledgeGraphController extends Controller
{
    private const TEACHING_TYPES = ['composite_query', 'code_state', 'sql_example', 'formula_kpi'];

    public function __construct(private KnowledgeGraphClient $client)
    {
    }

    public function index(FastApiClient $api): View
    {
        $connections = [];
        try {
            $res = $api->listConnections();
            $connections = $res['connections'] ?? (array_is_list($res) ? $res : []);
        } catch (\Throwable $e) {
            $connections = [];
        }
        return view('training.knowledge-graph', ['connections' => $connections]);
    }

    private function respond(array $result): JsonResponse
    {
        [$status, $body] = $result;
        return $status === 204 ? response()->json(['success' => true]) : response()->json($body, $status);
    }

    // ---------- Nodos ----------
    public function graph(): JsonResponse
    {
        return $this->respond($this->client->call('GET', '/graph'));
    }

    public function storeNode(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => 'required|string|max:120',
            'description' => 'nullable|string',
            'scope_description' => 'nullable|string',
            'connection_id' => 'nullable|uuid',
            'allowed_tables' => 'nullable|array',
            'allowed_tables.*' => 'string|max:120',
        ]);
        $data['allowed_tables'] = $data['allowed_tables'] ?? [];
        return $this->respond($this->client->call('POST', '/nodes', $data));
    }

    public function updateNode(Request $request, string $node): JsonResponse
    {
        $data = $request->validate([
            'name' => 'sometimes|string|max:120',
            'description' => 'nullable|string',
            'scope_description' => 'nullable|string',
            'connection_id' => 'nullable|uuid',
            'allowed_tables' => 'nullable|array',
            'allowed_tables.*' => 'string|max:120',
            'is_active' => 'sometimes|boolean',
        ]);
        return $this->respond($this->client->call('PATCH', "/nodes/{$node}", $data));
    }

    public function destroyNode(string $node): JsonResponse
    {
        return $this->respond($this->client->call('DELETE', "/nodes/{$node}"));
    }

    public function storeEdge(Request $request, string $node): JsonResponse
    {
        $data = $request->validate([
            'target_node_id' => 'required|uuid',
            'relation' => 'nullable|string|max:60',
        ]);
        $data['relation'] = $data['relation'] ?: 'relacionado';
        return $this->respond($this->client->call('POST', "/nodes/{$node}/edges", $data));
    }

    public function destroyEdge(string $edge): JsonResponse
    {
        return $this->respond($this->client->call('DELETE', "/edges/{$edge}"));
    }

    // ---------- Conceptos ----------
    public function concepts(string $node): JsonResponse
    {
        return $this->respond($this->client->call('GET', "/nodes/{$node}/concepts"));
    }

    public function storeConcept(Request $request, string $node): JsonResponse
    {
        $data = $request->validate(['name' => 'required|string|max:150', 'description' => 'nullable|string']);
        return $this->respond($this->client->call('POST', "/nodes/{$node}/concepts", $data));
    }

    public function updateConcept(Request $request, string $concept): JsonResponse
    {
        $data = $request->validate(['name' => 'sometimes|string|max:150', 'description' => 'nullable|string']);
        return $this->respond($this->client->call('PATCH', "/concepts/{$concept}", $data));
    }

    public function destroyConcept(string $concept): JsonResponse
    {
        return $this->respond($this->client->call('DELETE', "/concepts/{$concept}"));
    }

    // ---------- Léxico ----------
    public function lexicon(string $concept): JsonResponse
    {
        return $this->respond($this->client->call('GET', "/concepts/{$concept}/lexicon"));
    }

    public function storeLexicon(Request $request, string $concept): JsonResponse
    {
        $data = $request->validate([
            'term' => 'required|string|max:80',
            'meaning' => 'required|string|max:255',
            'synonyms' => 'nullable|array',
            'synonyms.*' => 'string|max:120',
            'notes' => 'nullable|string',
        ]);
        $data['synonyms'] = $data['synonyms'] ?? [];
        return $this->respond($this->client->call('POST', "/concepts/{$concept}/lexicon", $data));
    }

    public function updateLexicon(Request $request, string $term): JsonResponse
    {
        $data = $request->validate([
            'term' => 'sometimes|string|max:80',
            'meaning' => 'sometimes|string|max:255',
            'synonyms' => 'nullable|array',
            'synonyms.*' => 'string|max:120',
            'notes' => 'nullable|string',
        ]);
        return $this->respond($this->client->call('PATCH', "/lexicon/{$term}", $data));
    }

    public function destroyLexicon(string $term): JsonResponse
    {
        return $this->respond($this->client->call('DELETE', "/lexicon/{$term}"));
    }

    // ---------- Compatibilidad con selectores antiguos de conceptos ----------
    /**
     * Devuelve todos los conceptos (de todos los nodos) con la forma antigua
     * {id, short_name, long_name, description} para no romper los selectores existentes.
     */
    public function legacyConcepts(): JsonResponse
    {
        [$status, $graph] = $this->client->call('GET', '/graph');
        if ($status !== 200) {
            return response()->json($graph, $status);
        }
        $out = [];
        foreach ($graph['nodes'] ?? [] as $node) {
            [$cStatus, $concepts] = $this->client->call('GET', "/nodes/{$node['id']}/concepts");
            if ($cStatus !== 200) {
                continue;
            }
            foreach ($concepts as $c) {
                $out[] = [
                    'id' => $c['id'],
                    'node_id' => $node['id'],
                    'short_name' => $c['name'],
                    'long_name' => $node['name'] . ' / ' . $c['name'],
                    'description' => $c['description'] ?? '',
                    'created_at' => $c['created_at'] ?? null,
                ];
            }
        }
        return response()->json($out);
    }

    public function legacyConceptWrite(): JsonResponse
    {
        return response()->json([
            'message' => 'Los conceptos ahora se crean dentro de un nodo en el Centro de Aprendizaje & Memoria de la IA.',
            'redirect' => route('training.knowledge_graph.index'),
        ], 410);
    }

    // ---------- Enseñanzas (botón único) ----------
    public function teachings(Request $request): JsonResponse
    {
        $query = array_filter($request->only(['node_id', 'concept_id', 'teaching_type', 'status', 'limit', 'offset']));
        return $this->respond($this->client->call('GET', '/teachings', [], $query));
    }

    public function storeTeaching(Request $request): JsonResponse
    {
        $data = $request->validate([
            'teaching_type' => 'required|in:' . implode(',', self::TEACHING_TYPES),
            'node_id' => 'required|uuid',
            'concept_id' => 'required|uuid',
            'title' => 'required|string|max:200',
            'description' => 'nullable|string',
            'activate' => 'sometimes|boolean',
            'payload' => 'required|array',
        ]);
        return $this->respond($this->client->call('POST', '/teachings', $data, [], (string) $request->user()?->id));
    }

    public function updateTeaching(Request $request, string $type, string $id): JsonResponse
    {
        abort_unless(in_array($type, self::TEACHING_TYPES, true), 404);
        $data = $request->validate([
            'title' => 'sometimes|string|max:200',
            'description' => 'nullable|string',
            'payload' => 'sometimes|array',
        ]);
        return $this->respond($this->client->call('PATCH', "/teachings/{$type}/{$id}", $data));
    }

    public function changeTeachingStatus(Request $request, string $type, string $id): JsonResponse
    {
        abort_unless(in_array($type, self::TEACHING_TYPES, true), 404);
        $data = $request->validate(['status' => 'required|in:draft,active,archived']);
        return $this->respond($this->client->call('POST', "/teachings/{$type}/{$id}/status", $data));
    }

    public function destroyTeaching(string $type, string $id): JsonResponse
    {
        abort_unless(in_array($type, self::TEACHING_TYPES, true), 404);
        return $this->respond($this->client->call('DELETE', "/teachings/{$type}/{$id}"));
    }
}
