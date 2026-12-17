<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\KitchenTimings;
use App\Services\PreparationEstimate;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class PreparationTimeTest extends TestCase
{
    use RefreshDatabase;

    protected function beforeRefreshingDatabase(): void
    {
        if (config('database.connections.pgsql.database') !== 'estacion_operaciones_test') {
            throw new \RuntimeException('Usa la base de pruebas.');
        }
    }

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-12-01 17:00:00 UTC');
        CarbonImmutable::setTestNow('2026-12-01 17:00:00 UTC');
        $this->actingAs(User::create(['name' => 'Administrador', 'username' => 'preparation', 'email' => 'prep@local.test',
            'role' => 'admin', 'active' => true, 'password' => 'Prueba-preparacion-365!']));
        foreach (['carta:pollo', 'carta:pescado', 'fondo:pollo', 'entrada:sopa', 'entrada:ensalada'] as $key) {
            [$kind, $source] = explode(':', $key);
            DB::table('menu_products')->insert(['item_key' => $key, 'kind' => $kind, 'source_id' => $source,
                'name' => $source, 'category_id' => $kind === 'carta' ? 'criollos' : null, 'price_cents' => 1000,
                'preparation_minutes' => 12, 'preparation_capacity' => 2, 'preparation_extra_minutes' => 4]);
        }
        DB::table('menu_prices')->insert([['type' => 'economico', 'price_cents' => 1200], ['type' => 'ejecutivo', 'price_cents' => 1400]]);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        CarbonImmutable::setTestNow();
        parent::tearDown();
    }

    private function createOrder(array $items): int
    {
        $total = 0;
        foreach ($items as $item) {
            $price = str_starts_with($item['productId'], 'menu-dia__') ? (str_ends_with($item['productId'], 'ejecutivo') ? 1400 : 1200) : 1000;
            $total += ($price + 100) * $item['quantity'];
        }

        return $this->postJson('/local-api/orders', ['requestId' => (string) Str::uuid(), 'expectedTotalCents' => $total,
            'customer' => ['name' => 'Cliente', 'phone' => '987654321', 'method' => 'pickup', 'payment' => 'cash'],
            'items' => $items])->assertCreated()->json('order.id');
    }

    public function test_estimate_accounts_for_capacity_and_parallel_dishes(): void
    {
        $service = app(PreparationEstimate::class);
        foreach ([1 => 12, 2 => 12, 3 => 16, 4 => 16, 5 => 20, 6 => 20] as $quantity => $minutes) {
            $this->assertSame($minutes, $service->minutes([['productId' => 'pollo', 'quantity' => $quantity]]));
        }
        DB::table('menu_products')->where('item_key', 'carta:pescado')->update(['preparation_minutes' => 18]);
        $this->assertSame(18, $service->minutes([['productId' => 'pollo', 'quantity' => 3], ['productId' => 'pescado', 'quantity' => 1]]));
        // The same dish split across lines still shares its capacity.
        $this->assertSame(16, $service->minutes([['productId' => 'pollo', 'quantity' => 2], ['productId' => 'pollo', 'quantity' => 2]]));
    }

    public function test_daily_menus_group_shared_main_and_starter_across_variants(): void
    {
        DB::table('menu_products')->where('kind', 'entrada')->update(['preparation_minutes' => 1, 'preparation_extra_minutes' => 1]);
        $items = [['productId' => 'menu-dia__pollo__sopa__economico', 'quantity' => 2],
            ['productId' => 'menu-dia__pollo__ensalada__ejecutivo', 'quantity' => 2]];
        $this->assertSame(16, app(PreparationEstimate::class)->minutes($items));
        DB::table('menu_products')->where('item_key', 'entrada:sopa')->update(['preparation_minutes' => 22]);
        $this->assertSame(22, app(PreparationEstimate::class)->minutes($items));
    }

    public function test_unconfigured_or_missing_dishes_use_fallback_and_zero_extra_minutes_is_valid(): void
    {
        $service = app(PreparationEstimate::class);
        DB::table('menu_products')->where('item_key', 'carta:pollo')->update(['preparation_minutes' => null]);
        $this->assertSame(20, $service->minutes([['productId' => 'pollo', 'quantity' => 100]]));
        $this->assertSame(20, $service->minutes([['productId' => 'eliminado', 'quantity' => 1]]));
        DB::table('menu_products')->where('item_key', 'carta:pescado')->update(['preparation_extra_minutes' => 0]);
        $this->assertSame(12, $service->minutes([['productId' => 'pescado', 'quantity' => 200]]));
    }

    public function test_catalog_validates_and_persists_preparation_without_availability_edits_clearing_it(): void
    {
        $url = '/local-api/catalog/items/carta:pollo';
        $valid = ['preparation_minutes' => 12, 'preparation_capacity' => 2, 'preparation_extra_minutes' => 4];
        foreach ([['preparation_minutes' => 0], ['preparation_minutes' => 241], ['preparation_capacity' => 0],
            ['preparation_capacity' => 201], ['preparation_extra_minutes' => -1], ['preparation_extra_minutes' => 241],
            ['preparation_minutes' => 1.5]] as $invalid) {
            $this->patchJson($url, [...$valid, ...$invalid])->assertUnprocessable();
        }
        $this->patchJson($url, ['preparation_minutes' => 12])->assertUnprocessable();
        $this->patchJson($url, ['preparation_capacity' => 2])->assertUnprocessable();
        $this->patchJson($url, $valid)->assertOk()->assertJsonPath('item.preparation_minutes', 12);
        $this->patchJson($url, ['active' => false])->assertOk()->assertJsonPath('item.preparation_capacity', 2);
        $this->patchJson($url, ['preparation_minutes' => null])->assertOk()->assertJsonPath('item.preparation_minutes', null);
        $data = ['kind' => 'entrada', 'source_id' => 'nuevo-'.Str::uuid(), 'name' => 'Nueva entrada', 'active' => true,
            'image_url' => 'https://example.com/foto.webp', ...$valid];
        $this->postJson('/local-api/catalog/items', $data)->assertCreated()->assertJsonPath('item.preparation_capacity', 2);
        $this->getJson('/local-api/catalog')->assertOk()->assertJsonFragment(['preparation_extra_minutes' => 4]);
    }

    public function test_both_preparation_actions_freeze_estimate_and_dashboard_uses_exact_deadline(): void
    {
        foreach (['ticket', 'order'] as $action) {
            $id = $this->createOrder([['productId' => 'pollo', 'quantity' => 3]]);
            $this->assertDatabaseHas('production_tickets', ['order_id' => $id, 'preparation_minutes' => null]);
            if ($action === 'ticket') {
                $this->patchJson('/local-api/orders/'.$id.'/tickets/kitchen', ['expectedStatus' => 'pending', 'expectedRevision' => 0])->assertOk();
            } else {
                $this->patchJson('/local-api/orders/'.$id, ['status' => 'preparing', 'expectedStatus' => 'pending'])->assertOk();
            }
            $this->getJson('/local-api/orders/'.$id)->assertOk()->assertJsonPath('order.tickets.0.preparationMinutes', 16);
        }
        // Catalog and fallback edits affect future preparations, not these tickets.
        DB::table('menu_products')->where('item_key', 'carta:pollo')->update(['preparation_minutes' => 60]);
        $limits = KitchenTimings::defaults();
        $limits['preparing']['minutes'] = 90;
        DB::table('kitchen_time_settings')->where('id', 1)->update(['limits' => json_encode($limits)]);
        CarbonImmutable::setTestNow('2026-12-01 17:15:59 UTC');
        $this->getJson('/local-api/dashboard')->assertOk()->assertJsonPath('attention.delayed', 0);
        CarbonImmutable::setTestNow('2026-12-01 17:16:00 UTC');
        $this->getJson('/local-api/dashboard')->assertOk()->assertJsonPath('attention.delayed', 2);
        $limits['preparing']['enabled'] = false;
        DB::table('kitchen_time_settings')->where('id', 1)->update(['limits' => json_encode($limits)]);
        $this->getJson('/local-api/dashboard')->assertOk()->assertJsonPath('attention.delayed', 0);
    }

    public function test_entering_ready_preserves_snapshot_but_uses_ready_state_limit(): void
    {
        $id = $this->createOrder([['productId' => 'pollo', 'quantity' => 3]]);
        $url = '/local-api/orders/'.$id.'/tickets/kitchen';
        $this->patchJson($url, ['expectedStatus' => 'pending', 'expectedRevision' => 0])->assertOk();
        $this->patchJson($url, ['expectedStatus' => 'preparing', 'expectedRevision' => 0])->assertOk();
        $this->assertDatabaseHas('production_tickets', ['order_id' => $id, 'status' => 'ready', 'preparation_minutes' => 16]);
        CarbonImmutable::setTestNow('2026-12-01 17:05:00 UTC');
        $this->getJson('/local-api/dashboard')->assertOk()->assertJsonPath('attention.delayed', 1);
    }
}
