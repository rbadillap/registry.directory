import { setupArgs, type InstallSetup } from "@/lib/install-setup"
import { CopyButton } from "./copy-button"

interface InstallCardProps {
  registryName: string
  // The install argument (namespaced ref, item name, or item URL); the
  // invariant prefix lives here so the card controls the two-line layout.
  installArg: string
  /** What a project runs once before the command works. Empty when nothing. */
  setup?: InstallSetup
  /** How many of the registry's items need a step like that. */
  itemsWithSetup?: number
  /** How many items the command works for, where that is all of them. */
  totalItems?: number
}

// Two deliberate lines with shell continuation: the invariant prefix, then
// what is particular to this registry — no accidental mid-word wrapping at any
// width. $ and \ are terminal chrome, dimmed to near-invisible.
function CommandLines({ prefix, arg }: { prefix: string; arg: string }) {
  return (
    <p aria-label={`${prefix} ${arg}`} className="flex flex-col gap-[3px]">
      <span className="flex gap-2.5">
        <span className="select-none text-foreground-faint" aria-hidden="true">
          $
        </span>
        <span className="whitespace-nowrap text-foreground">
          {prefix}{" "}
          <span className="select-none text-foreground-faint" aria-hidden="true">
            \
          </span>
        </span>
      </span>
      <span className="break-all pl-[18px] text-foreground">{arg}</span>
    </p>
  )
}

export function InstallCard({
  registryName,
  installArg,
  setup = [],
  itemsWithSetup = 0,
  totalItems,
}: InstallCardProps) {
  // Copy uses the single-line form — safest to paste anywhere.
  const command = `npx shadcn@latest add ${installArg}`
  const copyInstall = <CopyButton text={command} label="Copy install command" />
  const install = <CommandLines prefix="npx shadcn@latest add" arg={installArg} />
  const setupCommand = `npx shadcn@latest ${setupArgs(setup)}`

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-surface/50">
      <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <span className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
          Install
        </span>
        {setup.length === 0 && copyInstall}
      </div>
      {setup.length > 0 ? (
        <ol className="divide-y divide-border">
          <li className="space-y-2 px-4 py-3.5">
            <div className="flex items-start justify-between gap-4 text-[13px] leading-5 text-muted-foreground">
              <span className="text-pretty">
                1. Run this once in your project, so shadcn can find {registryName}
              </span>
              <span className="flex h-5 items-center">
                <CopyButton text={setupCommand} label="Copy the command to run once" />
              </span>
            </div>
            <div className="font-mono text-[13px] leading-5">
              <CommandLines
                prefix="npx shadcn@latest registry add"
                arg={setupArgs(setup).replace(/^registry add /, "")}
              />
            </div>
          </li>
          <li className="space-y-2 px-4 py-3.5">
            <div className="flex items-start justify-between gap-4 text-[13px] leading-5 text-muted-foreground">
              <span>2. Then install what you want</span>
              <span className="flex h-5 items-center">{copyInstall}</span>
            </div>
            <div className="font-mono text-[13px] leading-5">{install}</div>
          </li>
        </ol>
      ) : (
        <div className="space-y-2 px-4 pb-4 pt-3.5 font-mono text-[13px] leading-5">
          {install}
          {totalItems !== undefined && (
            <p className="text-xs text-muted-foreground">
              # works for any of the {totalItems} {totalItems === 1 ? "item" : "items"} in this registry
            </p>
          )}
          {itemsWithSetup > 0 && (
            <p className="text-xs text-muted-foreground">
              # {itemsWithSetup} {itemsWithSetup === 1 ? "item needs" : "items need"} one more step, shown on {itemsWithSetup === 1 ? "its" : "their"} page
            </p>
          )}
        </div>
      )}
    </div>
  )
}
