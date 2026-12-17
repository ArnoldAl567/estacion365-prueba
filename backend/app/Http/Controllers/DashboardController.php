<?php

namespace App\Http\Controllers;

use App\Models\Order;
use App\Services\KitchenTimings;
use App\Services\SalonLayout;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DashboardController extends Controller
{
    public function __invoke(Request $request, SalonLayout $layout, KitchenTimings $timings): array
    {
        $range = $request->validate(['range' => 'nullable|in:today,week'])['range'] ?? 'today';
        $role = $request->user()->role;
        $today = CarbonImmutable::today('America/Lima');
        $start = $today->utc();
        $end = $today->addDay()->utc();
        $result = ['day' => $today->toDateString(), 'generatedAt' => now()->toIso8601String()];

        if (in_array($role, ['admin', 'waiter', 'kitchen'], true)) {
            $active = Order::whereIn('status', ['pending', 'preparing', 'ready']);
            $counts = (clone $active)->selectRaw('status, count(*) as count')->groupBy('status')->pluck('count', 'status');
            $result['attention'] = [
                'todayOrders' => Order::where('created_at', '>=', $start)->where('created_at', '<', $end)->where('status', '!=', 'cancelled')->count(),
                'pending' => (int) ($counts['pending'] ?? 0), 'preparing' => (int) ($counts['preparing'] ?? 0), 'ready' => (int) ($counts['ready'] ?? 0),
                'delayed' => $timings->countDelayedOrders(),
            ];
            if ($role !== 'kitchen') {
                $configured = collect($layout->read()['zones'])->flatMap(fn ($zone) => $zone['tables'])->map(fn ($table) => $layout->tableKey($table['label']))->unique();
                $occupied = Order::where('delivery_method', 'table')->whereNull('table_closed_at')->whereIn('status', ['pending', 'preparing', 'ready', 'delivered'])
                    ->whereNotNull('table_label')->distinct()->pluck('table_label')->map(fn ($label) => $layout->tableKey($label))->unique();
                $used = $configured->intersect($occupied)->count();
                $result['tables'] = ['available' => $configured->count() - $used, 'occupied' => $used, 'unassigned' => $occupied->diff($configured)->count()];
            }
        }
        if (in_array($role, ['admin', 'cashier'], true)) {
            $paidToday = DB::table('order_payments')->where('paid_at', '>=', $start)->where('paid_at', '<', $end);
            $unpaid = Order::where('cash_eligible', true)->where('status', '!=', 'cancelled')
                ->whereNotExists(fn ($q) => $q->selectRaw('1')->from('order_payments')->whereColumn('order_id', 'orders.id'));
            $result['money'] = ['collectedCents' => (int) $paidToday->sum('amount_cents'), 'unpaidCents' => (int) (clone $unpaid)->sum('total_cents'), 'unpaidOrders' => $unpaid->count()];
            $localDay = "date((paid_at AT TIME ZONE 'UTC') AT TIME ZONE 'America/Lima')";
            $daily = DB::table('order_payments')->where('paid_at', '>=', $today->subDays(6)->utc())->where('paid_at', '<', $end)
                ->selectRaw($localDay.' as day, sum(amount_cents) as amount_cents')->groupByRaw($localDay)->pluck('amount_cents', 'day');
            $result['dailyCollections'] = collect(range(6, 0))->map(fn ($offset) => [
                'day' => $today->subDays($offset)->toDateString(), 'amountCents' => (int) ($daily[$today->subDays($offset)->toDateString()] ?? 0),
            ])->values();
            $shift = DB::table('cash_shifts')->whereNull('closed_at')->first();
            $payments = $shift ? DB::table('order_payments')->where('shift_id', $shift->id)
                ->selectRaw('method, method_name, sum(amount_cents) as amount_cents')->groupBy('method', 'method_name')->orderBy('method_name')->get() : collect();
            $result['cash'] = $shift ? ['name' => $shift->name, 'openedAt' => $shift->opened_at, 'openingCents' => (int) $shift->opening_cents, 'payments' => $payments,
                'collectedCents' => (int) $payments->sum('amount_cents')] : null;
        }
        if (in_array($role, ['admin', 'stock'], true)) {
            $low = DB::table('inventory_items as i')->join('inventory_units as u', 'u.id', '=', 'i.unit_id')->whereColumn('i.stock_milli', '<=', 'i.minimum_milli');
            $result['inventory'] = ['lowCount' => (clone $low)->count(), 'pendingIncidents' => DB::table('inventory_incidents')->where('state', 'pending')->count(),
                'lowItems' => $low->orderBy('i.stock_milli')->orderBy('i.name')->limit(5)->get(['i.name', 'i.stock_milli', 'i.minimum_milli', 'u.symbol'])];
        }
        if ($role === 'admin') {
            $from = ($range === 'week' ? $today->subDays(6) : $today)->utc();
            $ranking = [];
            Order::where('status', '!=', 'cancelled')->whereExists(fn ($q) => $q->selectRaw('1')->from('order_payments')->whereColumn('order_id', 'orders.id')->where('paid_at', '>=', $from)->where('paid_at', '<', $end))
                ->select(['id', 'items'])->chunkById(200, function ($orders) use (&$ranking) {
                    foreach ($orders as $order) {
                        foreach ($order->items as $item) {
                            if (($item['categoryId'] ?? '') === 'bebidas') {
                                continue;
                            }
                            $parts = explode('__', $item['productId']);
                            $key = $parts[0] === 'menu-dia' ? 'menu:'.($parts[1] ?? '') : $item['productId'];
                            $ranking[$key] = ['name' => $item['main'] ?? $item['name'], 'quantity' => ($ranking[$key]['quantity'] ?? 0) + (int) $item['quantity']];
                        }
                    }
                });
            $result['topDishes'] = ['range' => $range, 'items' => collect($ranking)->sort(fn ($a, $b) => ($b['quantity'] <=> $a['quantity']) ?: strcmp($a['name'], $b['name']))->take(5)->values()];
        }

        return $result;
    }
}
