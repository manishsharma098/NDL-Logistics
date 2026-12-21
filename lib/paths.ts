import type { Role } from "@/types/domain";

export function safeNextPath(value: string | null | undefined, role?: Role) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return null;
  const path = value.split("?")[0] ?? "";
  if (role === "owner" && path.startsWith("/owner")) return value;
  if (role === "driver" && path.startsWith("/driver")) return value;
  if (!role && (path.startsWith("/owner") || path.startsWith("/driver"))) return value;
  return null;
}

export function homeFor(role: Role) {
  return role === "owner" ? "/owner/dashboard" : "/driver/dashboard";
}
