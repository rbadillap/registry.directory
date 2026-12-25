import {
  AVAILABILITY_DESCRIPTIONS,
  AVAILABILITY_LABELS,
  type ItemAvailability,
} from "@/lib/item-availability"
import { cn } from "@workspace/ui/lib/utils"

// Why nobody can promise that an item installs, beside its name: it hasn't
// been checked, or its registry no longer serves it. Items a registry gives
// access to don't need it: they are listed under the registry's own name.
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
