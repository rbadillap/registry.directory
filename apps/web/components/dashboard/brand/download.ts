/** Hands the person a text file, made in the browser. */
export function downloadText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }))
  const link = document.createElement("a")
  link.href = url
  link.download = name
  link.click()
  // The download has to start before its address goes away.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
