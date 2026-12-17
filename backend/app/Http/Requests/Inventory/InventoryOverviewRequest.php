<?php

namespace App\Http\Requests\Inventory;

use Illuminate\Validation\Rule;

class InventoryOverviewRequest extends InventoryRequest
{
    public function rules(): array
    {
        return [
            'page' => 'nullable|integer|min:1', 'batchPage' => 'nullable|integer|min:1',
            'orderPage' => 'nullable|integer|min:1', 'purchasePage' => 'nullable|integer|min:1', 'day' => 'nullable|date_format:Y-m-d',
            'movementFrom' => 'nullable|date_format:Y-m-d',
            'movementTo' => ['nullable', 'date_format:Y-m-d', Rule::when($this->filled('movementFrom'), 'after_or_equal:movementFrom')],
            'movementType' => 'nullable|string|max:24|alpha_dash:ascii',
        ];
    }

    public function messages(): array
    {
        return ['movementTo.after_or_equal' => 'La fecha final debe ser igual o posterior a la inicial.'];
    }
}
