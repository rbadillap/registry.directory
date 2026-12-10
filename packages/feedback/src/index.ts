// The core of the Feedback Loop: recording what people do. No React, no
// Next.js and nothing from the app. The app brings the Store.

export type Props = Record<string, string | number | boolean | readonly string[]>

/** What gets stored. There's no field for a person, on purpose. */
export interface FeedbackEvent {
  kind: "track" | "answer"
  name: string
  subject: string | null
  teamId: string | null
  props: Props
}

export interface Store {
  write(event: FeedbackEvent): Promise<void>
}

export interface TrackOptions {
  /** What it happened to, such as an item name. Never a person. */
  subject?: string
  /** Only when the caller was authenticated for that team. */
  teamId?: string
  /** Counts and labels. Never personal data or file contents. */
  props?: Props
}

export interface Feedback {
  track(name: string, options?: TrackOptions): Promise<void>
}

export interface FeedbackOptions {
  store: Store
  /**
   * Where failures are reported. By default, only the message goes to
   * console.error: a store's error can hold the values it tried to write.
   */
  log?: (message: string, error: unknown) => void | Promise<void>
}

/**
 * `track` never throws: if recording fails, it logs, and whatever the person
 * was doing goes on. It doesn't wait for the log either.
 */
export function createFeedback({
  store,
  log = (message) => console.error(message),
}: FeedbackOptions): Feedback {
  return {
    async track(name, { subject, teamId, props = {} } = {}) {
      try {
        await store.write({
          kind: "track",
          name,
          subject: subject ?? null,
          teamId: teamId ?? null,
          props,
        })
      } catch (error) {
        logQuietly(log, `feedback: could not record "${name}"`, error)
      }
    },
  }
}

/**
 * Calls the log without waiting for it. If the log itself fails, that failure
 * isn't logged anywhere: its error could hold what the store tried to write.
 */
function logQuietly(log: NonNullable<FeedbackOptions["log"]>, message: string, error: unknown): void {
  try {
    const result: unknown = log(message, error)
    if (typeof (result as { then?: unknown } | null)?.then === "function") {
      ;(result as PromiseLike<unknown>).then(undefined, () => {})
    }
  } catch {
    // Nothing: see above.
  }
}
