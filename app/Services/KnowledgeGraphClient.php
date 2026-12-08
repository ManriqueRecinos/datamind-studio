<?php

namespace App\Services;

use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Cliente del grafo de conocimiento de negocio (DataMind Core, spec 019).
 * Nodos → Conceptos → Léxico → Enseñanzas (4 tipos).
 */
class KnowledgeGraphClient
{
    protected string $baseUrl;
    protected string $apiKey;
    protected int $timeout;

    public function __construct()
    {
        $this->baseUrl = rtrim(config('services.fastapi.url', 'http://127.0.0.1:8000/api/v1'), '/') . $this->resourcePath();
        $this->apiKey = (string) config('services.fastapi.key', '');
        $this->timeout = (int) config('services.fastapi.timeout', 120);
    }

    /** Ruta del recurso en FastAPI; las subclases (p. ej. SchemaGraphClient) la reemplazan. */
    protected function resourcePath(): string
    {
        return '/knowledge-graph';
    }

    /**
     * Ejecuta la petición y devuelve [status, body] listos para responder al navegador.
     *
     * @return array{0:int,1:mixed}
     */
    public function call(string $method, string $path, array $payload = [], array $query = [], ?string $userId = null): array
    {
        try {
            $req = Http::withToken($this->apiKey)->timeout($this->timeout)->acceptJson();
            if ($userId) {
                $req = $req->withHeaders(['X-User-Id' => $userId]);
            }
            $url = $this->baseUrl . $path;
            /** @var Response $res */
            $res = match (strtoupper($method)) {
                'GET' => $req->get($url, $query),
                'POST' => $req->post($url, $payload),
                'PATCH' => $req->patch($url, $payload),
                'PUT' => $req->put($url, $payload),
                'DELETE' => $req->delete($url),
                default => throw new \InvalidArgumentException("Método no soportado: {$method}"),
            };

            if ($res->status() === 204) {
                return [204, null];
            }
            $body = $res->json();
            if ($res->failed()) {
                Log::warning('KnowledgeGraph API error', ['path' => $path, 'status' => $res->status(), 'body' => $res->body()]);
                $body = ['message' => $this->errorMessage($body, $res->status())];
            }
            return [$res->status(), $body];
        } catch (\Throwable $e) {
            Log::error('KnowledgeGraph API exception', ['path' => $path, 'error' => $e->getMessage()]);
            return [503, ['message' => 'No se pudo conectar con el motor de IA: ' . $e->getMessage()]];
        }
    }

    protected function errorMessage(mixed $body, int $status): string
    {
        $detail = is_array($body) ? ($body['detail'] ?? null) : null;
        if (is_string($detail)) {
            return $detail;
        }
        if (is_array($detail)) {
            $msgs = array_map(
                fn ($d) => trim(implode('.', array_slice((array) ($d['loc'] ?? []), 1)) . ': ' . ($d['msg'] ?? '')),
                $detail
            );
            return 'Datos inválidos — ' . implode('; ', $msgs);
        }
        return "Error del motor de IA ({$status}).";
    }
}
