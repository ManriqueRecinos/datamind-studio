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
        $this->actingAs($user)->postJson(route('training.knowledge_graph.teachings.store'), [
            'teaching_type' => 'sql_example',
            'node_id' => $node,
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

    public function test_file_rule_can_be_edited_through_the_teachings_endpoint(): void
    {
        Http::fake(['*/knowledge-graph/teachings/file_rule/*' => Http::response(['id' => 'x', 'teaching_type' => 'file_rule'], 200)]);
        $id = '33333333-3333-4333-8333-333333333333';

        $this->actingAs($this->superAdmin())
            ->patchJson(route('training.knowledge_graph.teachings.update', ['type' => 'file_rule', 'id' => $id]), [
                'payload' => ['text' => 'Nuevo texto', 'tables' => ['rollo'], 'rule_type' => 'datos'],
            ])->assertOk();

        Http::assertSent(fn ($req) => str_ends_with($req->url(), "/teachings/file_rule/{$id}") && $req['payload']['text'] === 'Nuevo texto');
    }

    public function test_unknown_teaching_type_is_not_editable(): void
    {
        Http::fake();
        $this->actingAs($this->superAdmin())
            ->patchJson(route('training.knowledge_graph.teachings.update', ['type' => 'otro', 'id' => '33333333-3333-4333-8333-333333333333']), ['title' => 'x'])
            ->assertNotFound();
        Http::assertNothingSent();
    }
}
