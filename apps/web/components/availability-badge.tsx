import {
  AVAILABILITY_DESCRIPTIONS,
  AVAILABILITY_LABELS,
  type ItemAvailability,
} from "@/lib/item-availability"
import { cn } from "@workspace/ui/lib/utils"

// What the name of an item's group leaves out: why it isn't confirmed (not
// checked, or no longer served), or that a premium one only takes a free
// account. The rest need no badge: the group they are listed in says it.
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
        "type-meta inline-flex shrink-0 items-center whitespace-nowrap text-muted-foreground",
        className
      )}
    >
      {AVAILABILITY_LABELS[availability]}
    </span>
  )
}
