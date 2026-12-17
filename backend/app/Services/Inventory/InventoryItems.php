<?php

namespace App\Services\Inventory;

use App\Services\InventoryLedger;
use App\Services\OperationsAudit;
use Illuminate\Support\Facades\DB;

class InventoryItems
{
    public function __construct(private readonly InventoryLedger $ledger) {}

    public function save(array $data, ?int $id, int $actor): array
    {
        return DB::transaction(function () use ($data, $id, $actor) {
            $this->ledger->lock();
            $current = $id ? DB::table('inventory_items')->where('id', $id)->first() : null;
            abort_if($id && ! $current, 404, 'El registro ya no existe.');

            if (array_key_exists('category_id', $data)) {
                $category = $data['category_id'] ? DB::table('inventory_categories')->where('id', $data['category_id'])->first() : null;
                abort_if($data['category_id'] && ! $category, 422, 'La categoría ya no existe. Selecciona otra categoría.');
                $data['category'] = $category?->name;
            }
            if ($id) {
                abort_if((int) $data['unit_id'] !== $current->unit_id && (
                    DB::table('inventory_movements')->where('item_id', $id)->exists()
                    || DB::table('inventory_incidents')->where('item_id', $id)->exists()
                    || DB::table('inventory_recipes')->whereJsonContains('components', [['item_id' => (int) $id]])->exists()
                ), 422, 'La unidad de un insumo referenciado no puede cambiar. Crea otro insumo para la nueva unidad.');
            }
            if ($id) {
                DB::table('inventory_items')->where('id', $id)->update($data);
            } else {
                $id = DB::table('inventory_items')->insertGetId($data);
            }
            OperationsAudit::record($actor, 'inventario.items.guardado', 'items', $id);

            return ['id' => $id];
        });
    }
}
