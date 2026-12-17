<?php

namespace App\Services\Inventory;

use App\Services\InventoryLedger;
use App\Services\OperationsAudit;
use Illuminate\Support\Facades\DB;

class InventoryUnits
{
    public function __construct(private readonly InventoryLedger $ledger) {}

    public function save(array $data, ?int $id, int $actor): array
    {
        return DB::transaction(function () use ($data, $id, $actor) {
            $this->ledger->lock();
            if ($id) {
                abort_unless(DB::table('inventory_units')->where('id', $id)->exists(), 404, 'El registro ya no existe.');
            }

            if ($id) {
                DB::table('inventory_units')->where('id', $id)->update($data);
            } else {
                $id = DB::table('inventory_units')->insertGetId($data);
            }
            OperationsAudit::record($actor, 'inventario.units.guardado', 'units', $id);

            return ['id' => $id];
        });
    }

    public function delete(int $id, int $actor): array
    {
        return DB::transaction(function () use ($actor, $id) {
            $this->ledger->lock();
            $unit = DB::table('inventory_units')->where('id', $id)->lockForUpdate()->first();
            abort_unless($unit, 404, 'La unidad ya no existe.');
            abort_if(DB::table('inventory_items')->where('unit_id', $id)->exists(), 422,
                'No puedes eliminar esta unidad porque está asignada a un insumo.');
            DB::table('inventory_units')->where('id', $id)->delete();
            OperationsAudit::record($actor, 'inventario.unidad.eliminada', 'unidad', $id,
                ['nombre' => $unit->name, 'simbolo' => $unit->symbol]);

            return ['deleted' => true];
        });
    }
}
