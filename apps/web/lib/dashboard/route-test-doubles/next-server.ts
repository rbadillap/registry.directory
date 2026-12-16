// Stands in for next/server in route tests: the real module, except after(),
// which queues its task for the test to run. Tests only.

import { state } from "./state.ts"

export * from "next/server"

export function after(task: () => unknown): void {
  state.afterTasks.push(task)
}
