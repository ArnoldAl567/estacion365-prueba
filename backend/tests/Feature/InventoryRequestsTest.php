<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\Inventory\InventoryMovements;
use App\Services\Inventory\InventoryPurchases;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class InventoryRequestsTest extends TestCase
{
    use RefreshDatabase;

    private function staff(string $role = 'stock'): User
    {
        $key = Str::lower(Str::random(12));

        return User::create(['name' => 'Inventario de prueba', 'username' => $key, 'email' => $key.'@local.test',
            'role' => $role, 'active' => true, 'password' => 'Prueba-inventario-365!']);
    }

    private function item(string $name = 'Arroz de prueba'): int
    {
        return $this->postJson('/local-api/inventory/master/items', ['name' => $name,
            'unit_id' => DB::table('inventory_units')->where('symbol', 'kg')->value('id'), 'minimum_milli' => 0])
            ->assertOk()->json('id');
    }

    private function supplier(): int
    {
        return $this->postJson('/local-api/inventory/master/suppliers', ['name' => 'Proveedor de prueba', 'contact' => '098765432'])
            ->assertOk()->json('id');
    }

    public function test_permissions_are_checked_before_validating_inventory_payloads(): void
    {
        $paths = ['master/units', 'master/suppliers', 'master/items', 'categories', 'purchases', 'movements', 'recipes', 'batches', 'plans'];
        $this->getJson('/local-api/inventory')->assertUnauthorized();
        $this->actingAs($this->staff('waiter'));
        foreach ($paths as $path) {
            $this->postJson('/local-api/inventory/'.$path, [])->assertForbidden();
        }
        $this->assertDatabaseCount('inventory_items', 0);
        $this->assertDatabaseCount('inventory_purchases', 0);
    }

    public function test_record_ids_are_validated_safely_and_updates_can_keep_their_own_unique_values(): void
    {
        $this->actingAs($this->staff());
        $url = '/local-api/inventory/master/units';
        $body = ['name' => 'Bolsa de prueba', 'symbol' => 'bp'];
        $id = $this->postJson($url, $body)->assertOk()->json('id');
        $this->postJson($url, ['id' => $id, ...$body])->assertOk()->assertJsonPath('id', $id);
        foreach ([['nested'], '1 OR 1=1', 999999999] as $invalidId) {
            $this->postJson($url, ['id' => $invalidId, ...$body])->assertUnprocessable()->assertJsonValidationErrors('id');
        }
        $this->postJson($url, ['name' => 'Otra bolsa', 'symbol' => 'bp'])->assertUnprocessable()->assertJsonValidationErrors('symbol');
        $this->assertDatabaseHas('inventory_units', ['id' => $id, ...$body]);
    }

    public function test_only_validated_item_fields_can_be_persisted(): void
    {
        $this->actingAs($this->staff());
        $id = $this->postJson('/local-api/inventory/master/items', ['name' => 'Insumo sin stock inicial',
            'unit_id' => DB::table('inventory_units')->where('symbol', 'kg')->value('id'), 'minimum_milli' => 0,
            'stock_milli' => 999000, 'stock_value_cents' => 99900])->assertOk()->json('id');
        $this->assertDatabaseHas('inventory_items', ['id' => $id, 'stock_milli' => 0, 'stock_value_cents' => 0]);
        $this->assertDatabaseCount('inventory_movements', 0);
    }

    public function test_invalid_purchase_lines_do_not_create_purchases_movements_or_stock(): void
    {
        $this->actingAs($this->staff());
        $item = $this->item();
        $supplier = $this->supplier();
        foreach ([['quantity_milli' => 0, 'cost_cents' => 500], ['quantity_milli' => 1000, 'cost_cents' => -1],
            ['quantity_milli' => 1.25, 'cost_cents' => 500]] as $invalid) {
            $this->postJson('/local-api/inventory/purchases', ['request_id' => (string) Str::uuid(), 'supplier_id' => $supplier,
                'lines' => [['item_id' => $item, ...$invalid]]])->assertUnprocessable();
        }
        $line = ['item_id' => $item, 'quantity_milli' => 1000, 'cost_cents' => 500];
        $this->postJson('/local-api/inventory/purchases', ['request_id' => (string) Str::uuid(), 'supplier_id' => $supplier,
            'lines' => [$line, $line]])->assertUnprocessable()->assertJsonValidationErrors('lines.1.item_id');
        $this->assertDatabaseCount('inventory_purchases', 0);
        $this->assertDatabaseCount('inventory_movements', 0);
        $this->assertDatabaseHas('inventory_items', ['id' => $item, 'stock_milli' => 0, 'stock_value_cents' => 0]);
    }

    public function test_purchase_can_mix_measured_items_and_amount_only_items(): void
    {
        $this->actingAs($this->staff('admin'));
        $culantro = $this->item('Culantro');
        $rice = $this->item();
        $supplier = $this->supplier();
        $url = '/local-api/inventory/purchases';
        $this->postJson($url, ['request_id' => (string) Str::uuid(), 'supplier_id' => $supplier,
            'lines' => [['item_id' => $culantro, 'quantity_milli' => 1000, 'cost_cents' => 500]]])->assertOk();
        $incident = $this->postJson('/local-api/inventory/incidents', [
            'request_id' => (string) Str::uuid(), 'kind' => 'merma', 'item_id' => $culantro,
            'quantity_milli' => 100, 'reason' => 'Merma de prueba', 'expected_stock_milli' => 1000, 'expected_stock_value_cents' => 500,
        ])->assertOk()->json('id');

        $purchase = ['request_id' => (string) Str::uuid(), 'supplier_id' => $supplier, 'lines' => [
            ['item_id' => $culantro, 'quantity_milli' => null, 'cost_cents' => 200],
            ['item_id' => $rice, 'quantity_milli' => 3000, 'cost_cents' => 1200],
        ]];
        $id = $this->postJson($url, $purchase)->assertOk()->json('id');
        $this->postJson($url, $purchase)->assertOk()->assertJsonPath('id', $id);
        $this->getJson($url.'/'.$id)->assertOk()->assertJsonPath('total_cents', 1400)
            ->assertJsonPath('lines.0.quantity_milli', null)->assertJsonPath('lines.0.cost_cents', 200)
            ->assertJsonPath('lines.1.quantity_milli', 3000);
        $this->assertDatabaseHas('inventory_items', ['id' => $culantro, 'stock_milli' => 1000, 'stock_value_cents' => 500]);
        $this->assertDatabaseHas('inventory_items', ['id' => $rice, 'stock_milli' => 3000, 'stock_value_cents' => 1200]);

        $this->postJson('/local-api/inventory/incidents/'.$incident.'/apply')->assertOk();
        $this->postJson($url.'/'.$id.'/cancel', ['reason' => 'Compra duplicada'])->assertOk();
        $this->assertDatabaseHas('inventory_items', ['id' => $culantro, 'stock_milli' => 900, 'stock_value_cents' => 450]);
        $this->assertDatabaseHas('inventory_items', ['id' => $rice, 'stock_milli' => 0, 'stock_value_cents' => 0]);
        $this->assertDatabaseHas('inventory_movements', ['purchase_id' => $id, 'item_id' => $culantro,
            'type' => 'anulacion_compra', 'quantity_milli' => 0, 'cost_cents' => -200]);
    }

    public function test_services_can_execute_without_an_http_request_and_keep_costs_and_idempotency(): void
    {
        $this->actingAs($actor = $this->staff());
        $item = $this->item();
        $data = ['request_id' => (string) Str::uuid(), 'supplier_id' => $this->supplier(),
            'lines' => [['item_id' => $item, 'quantity_milli' => 10000, 'cost_cents' => 5000]]];
        $purchases = app(InventoryPurchases::class);
        $first = $purchases->store($data, $actor->id);
        $this->assertSame($first, $purchases->store($data, $actor->id));
        $this->assertDatabaseCount('inventory_purchases', 1);
        app(InventoryMovements::class)->record(['request_id' => (string) Str::uuid(), 'type' => 'salida',
            'reason' => 'Uso de prueba', 'item_id' => $item, 'quantity_milli' => 2000], $actor->id);
        $this->assertDatabaseHas('inventory_items', ['id' => $item, 'stock_milli' => 8000, 'stock_value_cents' => 4000]);
        $this->assertDatabaseHas('inventory_movements', ['item_id' => $item, 'type' => 'salida', 'quantity_milli' => -2000, 'cost_cents' => -1000]);
    }

    public function test_failed_production_rolls_back_all_component_consumption_and_the_batch(): void
    {
        config(['restaurant.daily_availability' => false]);
        $this->actingAs($this->staff());
        $first = $this->item('Insumo con stock');
        $second = $this->item('Insumo sin stock');
        $this->postJson('/local-api/inventory/purchases', ['request_id' => (string) Str::uuid(), 'supplier_id' => $this->supplier(),
            'lines' => [['item_id' => $first, 'quantity_milli' => 1000, 'cost_cents' => 500]]])->assertOk();
        DB::table('menu_products')->insert(['item_key' => 'carta:prueba', 'source_id' => 'prueba', 'kind' => 'carta',
            'category_id' => 'pruebas', 'name' => 'Plato de prueba', 'price_cents' => 1000]);
        $this->postJson('/local-api/inventory/recipes', ['product_key' => 'carta:prueba', 'mode' => 'batch', 'batch_yield' => 2,
            'components' => [['item_id' => $first, 'quantity_milli' => 500], ['item_id' => $second, 'quantity_milli' => 1]]])->assertOk();
        $recipe = DB::table('inventory_recipes')->where('product_key', 'carta:prueba')->value('id');
        $this->postJson('/local-api/inventory/batches', ['request_id' => (string) Str::uuid(), 'recipe_id' => $recipe,
            'batch_count' => 1, 'portions' => 2])->assertUnprocessable();
        $this->assertDatabaseHas('inventory_items', ['id' => $first, 'stock_milli' => 1000, 'stock_value_cents' => 500]);
        $this->assertDatabaseCount('inventory_batches', 0);
        $this->assertDatabaseCount('inventory_movements', 1);
        $this->assertDatabaseMissing('operations_audit', ['action' => 'inventario.lote']);
    }

    public function test_trimmed_category_names_still_share_the_same_duplicate_check(): void
    {
        $this->actingAs($this->staff());
        $id = $this->postJson('/local-api/inventory/categories', ['name' => '  Verduras  '])->assertOk()->json('id');
        $this->assertDatabaseHas('inventory_categories', ['id' => $id, 'name' => 'Verduras']);
        $this->postJson('/local-api/inventory/categories', ['name' => ' verduras '])->assertUnprocessable();
        $this->postJson('/local-api/inventory/categories', ['name' => '   '])->assertUnprocessable()->assertJsonValidationErrors('name');
        $this->assertDatabaseCount('inventory_categories', 1);
    }

    public function test_query_validation_and_disabled_daily_availability_keep_their_status_codes(): void
    {
        $this->actingAs($this->staff());
        $this->getJson('/local-api/inventory?page=0&batchPage=0&purchasePage=0&orderPage=0&day=invalid')
            ->assertUnprocessable()->assertJsonValidationErrors(['page', 'batchPage', 'purchasePage', 'orderPage', 'day']);
        config(['restaurant.daily_availability' => false]);
        $this->postJson('/local-api/inventory/plans', [])->assertNotFound();
        $this->getJson('/local-api/inventory/availability')->assertNotFound();
        $this->getJson('/local-api/inventory')->assertOk()->assertJsonPath('dailyPlans', []);
        config(['restaurant.daily_availability' => true]);
        $this->getJson('/local-api/inventory/availability')->assertUnprocessable()->assertJsonValidationErrors('day');
        $this->postJson('/local-api/inventory/plans', [])->assertUnprocessable()->assertJsonValidationErrors('recipe_id');
    }

    public function test_movement_filters_apply_before_pagination_and_respect_lima_day_boundaries(): void
    {
        $this->actingAs($actor = $this->staff());
        $entry = ['user_id' => $actor->id, 'item_id' => $this->item(), 'quantity_milli' => 1000, 'cost_cents' => 500];
        $make = fn (string $date, string $type, string $reason) => DB::table('inventory_movements')->insert([
            ...$entry, 'type' => $type, 'created_at' => $date, 'reason' => $reason,
        ]);
        $make('2026-12-10 04:59:59', 'compra', 'Día anterior');
        $make('2026-12-10 05:00:00', 'compra', 'Inicio del día');
        for ($i = 0; $i < 9; $i++) {
            $make('2026-12-10 15:00:00', 'compra', 'Compra de prueba');
        }
        $make('2026-12-11 04:59:59', 'compra', 'Último minuto');
        $make('2026-12-11 05:00:00', 'compra', 'Día siguiente');
        $make('2026-12-10 17:00:00', 'consumo', 'Otro tipo');

        $url = '/local-api/inventory';
        $filter = '?movementFrom=2026-12-10&movementTo=2026-12-10&movementType=compra';
        $this->getJson($url.$filter)->assertOk()->assertJsonPath('movements.total', 11)
            ->assertJsonCount(10, 'movements.data')->assertJsonPath('movements.data.0.reason', 'Último minuto');
        $this->getJson($url.$filter.'&page=2')->assertOk()->assertJsonCount(1, 'movements.data')
            ->assertJsonPath('movements.data.0.reason', 'Inicio del día');
        $this->getJson($url.'?movementTo=2026-12-10')->assertOk()->assertJsonPath('movements.total', 13);
        $this->getJson($url.'?movementType=consumo')->assertOk()->assertJsonPath('movements.total', 1);
        $this->getJson($url.'?movementFrom=2026-12-11&movementTo=2026-12-10')
            ->assertUnprocessable()->assertJsonValidationErrors('movementTo');
    }
}
