<?php

use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

$backend = dirname(__DIR__);
chdir($backend);
require $backend.'/vendor/autoload.php';

$app = require $backend.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

try {
    if (! $app->environment('staging') || ! config('restaurant.cloud_staging')
        || DB::selectOne('select current_database() as name')->name !== 'estacion365_prueba') {
        throw new RuntimeException('El contenedor requiere la base aislada estacion365_prueba.');
    }

    DB::transaction(function (): void {
        DB::statement("SELECT pg_advisory_xact_lock(hashtext('estacion365_prueba_schema'))");
        $status = Artisan::call('migrate', [
            '--force' => true,
            '--path' => [
                'database/migrations/2026_11_29_000001_create_kitchen_time_settings.php',
                'database/migrations/2026_12_01_000003_add_dish_preparation_times.php',
                'database/migrations/2026_12_09_000001_add_count_to_inventory_batches.php',
            ],
        ]);

        if ($status !== 0) {
            throw new RuntimeException('Laravel no terminó las migraciones de esta versión.');
        }
    });
    fwrite(STDOUT, "Esquema de pruebas preparado.\n");
} catch (Throwable $error) {
    $message = get_class($error) === RuntimeException::class
        ? $error->getMessage()
        : 'Falló la preparación del esquema de pruebas ('.get_class($error).').';
    fwrite(STDERR, $message.PHP_EOL);
    exit(1);
}
