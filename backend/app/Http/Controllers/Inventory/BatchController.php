<?php

namespace App\Http\Controllers\Inventory;

use App\Http\Controllers\Controller;
use App\Http\Requests\Inventory\ProduceBatchRequest;
use App\Services\Inventory\InventoryBatches;

class BatchController extends Controller
{
    public function __construct(private readonly InventoryBatches $batches) {}

    public function store(ProduceBatchRequest $request): array
    {
        return $this->batches->produce($request->validated(), $request->user()->id);
    }

    public function show(int $id): array
    {
        return $this->batches->detail($id);
    }
}
