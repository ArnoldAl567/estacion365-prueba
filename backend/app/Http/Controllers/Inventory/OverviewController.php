<?php

namespace App\Http\Controllers\Inventory;

use App\Http\Controllers\Controller;
use App\Http\Requests\Inventory\InventoryOverviewRequest;
use App\Services\Inventory\InventoryOverview;

class OverviewController extends Controller
{
    public function __construct(private readonly InventoryOverview $overview) {}

    public function index(InventoryOverviewRequest $request): array
    {
        return $this->overview->get(
            $request->validated('day') ?? now('America/Lima')->toDateString(),
            $request->safe()->only(['movementFrom', 'movementTo', 'movementType']),
        );
    }
}
