<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/** Visor de flujo e ingesta: acceso con chat.train y proxy al backend. */
class FlowViewerTest extends TestCase
{
    use RefreshDatabase;

    private function user(string $slug): User
    {
        $this->seed(\Database\Seeders\RolesAndPermissionsSeeder::class);
        $role = Role::firstOrCreate(['slug' => $slug], ['name' => $slug]);

        return User::factory()->create(['role_id' => $role->id, 'is_active' => true]);
    }

    private function document(): array
    {
        return ['title' => 'Regla', 'category' => 'business_rule', 'department' => 'General', 'content' => 'Texto'];
    }

    public function test_sin_permiso_no_llega_al_backend(): void
    {
        Http::fake();
        $viewer = $this->user('viewer-test');
        $this->actingAs($viewer)->get(route('flow.index'))->assertForbidden();
        $this->actingAs($viewer)->postJson(route('flow.preview'), $this->document())->assertForbidden();
        $this->actingAs($viewer)->postJson(route('flow.ingest'), $this->document())->assertForbidden();
        Http::assertNothingSent();
    }

    public function test_admin_ve_el_flujo(): void
    {
        Http::fake([
            '*/flow/data-query' => Http::response(['engine' => 'linear', 'nodes' => [], 'edges' => []]),
            '*/knowledge/embeddings/status' => Http::response(['provider' => 'ollama', 'gemini_coverage' => null]),
        ]);
        $this->actingAs($this->user('super-admin'))->get(route('flow.index'))
            ->assertOk()->assertSee('linear')->assertSee('Confirmar y vectorizar');
    }

    public function test_vista_previa_no_ingiere(): void
    {
        Http::fake(['*/knowledge/ingest/preview' => Http::response(['capsules' => [], 'total_chunks' => 0])]);
        $this->actingAs($this->user('super-admin'))->postJson(route('flow.preview'), $this->document())
            ->assertOk()->assertJsonPath('success', true);
        Http::assertSentCount(1);
        Http::assertSent(fn (HttpRequest $r) => str_ends_with($r->url(), '/knowledge/ingest/preview'));
    }
}
