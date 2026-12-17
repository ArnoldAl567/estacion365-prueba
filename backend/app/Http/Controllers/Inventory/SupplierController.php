<?php

namespace App\Http\Controllers\Inventory;

use App\Http\Controllers\Controller;
use App\Http\Requests\Inventory\SaveSupplierRequest;
use App\Services\Inventory\InventorySuppliers;

class SupplierController extends Controller
{
    public function __construct(private readonly InventorySuppliers $records) {}

    public function store(SaveSupplierRequest $request): array
    {
        return $this->records->save($request->safe()->except(['id']), $request->recordId(), $request->user()->id);
    }
}
