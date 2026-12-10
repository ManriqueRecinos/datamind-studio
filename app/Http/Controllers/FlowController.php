<?php

namespace App\Http\Controllers;

use App\Services\FastApiClient;
use App\Services\FlowClient;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Visor de ejecución del chat e ingesta con vista previa. Protegido por permission:chat.train. */
class FlowController extends Controller
{
    public function __construct(private FlowClient $flow, private FastApiClient $api) {}

    public function index(): View
    {
        $definition = $this->flow->definition();
        $embeddings = $this->flow->embeddingsStatus();

        return view('flow.index', [
            'definition' => $definition['success'] ? $definition['data'] : null,
            'embeddings' => $embeddings['success'] ? $embeddings['data'] : null,
            'error' => $definition['success'] ? null : $definition['message'],
            'isOnline' => $definition['success'],
        ]);
    }

    public function run(Request $request): StreamedResponse
    {
        $data = $request->validate([
            'prompt' => 'required|string|max:2000',
            'connection_id' => 'nullable|string',
        ]);
        $user = $request->user();

        return $this->flow->stream(array_filter([
            'prompt' => $data['prompt'],
            'connection_id' => $data['connection_id'] ?? null,
            'user_id' => (string) $user->id,
            'user_role' => $user->role?->slug ?? 'user',
            'user_permissions' => ['chat.use', 'chat.train'],
        ]));
    }

    public function preview(Request $request): JsonResponse
    {
        $result = $this->flow->preview($this->document($request));

        return response()->json($result, $result['success'] ? 200 : 502);
    }

    public function ingest(Request $request): JsonResponse
    {
        $result = $this->api->ingestKnowledgeDocument($this->document($request));

        return response()->json($result, $result['success'] ? 200 : 502);
    }

    private function document(Request $request): array
    {
        $data = $request->validate([
            'title' => 'required|string|max:255',
            'category' => 'required|in:process_manual,business_rule,kpi_formula,sql_example',
            'department' => 'required|string|max:100',
            'content' => 'required|string|max:200000',
        ]);

        return $data + ['metadata' => ['source' => 'visor_ingesta']];
    }
}
