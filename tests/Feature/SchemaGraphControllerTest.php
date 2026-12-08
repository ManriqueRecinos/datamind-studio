<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class SchemaGraphControllerTest extends TestCase
{
    use RefreshDatabase;

    private const CONN = '11111111-1111-4111-8111-111111111111';
    private const OBJ = '22222222-2222-4222-8222-222222222222';

    private function superAdmin(): User
    {
        $this->seed(\Database\Seeders\RolesAndPermissionsSeeder::class);
        return User::factory()->create(['role_id' => Role::where('slug', 'super-admin')->firstOrFail()->id, 'is_active' => true]);
    }

    private function plainUser(): User
    {
        $this->seed(\Database\Seeders\RolesAndPermissionsSeeder::class);
        $role = Role::create(['slug' => 'viewer-test', 'name' => 'Viewer']);
        return User::factory()->create(['role_id' => $role->id, 'is_active' => true]);
    }

    private function url(string $name, array $extra = []): string
    {
        return route("connections.schema.{$name}", ['connection' => self::CONN] + $extra);
    }

    public function test_graph_is_proxied_with_filters(): void
    {
        Http::fake(['*/schema-graph/*/graph*' => Http::response(['nodes' => [['id' => 'a', 'name' => 'op']], 'edges' => [], 'truncated' => false], 200)]);

        $this->actingAs($this->superAdmin())
            ->getJson($this->url('graph') . '?objects=op&depth=2&min_confidence=0.7&kinds=explicit_fk')
            ->assertOk()
            ->assertJsonPath('nodes.0.name', 'op');

        Http::assertSent(fn ($req) => str_contains($req->url(), '/schema-graph/' . self::CONN . '/graph')
            && $req['objects'] === 'op' && $req['depth'] === '2' && $req['kinds'] === 'explicit_fk');
    }

    public function test_analyze_validates_options_and_forwards(): void
    {
        Http::fake(['*/analyze' => Http::response(['id' => 'run-1', 'status' => 'running'], 202)]);
        $user = $this->superAdmin();

        $this->actingAs($user)->postJson($this->url('analyze'), ['max_sample' => 3])->assertStatus(422);
        $this->actingAs($user)->postJson($this->url('analyze'), ['sample_values' => true, 'enrich' => false, 'tables' => ['op']])
            ->assertStatus(202)->assertJsonPath('id', 'run-1');
        Http::assertSent(fn ($req) => str_ends_with($req->url(), '/' . self::CONN . '/analyze') && $req['tables'] === ['op']);
    }

    public function test_relation_review_and_manual_relation(): void
    {
        Http::fake([
            '*/relations/rel-1' => Http::response(['id' => 'rel-1', 'status' => 'rejected'], 200),
            '*/relations' => Http::response(['id' => 'rel-2', 'kind' => 'manual'], 201),
        ]);
        $user = $this->superAdmin();

        $this->actingAs($user)->patchJson($this->url('relations.update', ['relation' => 'rel-1']), ['status' => 'nope'])->assertStatus(422);
        $this->actingAs($user)->patchJson($this->url('relations.update', ['relation' => 'rel-1']), ['status' => 'rejected'])
            ->assertOk()->assertJsonPath('status', 'rejected');

        // origen y destino deben ser distintos
        $this->actingAs($user)->postJson($this->url('relations.store'), [
            'source_object_id' => self::OBJ, 'target_object_id' => self::OBJ, 'source_columns' => ['a'], 'target_columns' => ['b'],
        ])->assertStatus(422);
        $this->actingAs($user)->postJson($this->url('relations.store'), [
            'source_object_id' => self::OBJ, 'target_object_id' => '33333333-3333-4333-8333-333333333333',
            'source_columns' => ['id_empresa'], 'target_columns' => ['id'],
        ])->assertStatus(201)->assertJsonPath('kind', 'manual');
    }

    public function test_backend_errors_are_passed_through_with_message(): void
    {
        Http::fake(['*/objects/*' => Http::response(['detail' => 'Objeto no encontrado.'], 404)]);

        $this->actingAs($this->superAdmin())
            ->getJson($this->url('object', ['object' => self::OBJ]))
            ->assertStatus(404)->assertJson(['message' => 'Objeto no encontrado.']);
    }

    public function test_health_and_finding_dismissal(): void
    {
        Http::fake([
            '*/findings/f-1' => Http::response(['id' => 'f-1', 'status' => 'dismissed'], 200),
            '*/health*' => Http::response([['id' => 'f-1', 'rule' => 'no_primary_key', 'severity' => 'medium']], 200),
        ]);
        $user = $this->superAdmin();

        $this->actingAs($user)->getJson($this->url('health') . '?severity=medium&status=open')->assertOk()->assertJsonPath('0.rule', 'no_primary_key');
        $this->actingAs($user)->patchJson($this->url('findings.update', ['finding' => 'f-1']), ['status' => 'dismissed'])->assertOk();
        $this->actingAs($user)->patchJson($this->url('findings.update', ['finding' => 'f-1']), ['status' => 'x'])->assertStatus(422);
    }

    public function test_changes_require_connections_manage_but_reading_does_not(): void
    {
        Http::fake(['*' => Http::response(['nodes' => [], 'edges' => []], 200)]);
        $viewer = $this->plainUser();

        $this->actingAs($viewer)->getJson($this->url('graph') . '?objects=op')->assertOk();
        $this->actingAs($viewer)->postJson($this->url('analyze'), [])->assertForbidden();
        $this->actingAs($viewer)->patchJson($this->url('relations.update', ['relation' => 'rel-1']), ['status' => 'confirmed'])->assertForbidden();
        $this->actingAs($viewer)->postJson($this->url('vectorize'), [])->assertForbidden();
    }
}
