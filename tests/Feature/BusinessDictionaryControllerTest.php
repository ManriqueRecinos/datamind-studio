<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/** Diccionario de negocio (spec 021): conceptos con léxico y reglas en texto humano. */
class BusinessDictionaryControllerTest extends TestCase
{
    use RefreshDatabase;

    private function admin(): User
    {
        $this->seed(\Database\Seeders\RolesAndPermissionsSeeder::class);
        return User::factory()->create(['role_id' => Role::where('slug', 'super-admin')->firstOrFail()->id, 'is_active' => true]);
    }

    private function url(string $name, array $p = []): string
    {
        return route("training.dictionary.{$name}", $p);
    }

    public function test_page_renders_and_requires_train_permission(): void
    {
        $this->actingAs($this->admin())->get($this->url('index'))->assertOk()->assertSee('Diccionario de negocio');

        $role = Role::create(['slug' => 'viewer-test', 'name' => 'Viewer']);
        $viewer = User::factory()->create(['role_id' => $role->id, 'is_active' => true]);
        $this->actingAs($viewer)->get($this->url('index'))->assertForbidden();
        $this->actingAs($viewer)->getJson($this->url('concepts.index'))->assertForbidden();
    }

    public function test_concepts_are_proxied_with_validation(): void
    {
        Http::fake([
            '*/knowledge-graph/concepts*' => Http::response(['id' => 'c1', 'name' => 'Rollo liberado', 'rule_count' => 0], 201),
        ]);
        $user = $this->admin();

        $this->actingAs($user)->postJson($this->url('concepts.store'), [])->assertStatus(422);
        $this->actingAs($user)->postJson($this->url('concepts.store'), ['name' => 'Rollo liberado', 'description' => 'Aprobado por calidad'])
            ->assertStatus(201)->assertJsonPath('name', 'Rollo liberado');
        Http::assertSent(fn ($req) => $req->method() === 'POST' && str_ends_with($req->url(), '/knowledge-graph/concepts') && $req['name'] === 'Rollo liberado');
    }

    public function test_human_rules_are_validated_and_forwarded(): void
    {
        Http::fake(['*/knowledge-graph/concepts/c1/rules' => Http::response(['id' => 'r1', 'is_active' => true, 'vectorized' => true], 201)]);
        $user = $this->admin();

        $this->actingAs($user)->postJson($this->url('rules.store', ['concept' => 'c1']), ['text' => 'x'])->assertStatus(422);
        $this->actingAs($user)->postJson($this->url('rules.store', ['concept' => 'c1']), [
            'text' => "Un rollo liberado es el que tiene estado 'L'.", 'tables' => ['rollo'],
        ])->assertStatus(201)->assertJsonPath('vectorized', true);
        Http::assertSent(fn ($req) => $req['tables'] === ['rollo'] && str_contains($req['text'], 'rollo liberado'));
    }

    public function test_rule_toggle_lexicon_and_backend_error_messages(): void
    {
        Http::fake([
            '*/knowledge-graph/rules/r1' => Http::response(['id' => 'r1', 'is_active' => false], 200),
            '*/knowledge-graph/concepts/c1/lexicon' => Http::response(['detail' => "Ese término ya existe en el léxico de este concepto."], 409),
        ]);
        $user = $this->admin();

        $this->actingAs($user)->patchJson($this->url('rules.update', ['rule' => 'r1']), ['is_active' => false])->assertOk()->assertJsonPath('is_active', false);
        $this->actingAs($user)->postJson($this->url('lexicon.store', ['concept' => 'c1']), ['term' => 'liberado', 'meaning' => 'Aprobado'])
            ->assertStatus(409)->assertJsonPath('message', 'Ese término ya existe en el léxico de este concepto.');
    }

    public function test_interpret_a_question(): void
    {
        Http::fake(['*/knowledge-graph/dictionary/interpret' => Http::response([
            'glossary' => ['«liberado» = Rollo aprobado'], 'rules' => ["Rollo liberado: estado = 'L'"], 'tables' => ['rollo'], 'semantic' => true,
        ], 200)]);
        $user = $this->admin();

        $this->actingAs($user)->postJson($this->url('interpret'), ['question' => ''])->assertStatus(422);
        $this->actingAs($user)->postJson($this->url('interpret'), ['question' => '¿qué rollo está liberado?'])
            ->assertOk()->assertJsonPath('rules.0', "Rollo liberado: estado = 'L'");
    }
}
