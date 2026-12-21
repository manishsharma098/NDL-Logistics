import { cn } from "@/lib/utils";
import { tripStatusLabel, vehicleStatusLabel, type TripStatus, type VehicleStatus } from "@/types/domain";

const tripStyles: Record<TripStatus, string> = {
  assigned: "bg-[#f3f4f2] text-[#3e4944]",
  in_progress: "bg-[#e7f0eb] text-[#1b4332]",
  pending_review: "bg-[#fbf3e4] text-[#7a5314]",
  completed: "bg-[#e7f0eb] text-[#1b4332]",
  cancelled: "bg-[#f3f4f2] text-[#6b736f]",
};

export function TripBadge({ status }: { status: TripStatus }) {
  return (
    <span className={cn("inline-flex rounded-full px-2.5 py-1 text-xs font-medium", tripStyles[status])}>
      {tripStatusLabel[status]}
    </span>
  );
}

const vehicleStyles: Record<VehicleStatus, string> = {
  available: "bg-[#e7f0eb] text-[#1b4332]",
  on_trip: "bg-[#e8eef8] text-[#23406e]",
  maintenance: "bg-[#fbf3e4] text-[#7a5314]",
  inactive: "bg-[#f3f4f2] text-[#6b736f]",
};

export function VehicleBadge({ status }: { status: VehicleStatus }) {
  return (
    <span className={cn("inline-flex rounded-full px-2.5 py-1 text-xs font-medium", vehicleStyles[status])}>
      {vehicleStatusLabel[status]}
    </span>
  );
}
