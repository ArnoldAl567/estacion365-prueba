<?php

namespace App\Http\Requests\Inventory;

class ListDailyAvailabilityRequest extends DailyAvailabilityRequest
{
    public function rules(): array
    {
        return ['day' => 'required|date_format:Y-m-d'];
    }
}
