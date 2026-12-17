<?php

namespace App\Services\Inventory;

use App\Services\InventoryLedger;
use App\Services\OperationsAudit;
use Illuminate\Support\Facades\DB;

class InventoryBatches
{
    public function __construct(private readonly InventoryLedger $ledger) {}

    public function produce(array $data, int $actor): array
    {
        return DB::transaction(function () use ($data, $actor) {
            $this->ledger->lock();
            if ($old = DB::table('inventory_batches')->where('request_id', $data['request_id'])->first()) {
                return ['id' => $old->id];
            }
            $recipe = DB::table('inventory_recipes')->where('id', $data['recipe_id'])->first();
            abort_unless($recipe, 422, 'Selecciona una receta.');
            abort_if(isset($data['batch_count']) && $data['portions'] !== $data['batch_count'] * $recipe->batch_yield,
                409, 'El rendimiento del lote cambió. Revisa las porciones antes de registrar la producción.');
            $data['batch_count'] ??= 1;
            $producedAt = now();
            if (config('restaurant.daily_availability')) {
                DB::table('inventory_daily_plans')->insertOrIgnore(['recipe_id' => $recipe->id,
                    'day' => $producedAt->copy()->timezone('America/Lima')->toDateString(), 'direct_portions' => 0, 'batch_count' => 0,
                    'batch_yield' => $recipe->batch_yield, 'revision' => 0, 'user_id' => $actor, 'created_at' => $producedAt, 'updated_at' => $producedAt]);
            }
            $id = DB::table('inventory_batches')->insertGetId([
                ...$data, 'user_id' => $actor, 'remaining' => $data['portions'], 'cost_cents' => 0,
                'remaining_cost_cents' => 0, 'created_at' => $producedAt,
            ]);
            $cost = $this->ledger->useComponents($recipe, $data['portions'], ['user_id' => $actor, 'batch_id' => $id, 'type' => 'produccion']);
            DB::table('inventory_batches')->where('id', $id)->update(['cost_cents' => $cost, 'remaining_cost_cents' => $cost]);
            OperationsAudit::record($actor, 'inventario.lote', 'lote', $id, ['costo' => $cost, 'lotes' => $data['batch_count']]);

            return ['id' => $id];
        });
    }

    public function detail(int $id): array
    {
        $batch = DB::table('inventory_batches as b')->join('inventory_recipes as r', 'r.id', '=', 'b.recipe_id')
            ->join('menu_products as p', 'p.item_key', '=', 'r.product_key')->where('b.id', $id)
            ->first(['b.id', 'b.portions', 'b.remaining', 'b.cost_cents', 'b.created_at', 'p.name']);
        abort_unless($batch, 404, 'El lote no existe.');
        // Read the original ledger, not the recipe that may have changed after production.
        $lines = DB::table('inventory_movements as m')->join('inventory_items as i', 'i.id', '=', 'm.item_id')
            ->join('inventory_units as u', 'u.id', '=', 'i.unit_id')->where('m.batch_id', $id)->where('m.type', 'produccion')
            ->groupBy('i.id', 'i.name', 'u.symbol')->orderBy('i.name')
            ->selectRaw('i.id as item_id, i.name, u.symbol, -sum(m.quantity_milli) as quantity_milli, -sum(m.cost_cents) as cost_cents')
            ->get()->map(fn ($line) => [...(array) $line, 'quantity_milli' => (int) $line->quantity_milli, 'cost_cents' => (int) $line->cost_cents]);

        return [...(array) $batch, 'lines' => $lines];
    }
}
