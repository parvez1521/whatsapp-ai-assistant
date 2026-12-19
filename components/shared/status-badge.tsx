import { Badge } from "@/components/ui/badge";

export function StatusBadge({
  status,
}: {
  status: "OPEN" | "NEEDS_HUMAN" | "CLOSED" | "NEW" | "CONTACTED" | "CONFIRMED" | "CANCELLED";
}) {
  const variant =
    status === "CLOSED" || status === "CANCELLED"
      ? "default"
      : status === "NEEDS_HUMAN"
        ? "warning"
        : status === "CONTACTED" || status === "CONFIRMED"
          ? "info"
          : "success";

  return <Badge variant={variant}>{status.replaceAll("_", " ")}</Badge>;
}
