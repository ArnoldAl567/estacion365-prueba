<?php

namespace App\Services\Inventory;

use App\Services\InventoryLedger;
use App\Services\OperationsAudit;
use Illuminate\Support\Facades\DB;

class InventoryRecipes
{
    public function __construct(private readonly InventoryLedger $ledger) {}

    public function save(array $data, int $actor): array
    {
        return DB::transaction(function () use ($data, $actor) {
            $this->ledger->lock();
            $recipe = DB::table('inventory_recipes')->where('product_key', $data['product_key'])->first();
            $data['batch_yield'] ??= $recipe->batch_yield ?? 1;
            abort_if($recipe && $recipe->mode !== $data['mode'] &&
                DB::table('inventory_batches')->where('recipe_id', $recipe->id)->where('remaining', '>', 0)->exists(),
                422, 'Usa o registra la merma de las porciones existentes antes de cambiar el tipo de receta.');
            $components = collect($data['components'])->map(fn ($line) => [
                'item_id' => (int) $line['item_id'], 'quantity_milli' => (int) $line['quantity_milli'],
            ])->all();
            DB::table('inventory_recipes')->upsert([
                [...$data, 'components' => json_encode($components, JSON_THROW_ON_ERROR)],
            ], ['product_key'], ['mode', 'components', 'batch_yield']);
            OperationsAudit::record($actor, 'inventario.receta', 'producto', $data['product_key']);

            return ['product_key' => $data['product_key']];
        });
    }
}
