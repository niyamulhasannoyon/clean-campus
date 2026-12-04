export function getDashboardPathForRole(role: string): string {
  if (role === "ADMIN") return "/admin";
  if (role === "STAFF") return "/dashboard/staff";
  return "/dashboard/member";
}
