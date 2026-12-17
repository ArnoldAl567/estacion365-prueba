<?php

namespace App\Http\Requests\Inventory;

use Illuminate\Validation\Rule;

abstract class SaveInventoryRecordRequest extends InventoryRequest
{
    protected function recordRules(string $table, int $nameLength): array
    {
        return [
            'id' => ['nullable', 'integer', Rule::exists($table, 'id')],
            'name' => ['required', 'string', 'max:'.$nameLength, Rule::unique($table, 'name')->ignore($this->idForUniqueRule())],
        ];
    }

    // Never pass raw client input to a uniqueness rule's ignored identifier.
    protected function idForUniqueRule(): ?int
    {
        $value = $this->input('id');
        if (! is_scalar($value)) {
            return null;
        }
        $id = filter_var($value, FILTER_VALIDATE_INT);

        return $id === false ? null : $id;
    }

    public function recordId(): ?int
    {
        $id = $this->validated('id');

        return $id === null ? null : (int) $id;
    }
}
