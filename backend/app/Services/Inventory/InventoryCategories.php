<?php

namespace App\Services\Inventory;

use App\Services\InventoryLedger;
use App\Services\OperationsAudit;
use Illuminate\Support\Facades\DB;

class InventoryCategories
{
    public function __construct(private readonly InventoryLedger $ledger) {}

    public function save(array $data, int $actor): array
    {
        return DB::transaction(function () use ($actor, $data) {
            $this->ledger->lock();
            $id = $data['id'] ?? null;
            $duplicate = DB::table('inventory_categories')->whereRaw('lower(trim(name)) = lower(?)', [$data['name']]);
            if ($id) {
                $duplicate->where('id', '!=', $id);
            }
            abort_if($duplicate->exists(), 422, 'Ya existe una categoría de insumos con ese nombre.');
            if ($id) {
                DB::table('inventory_categories')->where('id', $id)->update(['name' => $data['name']]);
                DB::table('inventory_items')->where('category_id', $id)->update(['category' => $data['name']]);
            } else {
                $id = DB::table('inventory_categories')->insertGetId(['name' => $data['name']]);
            }
            OperationsAudit::record($actor, 'inventario.categoria.guardada', 'categoria_insumo', $id, ['nombre' => $data['name']]);

            return ['id' => $id];
        });
    }

    public function delete(int $id, int $actor): array
    {
        return DB::transaction(function () use ($actor, $id) {
            $this->ledger->lock();
            $category = DB::table('inventory_categories')->where('id', $id)->lockForUpdate()->first();
            abort_unless($category, 404, 'La categoría ya no existe.');
            abort_if(DB::table('inventory_items')->where('category_id', $id)->exists(), 422, 'La categoría tiene insumos asignados. Reasígnalos antes de eliminarla.');
            DB::table('inventory_categories')->where('id', $id)->delete();
            OperationsAudit::record($actor, 'inventario.categoria.eliminada', 'categoria_insumo', $id, ['nombre' => $category->name]);

            return ['deleted' => true];
        });
    }
}
