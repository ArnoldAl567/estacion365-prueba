<?php

namespace App\Http\Controllers\Inventory;

use App\Http\Controllers\Controller;
use App\Http\Requests\Inventory\CancelPurchaseRequest;
use App\Http\Requests\Inventory\StorePurchaseRequest;
use App\Services\Inventory\InventoryPurchases;

class PurchaseController extends Controller
{
    public function __construct(private readonly InventoryPurchases $purchases) {}

    public function store(StorePurchaseRequest $request): array
    {
        return $this->purchases->store($request->validated(), $request->user()->id);
    }

    public function show(int $id): array
    {
        return $this->purchases->detail($id);
    }

    public function cancel(CancelPurchaseRequest $request, int $id): array
    {
        return $this->purchases->cancel($id, $request->validated('reason'), $request->user()->id);
    }
}
