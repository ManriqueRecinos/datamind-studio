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

    public function test_legacy_concepts_endpoint_lists_the_global_catalog(): void
    {
        Http::fake(['*/knowledge-graph/concepts' => Http::response([
            ['id' => 'c1', 'name' => 'Movimiento por OP', 'description' => null, 'node_ids' => ['n1', 'n2'], 'lexicon_count' => 0],
        ], 200)]);
        $user = $this->superAdmin();
        $this->actingAs($user)->getJson('/training/concepts')
            ->assertOk()
            ->assertJson([['id' => 'c1', 'short_name' => 'Movimiento por OP', 'long_name' => 'Movimiento por OP', 'node_ids' => ['n1', 'n2']]]);
        $this->actingAs($user)->postJson('/training/concepts', ['short_name' => 'X'])->assertStatus(410);
    }

    public function test_concepts_are_created_apart_and_assigned_to_many_nodes(): void
    {
        Http::fake([
            '*/knowledge-graph/concepts*' => Http::response(['id' => 'c1', 'name' => 'Movimiento por OP', 'node_ids' => []], 201),
            '*/knowledge-graph/nodes/n1/concepts/c1' => Http::response(['id' => 'c1', 'node_ids' => ['n1']], 200),
        ]);
        $user = $this->superAdmin();
        $route = fn (string $name, array $p = []) => route("training.knowledge_graph.{$name}", $p);

        $this->actingAs($user)->postJson($route('concepts.create'), [])->assertStatus(422);
        $this->actingAs($user)->postJson($route('concepts.create'), ['name' => 'Movimiento por OP', 'description' => 'x'])
            ->assertStatus(201)->assertJsonPath('node_ids', []);

        $node = '11111111-1111-4111-8111-111111111111';
        $this->actingAs($user)->patchJson($route('concepts.update', ['concept' => 'c1']), ['node_ids' => [$node, 'no-uuid']])->assertStatus(422);
        $this->actingAs($user)->patchJson($route('concepts.update', ['concept' => 'c1']), ['node_ids' => [$node]])->assertSuccessful();
        Http::assertSent(fn ($req) => $req->method() === 'PATCH' && ($req['node_ids'] ?? null) === [$node]);

        Http::fake(['*/knowledge-graph/nodes/*/concepts/*' => Http::response(['id' => 'c1', 'node_ids' => ['n1']], 200)]);
        $this->actingAs($user)->putJson($route('concepts.assign', ['node' => 'n1', 'concept' => 'c1']))->assertOk()->assertJsonPath('node_ids.0', 'n1');
        Http::assertSent(fn ($req) => $req->method() === 'PUT' && str_ends_with($req->url(), '/nodes/n1/concepts/c1'));
    }

    public function test_unassigning_conflict_message_is_passed_through(): void
    {
        Http::fake(['*/knowledge-graph/nodes/n1/concepts/c1' => Http::response(['detail' => 'No se puede quitar el concepto de este nodo: tiene 2 enseñanza(s) en él. Elimínalas primero.'], 409)]);

        $this->actingAs($this->superAdmin())
            ->deleteJson(route('training.knowledge_graph.concepts.unassign', ['node' => 'n1', 'concept' => 'c1']))
            ->assertStatus(409)
            ->assertJsonPath('message', 'No se puede quitar el concepto de este nodo: tiene 2 enseñanza(s) en él. Elimínalas primero.');
    }
}
