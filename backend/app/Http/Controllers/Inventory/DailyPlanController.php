<?php

namespace App\Http\Controllers\Inventory;

use App\Http\Controllers\Controller;
use App\Http\Requests\Inventory\ListDailyAvailabilityRequest;
use App\Http\Requests\Inventory\SaveDailyPlanRequest;
use App\Services\DailyProduction;
use App\Services\Inventory\InventoryDailyPlans;

class DailyPlanController extends Controller
{
    public function __construct(private readonly InventoryDailyPlans $plans, private readonly DailyProduction $production) {}

    public function store(SaveDailyPlanRequest $request): array
    {
        return $this->plans->save($request->validated(), $request->user()->id);
    }

    public function index(ListDailyAvailabilityRequest $request): array
    {
        return ['dailyPlans' => $this->production->overview($request->validated('day'))];
    }
}
