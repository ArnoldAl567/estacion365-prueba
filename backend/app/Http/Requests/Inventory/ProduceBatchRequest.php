<?php

namespace App\Http\Requests\Inventory;

class ProduceBatchRequest extends InventoryRequest
{
    public function rules(): array
    {
        return ['request_id' => 'required|uuid', 'recipe_id' => 'required|integer|exists:inventory_recipes,id',
            'batch_count' => 'nullable|integer|between:1,10000', 'portions' => 'required|integer|between:1,10000'];
    }
}
