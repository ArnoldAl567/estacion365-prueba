<?php

namespace App\Http\Requests\Inventory;

class SaveItemRequest extends SaveInventoryRecordRequest
{
    public function rules(): array
    {
        return [...$this->recordRules('inventory_items', 120),
            'unit_id' => 'required|integer|exists:inventory_units,id', 'category' => 'nullable|string|max:80',
            'category_id' => 'nullable|integer|exists:inventory_categories,id', 'minimum_milli' => 'required|integer|between:0,1000000000'];
    }
}
