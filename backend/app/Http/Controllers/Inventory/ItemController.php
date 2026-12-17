<?php

namespace App\Http\Controllers\Inventory;

use App\Http\Controllers\Controller;
use App\Http\Requests\Inventory\SaveItemRequest;
use App\Services\Inventory\InventoryItems;

class ItemController extends Controller
{
    public function __construct(private readonly InventoryItems $records) {}

    public function store(SaveItemRequest $request): array
    {
        return $this->records->save($request->safe()->except(['id']), $request->recordId(), $request->user()->id);
    }
}
