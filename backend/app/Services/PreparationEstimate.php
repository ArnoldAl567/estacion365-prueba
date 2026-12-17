<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

/** Estimates parallel preparation; shared dishes are grouped across menu variants. */
class PreparationEstimate
{
    public function minutes(array $items): int
    {
        $fallback = app(KitchenTimings::class)->read()['limits']['preparing']['minutes'];
        $quantities = [];
        foreach ($items as $item) {
            $id = $item['productId'];
            if (str_starts_with($id, 'menu-dia__')) {
                [, $main, $starter] = array_pad(explode('__', $id), 3, '');
                $keys = ['fondo:'.$main, 'entrada:'.$starter];
            } else {
                $keys = ['carta:'.$id];
            }
            foreach ($keys as $key) {
                $quantities[$key] = ($quantities[$key] ?? 0) + (int) $item['quantity'];
            }
        }
        $products = DB::table('menu_products')->whereIn('item_key', array_keys($quantities))->get()->keyBy('item_key');
        $estimates = [];
        foreach ($quantities as $key => $quantity) {
            $product = $products->get($key);
            $estimates[] = $product?->preparation_minutes === null ? $fallback
                : (int) $product->preparation_minutes
                    + (intdiv($quantity - 1, (int) $product->preparation_capacity)) * (int) $product->preparation_extra_minutes;
        }

        return $estimates === [] ? $fallback : max($estimates);
    }
}
