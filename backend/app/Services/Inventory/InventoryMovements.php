<?php

namespace App\Services\Inventory;

use App\Services\InventoryLedger;
use App\Services\OperationsAudit;
use Illuminate\Support\Facades\DB;

class InventoryMovements
{
    public function __construct(private readonly InventoryLedger $ledger) {}

    public function record(array $data, int $actor): array
    {
        abort_if($data['type'] === 'merma' && empty($data['batch_id']), 422, 'Registra las pérdidas de insumos desde Desvíos y mermas para su revisión y aprobación.');

        return DB::transaction(function () use ($data, $actor) {
            $this->ledger->lock();
            if ($old = DB::table('inventory_movements')->where('request_id', $data['request_id'])->first()) {
                return ['id' => $old->id];
            }
            $context = ['user_id' => $actor, 'type' => $data['type'], 'reason' => $data['reason'], 'request_id' => $data['request_id']];
            if (! empty($data['batch_id'])) {
                abort_unless($data['type'] === 'merma' && $data['quantity_milli'] % 1000 === 0, 422, 'Una merma de lote se registra en porciones enteras.');
                $batch = DB::table('inventory_batches')->where('id', $data['batch_id'])->first();
                $this->ledger->useBatch($batch, intdiv($data['quantity_milli'], 1000), $context);
            } else {
                $this->ledger->itemMovement($data['item_id'], -$data['quantity_milli'], null, $context);
            }
            $id = DB::table('inventory_movements')->where('request_id', $data['request_id'])->value('id');
            OperationsAudit::record($actor, 'inventario.'.$data['type'], 'movimiento', $id);

            return ['id' => $id];
        });
    }
}
