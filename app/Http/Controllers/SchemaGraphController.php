<?php

namespace App\Http\Controllers;

use App\Services\SchemaGraphClient;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Mapa de relaciones, catálogo y salud del esquema de una base conectada (spec 020).
 * Proxy delgado hacia DataMind Core /api/v1/schema-graph/{connection}.
 */
class SchemaGraphController extends Controller
{
    public function __construct(private SchemaGraphClient $client)
    {
    }

    private function respond(array $result): JsonResponse
    {
        [$status, $body] = $result;
        return $status === 204 ? response()->json(['success' => true]) : response()->json($body, $status);
    }

    // ---------- Análisis ----------
    public function analyze(Request $request, string $connection): JsonResponse
    {
        $data = $request->validate([
            'sample_values' => 'sometimes|boolean',
            'enrich' => 'sometimes|boolean',
            'vectorize' => 'sometimes|boolean',
            'include_routines' => 'sometimes|boolean',
            'force_vectorize' => 'sometimes|boolean',
            'all_objects' => 'sometimes|boolean',
            'tables' => 'sometimes|array',
            'tables.*' => 'string|max:200',
            'max_sample' => 'sometimes|integer|min:10|max:5000',
            'max_checks' => 'sometimes|integer|min:0|max:2000',
        ]);
        return $this->respond($this->client->call('POST', "/{$connection}/analyze", $data));
    }

    public function run(string $connection, string $run): JsonResponse
    {
        return $this->respond($this->client->call('GET', "/{$connection}/runs/{$run}"));
    }

    public function runs(string $connection): JsonResponse
    {
        return $this->respond($this->client->call('GET', "/{$connection}/runs", [], ['limit' => 5]));
    }

    public function cancelRun(string $connection, string $run): JsonResponse
    {
        return $this->respond($this->client->call('POST', "/{$connection}/runs/{$run}/cancel"));
    }

    public function vectorize(Request $request, string $connection): JsonResponse
    {
        $data = $request->validate([
            'force' => 'sometimes|boolean',
            'all_objects' => 'sometimes|boolean',
            'tables' => 'sometimes|array',
            'tables.*' => 'string|max:200',
            'include_routines' => 'sometimes|boolean',
        ]);
        return $this->respond($this->client->call('POST', "/{$connection}/vectorize", $data));
    }

    // ---------- Objetos y grafo ----------
    public function objects(Request $request, string $connection): JsonResponse
    {
        $query = array_filter($request->only(['type', 'q', 'schema', 'sort', 'limit', 'offset']), fn ($v) => $v !== null && $v !== '');
        return $this->respond($this->client->call('GET', "/{$connection}/objects", [], $query));
    }

    public function object(string $connection, string $object): JsonResponse
    {
        return $this->respond($this->client->call('GET', "/{$connection}/objects/{$object}"));
    }

    public function updateObject(Request $request, string $connection, string $object): JsonResponse
    {
        $data = $request->validate([
            'business_name' => 'nullable|string|max:200',
            'semantic_description' => 'nullable|string',
            'confirm' => 'sometimes|boolean',
        ]);
        return $this->respond($this->client->call('PATCH', "/{$connection}/objects/{$object}", $data));
    }

    public function graph(Request $request, string $connection): JsonResponse
    {
        $query = array_filter($request->only(['objects', 'depth', 'min_confidence', 'kinds', 'statuses', 'limit']), fn ($v) => $v !== null && $v !== '');
        return $this->respond($this->client->call('GET', "/{$connection}/graph", [], $query));
    }

    // ---------- Relaciones ----------
    public function storeRelation(Request $request, string $connection): JsonResponse
    {
        $data = $request->validate([
            'source_object_id' => 'required|uuid',
            'target_object_id' => 'required|uuid|different:source_object_id',
            'source_columns' => 'required|array|min:1',
            'source_columns.*' => 'string|max:200',
            'target_columns' => 'required|array|min:1',
            'target_columns.*' => 'string|max:200',
        ]);
        return $this->respond($this->client->call('POST', "/{$connection}/relations", $data));
    }

    public function updateRelation(Request $request, string $connection, string $relation): JsonResponse
    {
        $data = $request->validate(['status' => 'required|in:confirmed,rejected,suggested']);
        return $this->respond($this->client->call('PATCH', "/{$connection}/relations/{$relation}", $data));
    }

    // ---------- Salud ----------
    public function health(Request $request, string $connection): JsonResponse
    {
        $query = array_filter($request->only(['severity', 'status']), fn ($v) => $v !== null && $v !== '');
        return $this->respond($this->client->call('GET', "/{$connection}/health", [], $query));
    }

    public function updateFinding(Request $request, string $connection, string $finding): JsonResponse
    {
        $data = $request->validate(['status' => 'required|in:open,dismissed']);
        return $this->respond($this->client->call('PATCH', "/{$connection}/findings/{$finding}", $data));
    }
}
