import { Lock } from "lucide-react"
import {
  AVAILABILITY_DESCRIPTIONS,
  AVAILABILITY_LABELS,
  needsAccess,
  type ItemAvailability,
} from "@/lib/item-availability"
import { cn } from "@workspace/ui/lib/utils"

// Why not just anyone can install an item, beside its name. Open items carry
// no badge: they are most of the catalog, and a mark on every card is a mark
// nobody reads. The lock belongs to what an account or a license opens; an
// item nobody has checked, or one that is gone, has no door to open.
export function AvailabilityBadge({
  availability,
  className,
}: {
  availability: ItemAvailability
  className?: string
}) {
  return (
    <span
      title={AVAILABILITY_DESCRIPTIONS[availability]}
      className={cn(
        "type-meta inline-flex shrink-0 items-center gap-1 whitespace-nowrap",
        needsAccess(availability) ? "text-foreground" : "text-muted-foreground",
        className
      )}
    >
      {needsAccess(availability) && <Lock className="size-3" aria-hidden="true" />}
      {AVAILABILITY_LABELS[availability]}
    </span>
  )
}
