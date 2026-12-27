import type { DemoState } from "@/lib/demo-data";
import { resolveVehicleForecastMileage, stateForecastAsOfDate } from "@/lib/demo-calculations";
import { resolveMaintenanceInterval } from "@/lib/service-intervals";

export function forecastReadiness(state: DemoState, scope: { vehicleId?: string; customerId?: string } = {}) {
  return state.vehicles.filter((vehicle) => vehicle.shopId === state.shop.id && !vehicle.archivedAt && (!scope.vehicleId || vehicle.id === scope.vehicleId) && (!scope.customerId || vehicle.customerId === scope.customerId)).flatMap((vehicle) => {
    const forecast = resolveVehicleForecastMileage(state, vehicle);
    const records = state.maintenanceRecords.filter((record) => record.shopId === state.shop.id && record.vehicleId === vehicle.id && record.isActive !== false);
    const missing = records.flatMap((record) => {
      const effective = resolveMaintenanceInterval({ record, vehicle, service: state.services.find((item) => item.id === record.serviceId && item.shopId === state.shop.id), forecastMileage: forecast, asOf: stateForecastAsOfDate(state), shopTimezone: state.shop.timezone });
      return effective.notEnoughHistoryReason ? [{ id: record.id, service: effective.serviceName, reason: effective.notEnoughHistoryReason }] : [];
    });
    return missing.length || !records.length ? [{ vehicle, forecast, missing, noAssignments: !records.length }] : [];
  });
}
