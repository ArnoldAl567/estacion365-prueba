<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('inventory_batches', function (Blueprint $table) {
            $table->unsignedInteger('batch_count')->default(1);
        });
    }

    public function down(): void
    {
        Schema::table('inventory_batches', fn (Blueprint $table) => $table->dropColumn('batch_count'));
    }
};
