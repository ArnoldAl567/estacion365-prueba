<?php

namespace App\Http\Requests\Inventory;

use Illuminate\Validation\Rule;

class SaveUnitRequest extends SaveInventoryRecordRequest
{
    public function rules(): array
    {
        return [...$this->recordRules('inventory_units', 80),
            'symbol' => ['required', 'string', 'max:16', Rule::unique('inventory_units', 'symbol')->ignore($this->idForUniqueRule())]];
    }
}
