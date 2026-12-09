<?php

namespace App\Http\Controllers;

use App\Services\FastApiClient;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

/**
 * Ajustes del modelo (temperatura y longitud de respuesta) por ámbito.
 * Laravel habla con el backend del chat del lado servidor, enviando el rol real del usuario autenticado.
 */
class LlmSettingsController extends Controller
{
    public const ADMIN_ROLES = ['super-admin', 'admin'];
    public const SCOPES = ['process_qa', 'sql_generation', 'general'];

    public function __construct(private FastApiClient $api) {}

    private function actor(Request $request): array
    {
        $user = $request->user();
        $role = $user?->role?->slug ?? 'guest';
        abort_unless(in_array($role, self::ADMIN_ROLES, true), 403, 'Solo administradores pueden ver los ajustes del modelo.');
        return [(string) $user->id, $role];
    }

    public function index(Request $request): View
    {
        [$userId, $role] = $this->actor($request);
        $result = $this->api->getLlmSettings($userId, $role);
        return view('settings.llm', [
            'settings' => $result['success'] ? $result['data'] : null,
            'error' => $result['success'] ? null : $result['message'],
            'isOnline' => $result['success'],
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        [$userId, $role] = $this->actor($request);
        $rules = [];
        foreach (self::SCOPES as $scope) {
            $rules["settings.$scope.temperature"] = 'nullable|numeric|between:0,1';
            $rules["settings.$scope.max_tokens"] = 'nullable|integer|between:64,4096';
        }
        $data = $request->validate($rules, [], ['settings.*.temperature' => 'temperatura', 'settings.*.max_tokens' => 'longitud máxima']);
        $payload = [];
        foreach ($data['settings'] ?? [] as $scope => $values) {
            $clean = array_filter($values ?? [], fn ($v) => $v !== null && $v !== '');
            if ($clean) {
                $payload[$scope] = array_map(fn ($v) => $v + 0, $clean);
            }
        }
        if (! $payload) {
            return back()->with('llm_error', 'No hay cambios para guardar.');
        }
        $result = $this->api->updateLlmSettings($payload, $userId, $role);
        return back()->with($result['success'] ? 'llm_ok' : 'llm_error', $result['success'] ? 'Ajustes guardados. Se aplican en menos de 30 segundos.' : $result['message']);
    }

    public function reset(Request $request): RedirectResponse
    {
        [$userId, $role] = $this->actor($request);
        $scope = $request->input('scope');
        if ($scope !== null && ! in_array($scope, self::SCOPES, true)) {
            return back()->with('llm_error', 'Ámbito inválido.');
        }
        $result = $this->api->resetLlmSettings($scope, $userId, $role);
        return back()->with($result['success'] ? 'llm_ok' : 'llm_error', $result['success'] ? 'Valores restablecidos a los de fábrica.' : $result['message']);
    }
}
