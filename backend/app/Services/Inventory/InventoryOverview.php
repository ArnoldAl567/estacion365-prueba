<?php

namespace App\Services\Inventory;

use App\Models\Order;
use App\Services\DailyProduction;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

class InventoryOverview
{
    public function __construct(private readonly DailyProduction $production) {}

    public function get(string $day, array $movementFilters = []): array
    {
        $purchases = DB::table('inventory_purchases')->join('inventory_suppliers', 'inventory_suppliers.id', '=', 'inventory_purchases.supplier_id')
            ->latest('inventory_purchases.id')->paginate(10, ['inventory_purchases.*', 'inventory_suppliers.name as supplier'], 'purchasePage');
        $movements = DB::table('inventory_movements as m')->leftJoin('inventory_items as i', 'i.id', '=', 'm.item_id');
        if (isset($movementFilters['movementFrom'])) {
            $movements->where('m.created_at', '>=', CarbonImmutable::parse($movementFilters['movementFrom'], 'America/Lima')->startOfDay()->utc());
        }
        if (isset($movementFilters['movementTo'])) {
            $movements->where('m.created_at', '<', CarbonImmutable::parse($movementFilters['movementTo'], 'America/Lima')->addDay()->startOfDay()->utc());
        }
        if (isset($movementFilters['movementType'])) {
            $movements->where('m.type', $movementFilters['movementType']);
        }

        return [
            'categories' => DB::table('inventory_categories as c')->leftJoin('inventory_items as i', 'i.category_id', '=', 'c.id')
                ->groupBy('c.id', 'c.name')->orderBy('c.name')->selectRaw('c.id, c.name, count(i.id)::integer as item_count')->get(),
            'productionDay' => $day,
            'dailyPlans' => config('restaurant.daily_availability') ? $this->production->overview($day) : [],
            'units' => DB::table('inventory_units')->orderBy('name')->get(),
            'items' => DB::table('inventory_items')->join('inventory_units', 'inventory_units.id', '=', 'inventory_items.unit_id')
                ->orderBy('inventory_items.name')->get(['inventory_items.*', 'inventory_units.symbol']),
            'suppliers' => DB::table('inventory_suppliers')->orderBy('name')->get(),
            'purchases' => $purchases->getCollection(),
            'purchasePagination' => ['page' => $purchases->currentPage(), 'total' => $purchases->total()],
            'movements' => $movements->latest('m.id')->paginate(10, ['m.*', 'i.name'])->appends($movementFilters),
            'products' => DB::table('menu_products')->orderBy('name')->get(['item_key', 'name', 'kind', 'category_id', 'active']),
            'recipes' => DB::table('inventory_recipes')->join('menu_products', 'menu_products.item_key', '=', 'inventory_recipes.product_key')
                ->orderBy('menu_products.name')->get(['inventory_recipes.*', 'menu_products.name'])
                ->map(fn ($r) => [...(array) $r, 'components' => json_decode($r->components, true, flags: JSON_THROW_ON_ERROR)]),
            'batches' => DB::table('inventory_batches')->join('inventory_recipes', 'inventory_recipes.id', '=', 'inventory_batches.recipe_id')
                ->join('menu_products', 'menu_products.item_key', '=', 'inventory_recipes.product_key')
                ->latest('inventory_batches.id')->paginate(10, ['inventory_batches.*', 'menu_products.name'], 'batchPage'),
            'orders' => Order::where('cash_eligible', true)->whereIn('status', ['ready', 'delivered'])
                ->whereNotExists(fn ($query) => $query->selectRaw('1')->from('inventory_consumptions')->whereColumn('order_id', 'orders.id'))
                ->latest('id')->simplePaginate(10, ['id', 'status', 'table_label', 'created_at'], 'orderPage'),
        ];
    }
}
