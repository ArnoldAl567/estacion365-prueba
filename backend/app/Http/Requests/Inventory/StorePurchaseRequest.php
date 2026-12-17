<?php

namespace App\Http\Requests\Inventory;

class StorePurchaseRequest extends InventoryRequest
{
    public function rules(): array
    {
        return [
            'request_id' => 'required|uuid', 'supplier_id' => 'required|integer|exists:inventory_suppliers,id', 'reference' => 'nullable|string|max:100',
            'lines' => 'required|array|list|max:100',
            'lines.*.item_id' => 'required|integer|distinct|exists:inventory_items,id',
            'lines.*.quantity_milli' => 'present|nullable|integer|between:1,1000000000', 'lines.*.cost_cents' => 'required|integer|between:1,100000000',
        ];
    }
}
