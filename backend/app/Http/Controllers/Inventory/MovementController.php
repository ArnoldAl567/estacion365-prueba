<?php

namespace App\Http\Controllers\Inventory;

use App\Http\Controllers\Controller;
use App\Http\Requests\Inventory\RecordMovementRequest;
use App\Services\Inventory\InventoryMovements;

class MovementController extends Controller
{
    public function __construct(private readonly InventoryMovements $movements) {}

    public function store(RecordMovementRequest $request): array
    {
        return $this->movements->record($request->validated(), $request->user()->id);
    }
}
