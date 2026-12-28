function record(line: string, error: unknown): void {
  if (error === undefined) console.error(line)
  else console.error(line, error)
}

export function ourFailure(what: string, error?: unknown): void {
  record(`[ours] ${what}`, error)
}

export function registryFailure(registry: string, what: string, error?: unknown): void {
  record(`[registry] ${registry}: ${what}`, error)
}
