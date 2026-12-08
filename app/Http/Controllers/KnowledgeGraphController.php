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
            'parent_id' => 'nullable|uuid',
        ]);
        return $this->respond($this->client->call('POST', '/nodes', $data));
    }

    public function updateNode(Request $request, string $node): JsonResponse
    {
        $data = $request->validate([
            'name' => 'sometimes|string|max:120',
            'description' => 'nullable|string',
            'scope_description' => 'nullable|string',
            'connection_id' => 'nullable|uuid',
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

    // ---------- Enseñanzas (botón único) ----------
    public function teachings(Request $request): JsonResponse
    {
        $query = array_filter($request->only(['node_id', 'teaching_type', 'status', 'limit', 'offset']));
        return $this->respond($this->client->call('GET', '/teachings', [], $query));
    }

    public function storeTeaching(Request $request): JsonResponse
    {
        $data = $request->validate([
            'teaching_type' => 'required|in:' . implode(',', self::TEACHING_TYPES),
            'node_id' => 'required|uuid',
            'title' => 'required|string|max:200',
            'description' => 'nullable|string',
            'activate' => 'sometimes|boolean',
            'payload' => 'required|array',
        ]);
        return $this->respond($this->client->call('POST', '/teachings', $data, [], (string) $request->user()?->id));
    }

    public function updateTeaching(Request $request, string $type, string $id): JsonResponse
    {
        // «file_rule» = regla cargada desde knowledge/ (se edita en la base mientras su archivo no cambie)
        abort_unless(in_array($type, [...self::TEACHING_TYPES, 'file_rule'], true), 404);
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
