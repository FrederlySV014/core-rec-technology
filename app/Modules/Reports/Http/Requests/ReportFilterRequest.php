<?php

namespace App\Modules\Reports\Http\Requests;

use App\Modules\Inventory\Models\Warehouse;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Carbon;

class ReportFilterRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     * Authorization is enforced by the company.can route middleware.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, list<string>>
     */
    public function rules(): array
    {
        return [
            'date_from' => ['nullable', 'date_format:Y-m-d'],
            'date_to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:date_from'],
            'warehouse_id' => ['nullable', 'integer', 'min:1'],
            'channel' => ['nullable', 'string', 'in:all,pos,storefront_api'],
            'tab' => ['nullable', 'string', 'in:sales,profitability,inventory,purchases,sunat'],
        ];
    }

    /**
     * Resolve normalized filter values respecting granular report permissions.
     *
     * @return array{
     *     date_from: string,
     *     date_to: string,
     *     from: Carbon,
     *     to: Carbon,
     *     warehouse_id: int|null,
     *     channel: string,
     *     tab: string
     * }
     */
    public function resolvedFilters(bool $canViewSales, bool $canViewInventory): array
    {
        $rawTo = $this->validated('date_to');
        $rawFrom = $this->validated('date_from');

        $to = is_string($rawTo) && $rawTo !== ''
            ? Carbon::createFromFormat('Y-m-d', $rawTo)->endOfDay()
            : Carbon::now()->endOfDay();

        $from = is_string($rawFrom) && $rawFrom !== ''
            ? Carbon::createFromFormat('Y-m-d', $rawFrom)->startOfDay()
            : $to->copy()->subDays(29)->startOfDay();

        if ($from->gt($to)) {
            $from = $to->copy()->startOfDay();
        }

        $rawWarehouseId = $this->validated('warehouse_id');
        $warehouseId = null;

        if ($rawWarehouseId !== null && $rawWarehouseId !== '') {
            $candidateId = (int) $rawWarehouseId;
            if ($candidateId > 0 && Warehouse::whereKey($candidateId)->exists()) {
                $warehouseId = $candidateId;
            }
        }

        $rawChannel = $this->validated('channel');
        $channel = is_string($rawChannel) && in_array($rawChannel, ['all', 'pos', 'storefront_api'], true)
            ? $rawChannel
            : 'all';

        $allowedTabs = [];
        if ($canViewSales) {
            $allowedTabs[] = 'sales';
            $allowedTabs[] = 'profitability';
        }
        if ($canViewInventory) {
            $allowedTabs[] = 'inventory';
        }
        if ($canViewSales) {
            $allowedTabs[] = 'purchases';
            $allowedTabs[] = 'sunat';
        }

        $defaultTab = $canViewSales ? 'sales' : 'inventory';
        $rawTab = $this->validated('tab');
        $tab = is_string($rawTab) && in_array($rawTab, $allowedTabs, true)
            ? $rawTab
            : $defaultTab;

        return [
            'date_from' => $from->toDateString(),
            'date_to' => $to->toDateString(),
            'from' => $from,
            'to' => $to,
            'warehouse_id' => $warehouseId,
            'channel' => $channel,
            'tab' => $tab,
        ];
    }
}
