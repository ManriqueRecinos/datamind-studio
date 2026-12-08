<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/** Toda regla y todo documento deben pertenecer a un nodo (spec 019). */
class TrainingContextRequiredTest extends TestCase
{
    use RefreshDatabase;

    private function admin(): User
    {
        $this->seed(\Database\Seeders\RolesAndPermissionsSeeder::class);
        return User::factory()->create(['role_id' => Role::where('slug', 'super-admin')->firstOrFail()->id, 'is_active' => true]);
    }

    private function rule(array $extra = []): array
    {
        return array_merge([
            'category' => 'business_rule',
            'title' => 'Regla de prueba',
            'content' => 'Una regla de negocio de prueba',
        ], $extra);
    }

    public function test_rule_without_node_is_rejected(): void
    {
        Http::fake();
        $this->actingAs($this->admin())
            ->postJson(route('chat.training.train'), $this->rule())
            ->assertStatus(422)
            ->assertJsonValidationErrors('node_id');
        Http::assertNothingSent();
    }

    public function test_rule_with_node_is_forwarded(): void
    {
        Http::fake(['*' => Http::response(['document_id' => 'x', 'status' => 'indexed'], 201)]);
        $this->actingAs($this->admin())
            ->postJson(route('chat.training.train'), $this->rule(['node_id' => '22222222-2222-4222-8222-222222222222']))
            ->assertSuccessful();
        Http::assertSent(fn ($req) => ($req['node_id'] ?? null) === '22222222-2222-4222-8222-222222222222');
    }

    public function test_document_ingest_without_node_is_rejected_with_clear_message(): void
    {
        Http::fake();
        $this->actingAs($this->admin())
            ->postJson(route('training.ingest'), ['file' => UploadedFile::fake()->createWithContent('manual.md', "# Manual\nTexto")])
            ->assertStatus(422)
            ->assertJsonValidationErrors('node_id')
            ->assertJsonPath('errors.node_id.0', 'Elige el nodo al que pertenece este conocimiento.');
        Http::assertNothingSent();
    }
}
