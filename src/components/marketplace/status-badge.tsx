"use client";
import { Badge } from "@/components/ui/badge";
import { STATUS_TONE } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n/client";
import { label } from "@/i18n/label";

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const { t } = useI18n();
  const tone = STATUS_TONE[status] ?? "secondary";
  const extra =
    tone === "success" ? "bg-success/10 text-success" : tone === "gold" ? "bg-gold/15 text-gold-foreground dark:text-gold" : "";
  return (
    <Badge variant={tone === "success" || tone === "gold" ? "secondary" : tone} className={cn(extra, className)}>
      {label(t, "status", status)}
    </Badge>
  );
}
