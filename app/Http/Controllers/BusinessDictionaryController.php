<?php

namespace App\Http\Controllers;

use App\Services\KnowledgeGraphClient;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

/**
 * Diccionario de negocio (spec 021): conceptos con su léxico y sus reglas en texto humano.
 * Proxy delgado hacia DataMind Core /api/v1/knowledge-graph (conceptos, léxico y reglas).
 */
class BusinessDictionaryController extends Controller
{
    public function __construct(private KnowledgeGraphClient $client)
    {
    }

    public function index(): View
    {
        return view('training.dictionary');
    }

    private function respond(array $result): JsonResponse
    {
        [$status, $body] = $result;
        return $status === 204 ? response()->json(['success' => true]) : response()->json($body, $status);
    }

    // ---------- Conceptos ----------
    public function concepts(Request $request): JsonResponse
    {
        $query = array_filter($request->only(['q']), fn ($v) => $v !== null && $v !== '');
        return $this->respond($this->client->call('GET', '/concepts', [], $query));
    }

    public function storeConcept(Request $request): JsonResponse
    {
        $data = $request->validate(['name' => 'required|string|max:150', 'description' => 'nullable|string']);
        return $this->respond($this->client->call('POST', '/concepts', $data));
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

    // ---------- Léxico: cómo lo llaman los usuarios ----------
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

    // ---------- Reglas en texto humano ----------
    public function rules(string $concept): JsonResponse
    {
        return $this->respond($this->client->call('GET', "/concepts/{$concept}/rules"));
    }

    public function storeRule(Request $request, string $concept): JsonResponse
    {
        $data = $request->validate([
            'text' => 'required|string|min:3',
            'tables' => 'nullable|array',
            'tables.*' => 'string|max:200',
            'is_active' => 'sometimes|boolean',
        ]);
        $data['tables'] = $data['tables'] ?? [];
        return $this->respond($this->client->call('POST', "/concepts/{$concept}/rules", $data));
    }

    public function updateRule(Request $request, string $rule): JsonResponse
    {
        $data = $request->validate([
            'text' => 'sometimes|string|min:3',
            'tables' => 'nullable|array',
            'tables.*' => 'string|max:200',
            'is_active' => 'sometimes|boolean',
        ]);
        return $this->respond($this->client->call('PATCH', "/rules/{$rule}", $data));
    }

    public function destroyRule(string $rule): JsonResponse
    {
        return $this->respond($this->client->call('DELETE', "/rules/{$rule}"));
    }

    // ---------- Probar cómo interpreta una pregunta ----------
    public function interpret(Request $request): JsonResponse
    {
        $data = $request->validate(['question' => 'required|string|min:2|max:2000']);
        return $this->respond($this->client->call('POST', '/dictionary/interpret', $data));
    }
}
