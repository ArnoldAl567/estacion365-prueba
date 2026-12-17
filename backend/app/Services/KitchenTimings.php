<?php

namespace App\Services;

use App\Models\Order;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class KitchenTimings
{
    private const STATE_CLOCKS = [
        'pending' => 'orders.created_at',
        'preparing' => 'production_tickets.started_at',
        'ready' => 'production_tickets.ready_at',
    ];

    public static function defaults(): array
    {
        return ['pending' => ['minutes' => 5, 'enabled' => true, 'sound' => true],
            'preparing' => ['minutes' => 20, 'enabled' => true, 'sound' => true],
            'ready' => ['minutes' => 5, 'enabled' => true, 'sound' => true]];
    }

    public function read(): array
    {
        if (! Schema::hasTable('kitchen_time_settings')) {
            return ['revision' => 0, 'available' => false, 'limits' => self::defaults()];
        }
        $row = DB::table('kitchen_time_settings')->where('id', 1)->first();
        $limits = json_decode($row->limits, true, flags: JSON_THROW_ON_ERROR);
        foreach ($limits as $state => $limit) {
            $limits[$state] = ['minutes' => (int) $limit['minutes'], 'enabled' => (bool) $limit['enabled'], 'sound' => (bool) $limit['sound']];
        }

        return ['revision' => (int) $row->revision, 'available' => true, 'limits' => $limits];
    }

    public function countDelayedOrders(): int
    {
        $limits = $this->read()['limits'];
        $now = CarbonImmutable::now('UTC');
        $deadlines = [];
        foreach (self::STATE_CLOCKS as $state => $column) {
            if ($limits[$state]['enabled']) {
                $deadlines[$state] = ['column' => $column, 'at' => $now->subMinutes($limits[$state]['minutes'])];
            }
        }
        if ($deadlines === []) {
            return 0;
        }

        // Cocina uses the kitchen ticket's state and its actual start timestamp.
        // Missing timestamps stay unknown, rather than falling back to order age.
        return Order::whereIn('status', array_keys(self::STATE_CLOCKS))
            ->whereExists(function (Builder $tickets) use ($deadlines, $limits, $now) {
                $tickets->selectRaw('1')->from('production_tickets')
                    ->whereColumn('production_tickets.order_id', 'orders.id')
                    ->where('production_tickets.center', 'kitchen')
                    ->where(function (Builder $late) use ($deadlines, $limits, $now) {
                        foreach ($deadlines as $state => $deadline) {
                            $late->orWhere(function (Builder $ticket) use ($state, $deadline, $limits, $now) {
                                $ticket->where('production_tickets.status', $state);
                                if ($state === 'preparing') {
                                    $ticket->whereRaw("production_tickets.started_at + COALESCE(production_tickets.preparation_minutes, ?) * interval '1 minute' <= ?::timestamp", [$limits['preparing']['minutes'], $now]);
                                } else {
                                    $ticket->where($deadline['column'], '<=', $deadline['at']);
                                }
                            });
                        }
                    });
            })->count();
    }
}
