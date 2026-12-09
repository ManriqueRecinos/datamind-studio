<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/** Ajustes del modelo del chat: solo administradores, validación de rangos y proxy al backend. */
class LlmSettingsTest extends TestCase
{
    use RefreshDatabase;

    private function settingsPayload(): array
    {
        $f = fn ($v, $min, $max) => ['value' => $v, 'source' => 'default', 'default' => $v, 'min' => $min, 'max' => $max];
        $scope = ['temperature' => $f(0.15, 0, 1), 'max_tokens' => $f(1500, 64, 4096)];
        return ['process_qa' => $scope, 'sql_generation' => $scope, 'general' => $scope];
    }

    private function admin(): User
    {
        $this->seed(\Database\Seeders\RolesAndPermissionsSeeder::class);
        return User::factory()->create(['role_id' => Role::where('slug', 'super-admin')->firstOrFail()->id, 'is_active' => true]);
    }

    public function test_no_admin_recibe_403(): void
    {
        $this->seed(\Database\Seeders\RolesAndPermissionsSeeder::class);
        $role = Role::create(['slug' => 'viewer-test', 'name' => 'Viewer']);
        $viewer = User::factory()->create(['role_id' => $role->id, 'is_active' => true]);
        Http::fake();
        $this->actingAs($viewer)->get(route('settings.llm.index'))->assertForbidden();
        $this->actingAs($viewer)->put(route('settings.llm.update'), [])->assertForbidden();
        Http::assertNothingSent();
    }

    public function test_admin_ve_la_pantalla_y_se_envia_su_rol_real(): void
    {
        Http::fake(['*/settings/llm*' => Http::response($this->settingsPayload())]);
        $this->actingAs($this->admin())->get(route('settings.llm.index'))->assertOk()->assertSee('Preguntas de procesos')->assertSee('0.15');
        Http::assertSent(fn (HttpRequest $r) => $r->method() === 'GET' && $r->header('X-User-Role')[0] === 'super-admin');
    }

    public function test_rangos_invalidos_no_llegan_al_backend(): void
    {
        Http::fake();
        $this->actingAs($this->admin())->from(route('settings.llm.index'))
            ->put(route('settings.llm.update'), ['settings' => ['process_qa' => ['temperature' => 1.5, 'max_tokens' => 10]]])
            ->assertSessionHasErrors(['settings.process_qa.temperature', 'settings.process_qa.max_tokens']);
        Http::assertNothingSent();
    }

    public function test_guardar_y_restablecer(): void
    {
        Http::fake(['*/settings/llm*' => Http::response($this->settingsPayload())]);
        $admin = $this->admin();
        $this->actingAs($admin)->from(route('settings.llm.index'))
            ->put(route('settings.llm.update'), ['settings' => ['process_qa' => ['temperature' => '0.1', 'max_tokens' => '1200']]])
            ->assertRedirect(route('settings.llm.index'))->assertSessionHas('llm_ok');
        Http::assertSent(fn (HttpRequest $r) => $r->method() === 'PUT' && $r['process_qa']['temperature'] == 0.1 && $r['process_qa']['max_tokens'] == 1200);

        $this->actingAs($admin)->from(route('settings.llm.index'))
            ->delete(route('settings.llm.reset'), ['scope' => 'process_qa'])->assertSessionHas('llm_ok');
        Http::assertSent(fn (HttpRequest $r) => $r->method() === 'DELETE' && str_contains($r->url(), 'scope=process_qa'));
    }

    public function test_backend_caido_muestra_mensaje(): void
    {
        Http::fake(['*/settings/llm*' => fn () => throw new \Illuminate\Http\Client\ConnectionException('down')]);
        $this->actingAs($this->admin())->get(route('settings.llm.index'))->assertOk()->assertSee('no responde');
    }
}
