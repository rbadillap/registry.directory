// Vercel Analytics and Speed Insights measure the site, never the Dashboard.
// They aren't mounted on a Dashboard page, and anything they'd send with a
// Dashboard URL is dropped, including what a script loaded on another page
// sends after someone moves into the Dashboard without a reload.

/** Whether a URL or path is a Dashboard page. */
export function isDashboard(url: string): boolean {
  let path: string
  try {
    path = new URL(url, "https://registry.directory").pathname
  } catch {
    // We can't tell, so it's treated as the Dashboard.
    return true
  }
  return path === "/dashboard" || path.startsWith("/dashboard/")
}

/** For beforeSend in both: drops anything with a Dashboard URL. */
export function dropDashboard<T extends { url: string }>(event: T): T | null {
  return isDashboard(event.url) ? null : event
}
