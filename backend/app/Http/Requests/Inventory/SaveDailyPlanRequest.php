<?php

namespace App\Http\Requests\Inventory;

class SaveDailyPlanRequest extends DailyAvailabilityRequest
{
    public function rules(): array
    {
        return ['recipe_id' => 'required|integer|exists:inventory_recipes,id',
            'day' => 'required|date_format:Y-m-d|after_or_equal:'.now('America/Lima')->toDateString(),
            'direct_portions' => 'required|integer|between:0,10000', 'batch_count' => 'required|integer|between:0,10000',
            'expected_revision' => 'nullable|integer|min:0'];
    }
}
