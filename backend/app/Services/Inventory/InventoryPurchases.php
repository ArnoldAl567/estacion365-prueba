<?php

namespace App\Services\Inventory;

use App\Services\InventoryLedger;
use App\Services\OperationsAudit;
use Illuminate\Support\Facades\DB;

class InventoryPurchases
{
    public function __construct(private readonly InventoryLedger $ledger) {}

    public function store(array $data, int $actor): array
    {
        return DB::transaction(function () use ($data, $actor) {
            $this->ledger->lock();
            $purchases = DB::table('inventory_purchases');
            if ($existing = $purchases->where('request_id', $data['request_id'])->first()) {
                return ['id' => $existing->id];
            }
            $id = DB::table('inventory_purchases')->insertGetId([
                'request_id' => $data['request_id'], 'supplier_id' => $data['supplier_id'], 'reference' => $data['reference'] ?? null,
                'user_id' => $actor, 'total_cents' => array_sum(array_column($data['lines'], 'cost_cents')), 'created_at' => now(),
            ]);
            foreach ($data['lines'] as $line) {
                $context = [
                    'user_id' => $actor, 'purchase_id' => $id, 'type' => 'compra',
                ];
                if ($line['quantity_milli'] === null) {
                    $this->ledger->recordPurchaseAmount($line['item_id'], $line['cost_cents'], $context);
                } else {
                    $this->ledger->itemMovement($line['item_id'], $line['quantity_milli'], $line['cost_cents'], $context);
                }
            }
            OperationsAudit::record($actor, 'inventario.compra', 'compra', $id);

            return ['id' => $id];
        });
    }

    public function detail(int $id): array
    {
        $purchase = DB::table('inventory_purchases')
            ->join('inventory_suppliers', 'inventory_suppliers.id', '=', 'inventory_purchases.supplier_id')
            ->where('inventory_purchases.id', $id)
            ->first(['inventory_purchases.id', 'inventory_purchases.reference', 'inventory_purchases.created_at',
                'inventory_purchases.total_cents', 'inventory_purchases.cancelled_at', 'inventory_purchases.cancellation_reason',
                'inventory_purchases.cancelled_by', 'inventory_suppliers.name as supplier']);
        abort_unless($purchase, 404, 'La compra no existe.');
        $lines = DB::table('inventory_movements')
            ->join('inventory_items', 'inventory_items.id', '=', 'inventory_movements.item_id')
            ->join('inventory_units', 'inventory_units.id', '=', 'inventory_items.unit_id')
            ->where('inventory_movements.purchase_id', $id)->where('inventory_movements.type', 'compra')->orderBy('inventory_movements.id')
            ->get(['inventory_movements.id', 'inventory_items.name', 'inventory_units.symbol',
                'inventory_movements.quantity_milli', 'inventory_movements.cost_cents'])
            ->map(function ($line) {
                $line->quantity_milli = (int) $line->quantity_milli ?: null;

                return $line;
            });

        return [...(array) $purchase, 'cancelled_by_name' => $purchase->cancelled_by ? DB::table('users')->where('id', $purchase->cancelled_by)->value('name') : null, 'lines' => $lines];
    }

    public function cancel(int $id, string $reason, int $actor): array
    {
        return DB::transaction(function () use ($actor, $id, $reason) {
            $this->ledger->lock();
            $purchase = DB::table('inventory_purchases')->where('id', $id)->lockForUpdate()->first();
            abort_unless($purchase, 404, 'La compra no existe.');
            abort_if($purchase->cancelled_at, 409, 'Esta compra ya fue anulada.');
            $lines = DB::table('inventory_movements')->where('purchase_id', $id)->where('type', 'compra')->orderBy('id')->get();
            abort_if($lines->isEmpty() || (int) $lines->sum('cost_cents') !== (int) $purchase->total_cents,
                422, 'La compra no tiene un detalle de movimientos completo para revertirla.');
            foreach ($lines as $line) {
                $this->ledger->reversePurchaseLine($line, $actor, $reason);
            }
            DB::table('inventory_purchases')->where('id', $id)->update(['cancelled_at' => now(),
                'cancelled_by' => $actor, 'cancellation_reason' => $reason]);
            OperationsAudit::record($actor, 'inventario.compra.anulada', 'compra', $id,
                ['motivo' => $reason, 'importe' => $purchase->total_cents]);

            return ['cancelled' => true];
        });
    }
}
