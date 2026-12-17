<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('menu_products', function (Blueprint $table) {
            $table->integer('preparation_minutes')->nullable();
            $table->integer('preparation_capacity')->default(1);
            $table->integer('preparation_extra_minutes')->default(0);
        });
        Schema::table('production_tickets', function (Blueprint $table) {
            $table->integer('preparation_minutes')->nullable();
        });
        DB::statement('ALTER TABLE menu_products ADD CONSTRAINT menu_preparation_valid CHECK ((preparation_minutes IS NULL OR preparation_minutes BETWEEN 1 AND 240) AND preparation_capacity BETWEEN 1 AND 200 AND preparation_extra_minutes BETWEEN 0 AND 240)');
        DB::statement('ALTER TABLE production_tickets ADD CONSTRAINT ticket_preparation_valid CHECK (preparation_minutes IS NULL OR preparation_minutes > 0)');
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE production_tickets DROP CONSTRAINT ticket_preparation_valid');
        DB::statement('ALTER TABLE menu_products DROP CONSTRAINT menu_preparation_valid');
        Schema::table('production_tickets', fn (Blueprint $table) => $table->dropColumn('preparation_minutes'));
        Schema::table('menu_products', fn (Blueprint $table) => $table->dropColumn(['preparation_minutes', 'preparation_capacity', 'preparation_extra_minutes']));
    }
};
