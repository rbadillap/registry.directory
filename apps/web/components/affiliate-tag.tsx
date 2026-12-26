import { cn } from "@workspace/ui/lib/utils"

// Says that a link beside it earns the directory a commission. The rel on the
// link tells crawlers; this tells people.
export function AffiliateTag({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "type-label shrink-0 border border-border-subtle bg-secondary px-1.5 py-0.5 text-muted-foreground",
        className
      )}
    >
      Affiliate
    </span>
  )
}
