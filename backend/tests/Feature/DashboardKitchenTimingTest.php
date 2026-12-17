<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\KitchenTimings;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class DashboardKitchenTimingTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $kitchen;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-12-01 17:00:00 UTC');
        CarbonImmutable::setTestNow('2026-12-01 17:00:00 UTC');
        $this->admin = $this->staff('admin');
        $this->kitchen = $this->staff('kitchen');
        $this->actingAs($this->kitchen);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        CarbonImmutable::setTestNow();
        parent::tearDown();
    }

    private function staff(string $role): User
    {
        $username = Str::lower(Str::random(12));

        return User::create(['name' => 'Equipo de prueba', 'username' => $username, 'email' => $username.'@local.test',
            'role' => $role, 'active' => true, 'password' => 'Prueba-cocina-365!']);
    }

    private function configure(array $overrides = []): array
    {
        $current = app(KitchenTimings::class)->read();
        $limits = array_replace_recursive(KitchenTimings::defaults(), [
            'pending' => ['minutes' => 7], 'preparing' => ['minutes' => 25], 'ready' => ['minutes' => 4],
        ], $overrides);
        $this->actingAs($this->admin)->postJson('/local-api/operations-settings/kitchen-timing', [
            'revision' => $current['revision'], 'limits' => $limits,
        ])->assertOk();
        $this->actingAs($this->kitchen);

        return $limits;
    }

    private function order(string $status, ?string $ticketState, int $age, ?int $stateAge = null): int
    {
        $now = CarbonImmutable::now('UTC');
        $id = DB::table('orders')->insertGetId([
            'request_id' => (string) Str::uuid(), 'tracking_id' => (string) Str::uuid(), 'request_hash' => str_repeat('a', 64),
            'customer_name' => 'Cliente de prueba', 'customer_phone' => '987654321', 'delivery_method' => 'pickup',
            'payment_method' => 'cash', 'items' => '[]', 'subtotal_cents' => 0, 'packaging_cents' => 0, 'total_cents' => 0,
            'status' => $status, 'created_at' => $now->subSeconds($age), 'updated_at' => $now,
        ]);
        if ($ticketState !== null) {
            DB::table('production_tickets')->insert([
                'order_id' => $id, 'center' => 'kitchen', 'status' => $ticketState, 'items' => '[]',
                'started_at' => $ticketState === 'preparing' && $stateAge !== null ? $now->subSeconds($stateAge) : null,
                'ready_at' => $ticketState === 'ready' && $stateAge !== null ? $now->subSeconds($stateAge) : null,
            ]);
        }

        return $id;
    }

    public function test_pending_uses_the_configured_limit_including_the_exact_boundary_and_updates_immediately(): void
    {
        $this->configure();
        $this->order('pending', 'pending', 7 * 60 - 1);
        $this->order('pending', 'pending', 7 * 60);
        $this->getJson('/local-api/dashboard')->assertOk()->assertJsonPath('attention.delayed', 1);
        $this->getJson('/local-api/orders')->assertOk()->assertJsonPath('kitchenTiming.limits.pending.minutes', 7);

        $this->configure(['pending' => ['minutes' => 8]]);
        $this->getJson('/local-api/dashboard')->assertOk()->assertJsonPath('attention.delayed', 0);
        $this->getJson('/local-api/orders')->assertOk()->assertJsonPath('kitchenTiming.limits.pending.minutes', 8);
    }

    public function test_preparing_uses_the_preparation_start_instead_of_the_order_age(): void
    {
        $this->configure();
        $this->order('preparing', 'preparing', 7200, 60);
        $this->order('preparing', 'preparing', 7200, 25 * 60 - 1);
        $id = $this->order('preparing', 'preparing', 7200, 25 * 60);
        $this->order('preparing', 'preparing', 7200);
        $this->getJson('/local-api/dashboard')->assertOk()->assertJsonPath('attention.preparing', 4)->assertJsonPath('attention.delayed', 1);
        $this->getJson('/local-api/orders/'.$id)->assertOk()->assertJsonPath('order.tickets.0.startedAt', '2026-12-01T16:35:00+00:00');
    }

    public function test_ready_orders_are_delayed_only_after_their_configured_delivery_wait(): void
    {
        $this->configure();
        $this->order('ready', 'ready', 7200, 4 * 60 - 1);
        $this->order('ready', 'ready', 7200, 4 * 60);
        $this->order('ready', 'ready', 7200);
        $this->getJson('/local-api/dashboard')->assertOk()->assertJsonPath('attention.ready', 3)->assertJsonPath('attention.delayed', 1);
    }

    public function test_disabled_alerts_are_excluded_while_muting_sound_does_not_hide_a_visual_delay(): void
    {
        $this->configure(['pending' => ['enabled' => false], 'preparing' => ['sound' => false], 'ready' => ['enabled' => false]]);
        $this->order('pending', 'pending', 7200);
        $this->order('preparing', 'preparing', 7200, 3600);
        $this->order('ready', 'ready', 7200, 3600);
        $this->getJson('/local-api/dashboard')->assertOk()->assertJsonPath('attention.delayed', 1);
        $this->configure(['pending' => ['enabled' => false], 'preparing' => ['enabled' => false], 'ready' => ['enabled' => false]]);
        $this->getJson('/local-api/dashboard')->assertOk()->assertJsonPath('attention.delayed', 0);
    }

    public function test_closed_orders_and_orders_without_a_kitchen_ticket_are_not_delayed(): void
    {
        $this->configure();
        $this->order('delivered', 'preparing', 7200, 3600);
        $this->order('cancelled', 'pending', 7200);
        $this->order('pending', null, 7200);
        $this->getJson('/local-api/dashboard')->assertOk()->assertJsonPath('attention.delayed', 0);
    }

    public function test_the_clock_uses_the_ticket_state_just_like_the_kitchen_board(): void
    {
        $this->configure();
        $this->order('preparing', 'pending', 10 * 60);
        $this->getJson('/local-api/dashboard')->assertOk()->assertJsonPath('attention.delayed', 1);
    }

    public function test_validated_numeric_and_boolean_inputs_are_normalized_for_both_clients(): void
    {
        $this->configure(['pending' => ['minutes' => '7', 'enabled' => '0', 'sound' => '0']]);
        $this->order('pending', 'pending', 7200);
        $this->getJson('/local-api/orders')->assertOk()->assertJsonPath('kitchenTiming.limits.pending.minutes', 7)
            ->assertJsonPath('kitchenTiming.limits.pending.enabled', false)->assertJsonPath('kitchenTiming.limits.pending.sound', false);
        $this->getJson('/local-api/dashboard')->assertOk()->assertJsonPath('attention.delayed', 0);
    }
}
