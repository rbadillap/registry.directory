// The submit dialog and the API are tested together here: what the form sends
// goes through the real schema, and what the schema refuses comes back as the
// words a person reads.
//
// Run with: pnpm test

import { strict as assert } from "node:assert"
import { describe, it } from "node:test"
import {
  describeRefusal,
  submissionPayload,
  type SubmissionFields,
} from "./submission-form.ts"
import { submissionSchema } from "./submissions.ts"

const filled: SubmissionFields = {
  name: "Acme UI",
  description: "Buttons and forms.",
  url: "https://acme.example",
  registry_url: "https://acme.example/r/registry.json",
  github_url: "https://github.com/acme/ui",
}

/** Sends the form through the schema and reads the refusal like the dialog. */
function submit(fields: SubmissionFields) {
  const parsed = submissionSchema.safeParse(submissionPayload(fields))
  if (parsed.success) return { accepted: parsed.data }
  return {
    refused: describeRefusal(400, {
      error: "Validation failed. Fix the fields below and POST again.",
      fields: parsed.error.flatten().fieldErrors,
    }),
  }
}

describe("a submission without a repository", () => {
  it("is accepted, and carries no github_url", () => {
    const { accepted } = submit({ ...filled, github_url: "" })
    assert.ok(accepted)
    assert.equal("github_url" in accepted, false)
  })

  it("treats a box with only spaces as empty", () => {
    assert.ok(submit({ ...filled, github_url: "   " }).accepted)
  })

  it("is still refused by the API when the key arrives empty", () => {
    // The API stays strict; the form is what must not send this.
    const parsed = submissionSchema.safeParse({ ...filled, github_url: "" })
    assert.equal(parsed.success, false)
  })
})

describe("a submission with a repository", () => {
  it("is accepted, with the spaces around each value removed", () => {
    const { accepted } = submit({ ...filled, url: "  https://acme.example " })
    assert.equal(accepted?.github_url, filled.github_url)
    assert.equal(accepted?.url, "https://acme.example")
  })

  it("is refused when the address isn't on GitHub, and says it can be empty", () => {
    const { refused } = submit({
      ...filled,
      github_url: "https://gitlab.com/acme/ui",
    })
    assert.deepEqual(Object.keys(refused?.fields ?? {}), ["github_url"])
    assert.match(refused?.fields.github_url ?? "", /leave this empty/)
  })
})

describe("bad input", () => {
  const cases: [string, Partial<SubmissionFields>, (keyof SubmissionFields)[]][] = [
    ["an address without https", { url: "acme.example" }, ["url"]],
    ["an http address", { registry_url: "http://acme.example/r/registry.json" }, ["registry_url"]],
    ["a script address", { url: "javascript:alert(1)" }, ["url"]],
    ["a name that is only spaces", { name: "   " }, ["name"]],
    ["a name that is too long", { name: "a".repeat(101) }, ["name"]],
    ["a description that is too long", { description: "a".repeat(301) }, ["description"]],
    ["two boxes at once", { url: "acme", github_url: "acme/ui" }, ["url", "github_url"]],
  ]

  for (const [what, change, marked] of cases) {
    it(`marks the right boxes for ${what}`, () => {
      const { refused } = submit({ ...filled, ...change })
      assert.ok(refused, "expected a refusal")
      assert.deepEqual(Object.keys(refused.fields).sort(), [...marked].sort())
      assert.equal(refused.message, "Check the marked boxes and submit again.")
    })
  }

  it("never shows a person the API's own field names", () => {
    const { refused } = submit({ name: "", description: "", url: "x", registry_url: "x", github_url: "x" })
    const shown = [refused?.message, ...Object.values(refused?.fields ?? {})].join(" ")
    assert.doesNotMatch(shown, /registry_url|github_url|POST|Validation/)
  })
})

describe("other refusals", () => {
  it("explains a registry that is already waiting for review", () => {
    const { message } = describeRefusal(403, {
      error: "To update it, send the submission token as an Authorization: Bearer header.",
    })
    assert.match(message, /waiting for review/)
    assert.doesNotMatch(message, /token|header/i)
  })

  it("keeps the API's message when no box is at fault", () => {
    const error = "This registry is already listed on registry.directory. No action needed."
    assert.deepEqual(describeRefusal(409, { error }), { message: error, fields: {} })
  })

  it("survives an answer that isn't the API's", () => {
    for (const body of [{}, null, "nope", { fields: null }, { error: 5 }]) {
      const { message, fields } = describeRefusal(502, body)
      assert.match(message, /502/)
      assert.deepEqual(fields, {})
    }
  })
})
