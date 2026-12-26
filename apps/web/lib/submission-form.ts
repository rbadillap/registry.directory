// What the submit dialog sends, and what it says when the API refuses it.
//
// The API is written for agents: its messages name JSON keys and headers, and
// that contract stays as it is. A person looks at labelled boxes, so the
// dialog translates the refusal instead of printing it.

export type SubmissionFields = {
  name: string
  description: string
  url: string
  registry_url: string
  github_url: string
}

export type FieldProblems = Partial<Record<keyof SubmissionFields, string>>

const FIELD_HELP: Record<keyof SubmissionFields, string> = {
  name: "Add a name of up to 100 characters.",
  description: "Say what it provides in up to 300 characters.",
  url: "Use the full address of your site, starting with https://",
  registry_url: "Use the full address of your registry.json, starting with https://",
  github_url:
    "Use an address that starts with https://github.com/, or leave this empty.",
}

/**
 * The request body for a filled-in form. An empty box is a field the author
 * didn't give, so it is left out: the API reads an empty string as an address
 * and refuses it.
 */
export function submissionPayload(
  fields: SubmissionFields
): Partial<SubmissionFields> {
  return Object.fromEntries(
    Object.entries(fields)
      .map(([key, value]) => [key, value.trim()])
      .filter(([, value]) => value !== "")
  )
}

/** Turns a refusal from /api/submit into words for the person at the form. */
export function describeRefusal(
  status: number,
  body: unknown
): { message: string; fields: FieldProblems } {
  const { error, fields: refused } = (body ?? {}) as {
    error?: unknown
    fields?: unknown
  }

  const fields: FieldProblems = {}
  if (refused && typeof refused === "object") {
    for (const key of Object.keys(FIELD_HELP) as (keyof SubmissionFields)[]) {
      if (key in refused) fields[key] = FIELD_HELP[key]
    }
  }
  if (Object.keys(fields).length > 0) {
    return { message: "Check the marked boxes and submit again.", fields }
  }

  // The API answers 403 when a registry is already in the queue and the
  // request carries no token. This form never has one to send.
  if (status === 403) {
    return {
      message:
        "We already have this registry and it is waiting for review. You don't need to send it again.",
      fields,
    }
  }

  return {
    message:
      typeof error === "string" && error !== ""
        ? error
        : `The submission was refused (${status}). Try again in a few minutes.`,
    fields,
  }
}
