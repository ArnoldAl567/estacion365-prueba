<?php

namespace App\Http\Requests\Inventory;

class CancelPurchaseRequest extends InventoryRequest
{
    public function rules(): array
    {
        return ['reason' => 'required|string|min:3|max:180'];
    }

    protected function prepareForValidation(): void
    {
        $this->merge(['reason' => is_string($this->input('reason')) ? trim($this->input('reason')) : $this->input('reason')]);
    }
}
