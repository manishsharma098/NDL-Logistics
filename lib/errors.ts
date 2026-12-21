export function errorMessage(error: unknown, fallback = "Something went wrong. Please try again.") {
  if (!error || typeof error !== "object") return fallback;
  const record = error as { message?: string; code?: string };
  const message = record.message?.replace(/^P0001:\s*/, "").trim() ?? "";

  if (record.code === "23505") {
    if (message.includes("phone")) return "A driver with this mobile number already exists.";
    if (message.includes("licence")) return "A driver with this licence number already exists.";
    if (message.includes("registration")) return "This vehicle number is already registered.";
    if (message.includes("trips_one_open")) return "This driver or vehicle already has an open trip.";
    if (message.includes("assigned_driver")) return "This driver is already assigned to another vehicle.";
    return "This record already exists.";
  }

  if (
    message &&
    message.length < 200 &&
    !/relation |function |syntax|jwt|stack|duplicate key|violates|permission denied|row-level/i.test(message)
  ) {
    return message;
  }

  return fallback;
}

export function rethrowNavigation(error: unknown) {
  if (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof (error as { digest: unknown }).digest === "string" &&
    ((error as { digest: string }).digest.startsWith("NEXT_REDIRECT") ||
      (error as { digest: string }).digest.startsWith("NEXT_NOT_FOUND"))
  ) {
    throw error;
  }
}
