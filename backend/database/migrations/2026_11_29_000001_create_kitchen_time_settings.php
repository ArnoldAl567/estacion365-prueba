<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('kitchen_time_settings', function (Blueprint $table) {
            $table->unsignedInteger('id')->primary();
            $table->unsignedInteger('revision')->default(0);
            $table->jsonb('limits');
        });
        DB::table('kitchen_time_settings')->insert(['id' => 1, 'revision' => 0, 'limits' => json_encode(\App\Services\KitchenTimings::defaults(), JSON_THROW_ON_ERROR)]);
    }
    public function down(): void { Schema::dropIfExists('kitchen_time_settings'); }
};
