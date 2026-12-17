<?php

namespace App\Http\Requests\Inventory;

class SaveCategoryRequest extends InventoryRequest
{
    public function rules(): array
    {
        return ['id' => 'nullable|integer|exists:inventory_categories,id', 'name' => 'required|string|max:80'];
    }

    protected function prepareForValidation(): void
    {
        $this->merge(['name' => is_string($this->input('name')) ? trim($this->input('name')) : $this->input('name')]);
    }
}
