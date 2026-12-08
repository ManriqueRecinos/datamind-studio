<?php

namespace Tests\Feature;

use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class KnowledgeGraphControllerTest extends TestCase
{
    use RefreshDatabase;

    private function superAdmin(): User
    {
        $this->seed(\Database\Seeders\RolesAndPermissionsSeeder::class);
        $role = Role::where('slug', 'super-admin')->firstOrFail();
        return User::factory()->create(['role_id' => $role->id, 'is_active' => true]);
    }

    private function userWithoutTrain(): User
    {
        $this->seed(\Database\Seeders\RolesAndPermissionsSeeder::class);
        $role = Role::create(['slug' => 'viewer-test', 'name' => 'Viewer']);
        return User::factory()->create(['role_id' => $role->id, 'is_active' => true]);
    }

    public function test_graph_is_proxied(): void
    {
        Http::fake(['*/knowledge-graph/graph' => Http::response(['nodes' => [], 'edges' => []], 200)]);

        $this->actingAs($this->superAdmin())
            ->getJson(route('training.knowledge_graph.graph'))
            ->assertOk()
            ->assertJson(['nodes' => [], 'edges' => []]);
    }

    public function test_store_teaching_validates_and_forwards(): void
    {
        Http::fake(['*/knowledge-graph/teachings' => Http::response(['id' => 'x', 'status' => 'active', 'chunks_created' => 1], 201)]);
        $user = $this->superAdmin();

        $this->actingAs($user)->postJson(route('training.knowledge_graph.teachings.store'), [
            'teaching_type' => 'otro',
        ])->assertStatus(422);

        $node = '11111111-1111-4111-8111-111111111111';
        $concept = '22222222-2222-4222-8222-222222222222';
        $this->actingAs($user)->postJson(route('training.knowledge_graph.teachings.store'), [
            'teaching_type' => 'sql_example',
            'node_id' => $node,
            'concept_id' => $concept,
            'title' => 'Movimientos',
            'payload' => ['question' => '¿Movimientos?', 'sql' => 'SELECT 1'],
        ])->assertStatus(201)->assertJson(['status' => 'active']);

        Http::assertSent(fn ($req) => str_ends_with($req->url(), '/knowledge-graph/teachings')
            && $req['teaching_type'] === 'sql_example'
            && $req['node_id'] === $node
            && $req->hasHeader('X-User-Id', (string) $user->id));
    }

    public function test_backend_errors_are_passed_through_with_message(): void
    {
        Http::fake(['*/knowledge-graph/nodes' => Http::response(['detail' => "Ya existe un nodo llamado 'Producción'."], 409)]);

        $this->actingAs($this->superAdmin())
            ->postJson(route('training.knowledge_graph.nodes.store'), ['name' => 'Producción'])
            ->assertStatus(409)
            ->assertJson(['message' => "Ya existe un nodo llamado 'Producción'."]);
    }

    public function test_requires_train_permission(): void
    {
        Http::fake();
        $this->actingAs($this->userWithoutTrain())
            ->getJson(route('training.knowledge_graph.graph'))
            ->assertForbidden();
        Http::assertNothingSent();
    }

    public function test_legacy_concepts_endpoint_flattens_new_model(): void
    {
        Http::fake([
            '*/knowledge-graph/graph' => Http::response(['nodes' => [['id' => 'n1', 'name' => 'Producción']], 'edges' => []], 200),
            '*/knowledge-graph/nodes/n1/concepts' => Http::response([['id' => 'c1', 'name' => 'Movimiento por OP', 'description' => null]], 200),
        ]);
        $user = $this->superAdmin();
        $this->actingAs($user)->getJson('/training/concepts')
            ->assertOk()
            ->assertJson([['id' => 'c1', 'node_id' => 'n1', 'short_name' => 'Movimiento por OP', 'long_name' => 'Producción / Movimiento por OP']]);
        $this->actingAs($user)->postJson('/training/concepts', ['short_name' => 'X'])->assertStatus(410);
    }
}
