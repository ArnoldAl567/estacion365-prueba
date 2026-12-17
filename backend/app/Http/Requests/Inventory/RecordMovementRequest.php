<?php

namespace App\Http\Requests\Inventory;

class RecordMovementRequest extends InventoryRequest
{
    public function rules(): array
    {
        return [
            'request_id' => 'required|uuid', 'type' => 'required|in:salida,merma', 'reason' => 'required|string|max:180',
            'item_id' => 'nullable|required_without:batch_id|prohibits:batch_id|integer|exists:inventory_items,id',
            'batch_id' => 'nullable|integer|exists:inventory_batches,id', 'quantity_milli' => 'required|integer|between:1,1000000000',
        ];
    }

    public function messages(): array
    {
        return ['type.in' => 'Los ingresos de insumos se registran desde Compras. En Movimientos solo puedes registrar salidas.'];
    }
}
