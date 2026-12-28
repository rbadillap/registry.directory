"use client"

import dynamic from "next/dynamic"

// Next sends the not-found page along with every other page. Behind this
// import, what they carry is a name, and the page loads only when it shows.
export const NotFoundLoader = dynamic(() =>
  import("@/components/not-found-screen").then((module) => module.NotFoundScreen)
)
