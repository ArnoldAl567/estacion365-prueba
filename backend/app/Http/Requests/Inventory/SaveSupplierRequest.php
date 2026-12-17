<?php

namespace App\Http\Requests\Inventory;

class SaveSupplierRequest extends SaveInventoryRecordRequest
{
    public function rules(): array
    {
        return [...$this->recordRules('inventory_suppliers', 120), 'contact' => ['nullable', 'string', 'regex:/^[0-9]{9}$/']];
    }

    public function messages(): array
    {
        return ['contact.regex' => 'El contacto debe tener exactamente 9 dígitos.', 'contact.string' => 'El contacto debe ser un teléfono de 9 dígitos.'];
    }
}
