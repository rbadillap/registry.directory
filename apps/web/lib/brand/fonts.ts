// Which brand fonts the preview asks Google Fonts for. Nothing is asked until
// the person presses "Load brand fonts", and only for the names they loaded:
// new names wait for the next press. The choice isn't remembered or recorded.

/** The font names on screen, as one value that changes when any of them does. */
export function fontKey(...families: (string | null)[]): string {
  return [...new Set(families.filter((name): name is string => Boolean(name)))].join("|")
}

/**
 * The stylesheets to request for `key`, given the names the person loaded.
 * Each family has two: one with our weights and, if Google Fonts refuses that,
 * one with the family's own. Empty until they load these exact names.
 */
export function fontRequests(key: string, loaded: string | null): { first: string; fallback: string }[] {
  if (loaded === null || loaded !== key) return []
  return key
    .split("|")
    .filter(Boolean)
    .map((name) => {
      const family = `family=${encodeURIComponent(name).replaceAll("%20", "+")}`
      return {
        first: `https://fonts.googleapis.com/css2?${family}:wght@400;500;600&display=swap`,
        fallback: `https://fonts.googleapis.com/css2?${family}&display=swap`,
      }
    })
}
