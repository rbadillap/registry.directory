"use client"

import dynamic from "next/dynamic"

export const NotFoundLoader = dynamic(() =>
  import("@/components/not-found-screen").then((module) => module.NotFoundScreen)
)
