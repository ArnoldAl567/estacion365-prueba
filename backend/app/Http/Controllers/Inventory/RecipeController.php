<?php

namespace App\Http\Controllers\Inventory;

use App\Http\Controllers\Controller;
use App\Http\Requests\Inventory\SaveRecipeRequest;
use App\Services\Inventory\InventoryRecipes;

class RecipeController extends Controller
{
    public function __construct(private readonly InventoryRecipes $recipes) {}

    public function store(SaveRecipeRequest $request): array
    {
        return $this->recipes->save($request->validated(), $request->user()->id);
    }
}
