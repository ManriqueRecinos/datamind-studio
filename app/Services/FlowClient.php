<?php

namespace App\Services;

use GuzzleHttp\Client as GuzzleClient;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Llamadas del visor de flujo al backend (spec 018 de datamind-core). */
class FlowClient
{
    private string $baseUrl;
    private string $apiKey;

    public function __construct()
    {
        $this->baseUrl = rtrim(config('services.fastapi.url', 'http://127.0.0.1:8000/api/v1'), '/');
        $this->apiKey = (string) config('services.fastapi.key', 'datamind_api_secret_token_2026');
    }

    public function definition(): array
    {
        return $this->json('get', '/flow/data-query');
    }

    public function embeddingsStatus(): array
    {
        return $this->json('get', '/knowledge/embeddings/status');
    }

    public function preview(array $payload): array
    {
        return $this->json('post', '/knowledge/ingest/preview', $payload);
    }

    private function json(string $method, string $path, array $payload = []): array
    {
        try {
            $request = Http::withToken($this->apiKey)->acceptJson()->timeout(60);
            $response = $method === 'get' ? $request->get($this->baseUrl . $path) : $request->post($this->baseUrl . $path, $payload);

            return $response->successful()
                ? ['success' => true, 'data' => $response->json()]
                : ['success' => false, 'message' => 'El backend respondió ' . $response->status() . '.'];
        } catch (\Throwable $e) {
            Log::warning('Visor de flujo: backend no disponible', ['error' => $e->getMessage()]);

            return ['success' => false, 'message' => 'El backend del chat no responde. Verifica que esté encendido.'];
        }
    }

    /** Ejecuta una pregunta real pidiendo los eventos por nodo y reenvía el SSE tal cual. */
    public function stream(array $payload): StreamedResponse
    {
        return response()->stream(function () use ($payload) {
            @set_time_limit(300);
            while (ob_get_level() > 0) {
                ob_end_flush();
            }
            try {
                $response = (new GuzzleClient(['timeout' => 240, 'read_timeout' => 240]))->post($this->baseUrl . '/chat/stream', [
                    'headers' => ['Authorization' => "Bearer {$this->apiKey}", 'Accept' => 'text/event-stream'],
                    'json' => $payload + ['flow_events' => true],
                    'stream' => true,
                ]);
                $body = $response->getBody();
                while (! $body->eof()) {
                    echo $body->read(256);
                    flush();
                }
            } catch (\Throwable $e) {
                Log::error('Visor de flujo: error en el stream', ['error' => $e->getMessage()]);
                echo "event: error\ndata: " . json_encode(['detail' => 'El backend del chat no responde.']) . "\n\n";
                flush();
            }
        }, 200, ['Content-Type' => 'text/event-stream', 'Cache-Control' => 'no-cache, no-transform', 'X-Accel-Buffering' => 'no']);
    }
}
