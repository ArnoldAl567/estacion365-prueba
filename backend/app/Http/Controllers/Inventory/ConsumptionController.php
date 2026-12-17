<?php

namespace App\Http\Controllers\Inventory;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Services\InventoryLedger;
use Illuminate\Http\Request;

class ConsumptionController extends Controller
{
    public function __construct(private readonly InventoryLedger $ledger) {}

    public function store(Request $request, Order $order): array
    {
        return ['consumption' => $this->ledger->consumeOrder($order, $request->user()->id)];
    }
}
