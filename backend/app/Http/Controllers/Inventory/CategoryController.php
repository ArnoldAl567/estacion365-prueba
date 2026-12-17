<?php

namespace App\Http\Controllers\Inventory;

use App\Http\Controllers\Controller;
use App\Http\Requests\Inventory\SaveCategoryRequest;
use App\Services\Inventory\InventoryCategories;
use Illuminate\Http\Request;

class CategoryController extends Controller
{
    public function __construct(private readonly InventoryCategories $categories) {}

    public function store(SaveCategoryRequest $request): array
    {
        return $this->categories->save($request->validated(), $request->user()->id);
    }

    public function destroy(Request $request, int $id): array
    {
        return $this->categories->delete($id, $request->user()->id);
    }
}
