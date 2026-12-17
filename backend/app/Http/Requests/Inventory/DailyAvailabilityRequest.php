<?php

namespace App\Http\Requests\Inventory;

abstract class DailyAvailabilityRequest extends InventoryRequest
{
    public function authorize(): bool
    {
        abort_unless(config('restaurant.daily_availability'), 404);

        return parent::authorize();
    }
}
