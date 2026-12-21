import { cn } from "@/lib/utils";
import { tripStatusLabel, vehicleStatusLabel, type TripStatus, type VehicleStatus } from "@/types/domain";

const tripStyles: Record<TripStatus, string> = {
  assigned: "bg-[#222222] text-[#f5f5f5]",
  in_progress: "bg-[#f5f5f5] text-[#121212]",
  pending_review: "bg-transparent text-[#e51e31] ring-1 ring-[#e51e31]/40",
  completed: "bg-[#f5f5f5] text-[#121212]",
  cancelled: "bg-[#222222] text-[#9a9a9a]",
};

export function TripBadge({ status }: { status: TripStatus }) {
  return (
    <span className={cn("inline-flex rounded-full px-2.5 py-1 text-xs font-medium", tripStyles[status])}>
      {tripStatusLabel[status]}
    </span>
  );
}

const vehicleStyles: Record<VehicleStatus, string> = {
  available: "bg-[#222222] text-[#f5f5f5]",
  on_trip: "bg-[#f5f5f5] text-[#121212]",
  maintenance: "bg-transparent text-[#e51e31] ring-1 ring-[#e51e31]/40",
  inactive: "bg-[#222222] text-[#9a9a9a]",
};

export function VehicleBadge({ status }: { status: VehicleStatus }) {
  return (
    <span className={cn("inline-flex rounded-full px-2.5 py-1 text-xs font-medium", vehicleStyles[status])}>
      {vehicleStatusLabel[status]}
    </span>
  );
}
