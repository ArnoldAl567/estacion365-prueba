<?php

namespace App\Services\Inventory;

use App\Services\InventoryLedger;
use App\Services\OperationsAudit;
use Illuminate\Support\Facades\DB;

class InventorySuppliers
{
    public function __construct(private readonly InventoryLedger $ledger) {}

    public function save(array $data, ?int $id, int $actor): array
    {
        return DB::transaction(function () use ($data, $id, $actor) {
            $this->ledger->lock();
            if ($id) {
                abort_unless(DB::table('inventory_suppliers')->where('id', $id)->exists(), 404, 'El registro ya no existe.');
            }

            if ($id) {
                DB::table('inventory_suppliers')->where('id', $id)->update($data);
            } else {
                $id = DB::table('inventory_suppliers')->insertGetId($data);
            }
            OperationsAudit::record($actor, 'inventario.suppliers.guardado', 'suppliers', $id);

            return ['id' => $id];
        });
    }
}
