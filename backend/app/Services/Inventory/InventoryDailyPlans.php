<?php

namespace App\Services\Inventory;

use App\Services\InventoryLedger;
use App\Services\OperationsAudit;
use Illuminate\Support\Facades\DB;

class InventoryDailyPlans
{
    public function __construct(private readonly InventoryLedger $ledger) {}

    public function save(array $data, int $actor): array
    {
        abort_unless(config('restaurant.daily_availability'), 404);

        return DB::transaction(function () use ($data, $actor) {
            $this->ledger->lock();
            $recipe = DB::table('inventory_recipes')->where('id', $data['recipe_id'])->first();
            $query = DB::table('inventory_daily_plans')->where('recipe_id', $recipe->id)->where('day', $data['day']);
            $old = $query->first();
            abort_if($old && (! isset($data['expected_revision']) || $data['expected_revision'] !== $old->revision), 409,
                'Otra persona modificó el plan. Cierra el formulario y revisa la versión actual.');
            $used = $old ? DB::table('inventory_portion_reservations')->where('plan_id', $old->id)
                ->whereNull('batch_id')->where('state', '!=', 'released')->sum('portions') : 0;
            abort_if($data['direct_portions'] < $used, 422, 'No puedes reducir el plan por debajo de las porciones ya comprometidas.');
            $values = ['direct_portions' => $data['direct_portions'], 'batch_count' => $data['batch_count'],
                'batch_yield' => $recipe->batch_yield, 'user_id' => $actor, 'updated_at' => now()];
            if ($old) {
                $query->update([...$values, 'revision' => $old->revision + 1]);
                $id = $old->id;
            } else {
                $id = DB::table('inventory_daily_plans')->insertGetId([...$values, 'recipe_id' => $recipe->id,
                    'day' => $data['day'], 'revision' => 0, 'created_at' => now()]);
            }
            OperationsAudit::record($actor, 'inventario.plan', 'plan', $id, $values);

            return ['id' => $id];
        });
    }
}
