<?php

namespace App\Http\Requests\Inventory;

class SaveRecipeRequest extends InventoryRequest
{
    public function rules(): array
    {
        return [
            'product_key' => 'required|string|exists:menu_products,item_key', 'mode' => 'required|in:direct,batch',
            'batch_yield' => 'sometimes|integer|between:1,10000', 'components' => 'required|array|list|max:60',
            'components.*' => 'required|array:item_id,quantity_milli', 'components.*.item_id' => 'required|integer|distinct|exists:inventory_items,id',
            'components.*.quantity_milli' => 'required|integer|between:1,100000000',
        ];
    }
}
