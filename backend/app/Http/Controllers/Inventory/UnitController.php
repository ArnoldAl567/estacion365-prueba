<?php

namespace App\Http\Controllers\Inventory;

use App\Http\Controllers\Controller;
use App\Http\Requests\Inventory\SaveUnitRequest;
use App\Services\Inventory\InventoryUnits;
use Illuminate\Http\Request;

class UnitController extends Controller
{
    public function __construct(private readonly InventoryUnits $records) {}

    public function store(SaveUnitRequest $request): array
    {
        return $this->records->save($request->safe()->except(['id']), $request->recordId(), $request->user()->id);
    }

    public function destroy(Request $request, int $id): array
    {
        return $this->records->delete($id, $request->user()->id);
    }
}
