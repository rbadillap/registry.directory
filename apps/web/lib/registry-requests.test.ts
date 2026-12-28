// What /r counts depends on reading each request correctly: which program
// asked, and whether it searched, listed the catalog or asked for an item.
//
// Run with: pnpm test

import { strict as assert } from "node:assert"
import { describe, it } from "node:test"
import { shouldCountItemRequest, isFirstPage, itemOrCatalog, pagingShape, programName } from "./registry-requests.ts"

const at = (path: string) => itemOrCatalog(new URL(path, "https://registry.directory"))

describe("programName", () => {
  it("names a program without its version", () => {
    assert.equal(programName("shadcn"), "shadcn")
    assert.equal(programName("curl/8.7.1"), "curl")
    assert.equal(programName("node-fetch/1.0 (+https://github.com/bitinn/node-fetch)"), "node-fetch")
    assert.equal(programName("QuestStudio-Runner/1.0 (+materials)"), "QuestStudio-Runner")
  })

  it("finds the crawler or agent behind a browser's name", () => {
    assert.equal(
      programName("Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.4; +https://openai.com/gptbot)"),
      "GPTBot"
    )
    assert.equal(
      programName("Mozilla/5.0 (Windows NT 10.0) Chrome/159.0.0.0 (compatible; meta-webindexer/1.1 (+https://developers.facebook.com/docs))"),
      "meta-webindexer"
    )
    assert.equal(programName("Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-User/1.0; +claude-user@anthropic.com)"), "Claude-User")
  })

  it("does not tell browsers apart", () => {
    assert.equal(
      programName("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36"),
      "browser"
    )
  })

  it("keeps nothing it can't read as a name", () => {
    assert.equal(programName(null), "none")
    assert.equal(programName("  "), "none")
    assert.equal(programName("someone@example.com"), "other")
    assert.equal(programName("x".repeat(60)), "other")
  })
})

describe("shouldCountItemRequest", () => {
  it("counts the CLI and the agents that fetch for a person", () => {
    assert.equal(shouldCountItemRequest("shadcn"), true)
    assert.equal(shouldCountItemRequest("Claude-User"), true)
    assert.equal(shouldCountItemRequest("ChatGPT-User"), true)
  })

  it("leaves out the programs that copy the catalog", () => {
    for (const program of ["shadcn-registry-health", "node", "curl", "GPTBot", "browser", "none", "other"]) {
      assert.equal(shouldCountItemRequest(program), false, program)
    }
  })
})

describe("itemOrCatalog", () => {
  it("reads an item and its registry, slashes in the name included", () => {
    assert.deepEqual(at("/r/8bitcn/button.json"), { kind: "item", item: "8bitcn/button", registry: "8bitcn" })
    assert.deepEqual(at("/r/agentcn/mastra/csv.json"), { kind: "item", item: "agentcn/mastra/csv", registry: "agentcn" })
    assert.deepEqual(at("/r/button.json"), { kind: "item", item: "button", registry: null })
  })

  it("counts the catalog once, not once per page", () => {
    assert.deepEqual(at("/r/registry.json"), { kind: "catalog" })
    assert.deepEqual(at("/r/registry.json?limit=100&offset=0"), { kind: "catalog" })
    assert.equal(at("/r/registry.json?limit=100&offset=100"), null)
  })

  it("leaves searches to the route", () => {
    assert.equal(at("/r/registry.json?q=hero"), null)
    assert.deepEqual(at("/r/registry.json?q="), { kind: "catalog" })
  })
})

describe("paging", () => {
  it("tells the shapes a search arrives in", () => {
    assert.equal(pagingShape(new URLSearchParams("q=a&limit=100&offset=0")), "limit,offset")
    assert.equal(pagingShape(new URLSearchParams("q=a&limit=100")), "limit")
    assert.equal(pagingShape(new URLSearchParams("q=a")), "none")
  })

  it("only the first page is a new search", () => {
    assert.equal(isFirstPage(new URLSearchParams("q=a")), true)
    assert.equal(isFirstPage(new URLSearchParams("q=a&offset=0")), true)
    assert.equal(isFirstPage(new URLSearchParams("q=a&offset=100")), false)
  })
})
