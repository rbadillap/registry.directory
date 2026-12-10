import type { Metadata } from "next"
import { BrandStudio } from "@/components/dashboard/brand/brand-studio"
import { requireTeam } from "@/lib/dashboard/page"
import { canEditBrand, loadBrand } from "@/lib/dashboard/team"

export const metadata: Metadata = { title: "Brand" }

export default async function BrandPage({ params }: { params: Promise<{ handle: string }> }) {
  const team = await requireTeam((await params).handle, "/brand")
  const [brand, canEdit] = await Promise.all([loadBrand(team), canEditBrand(team)])
  return <BrandStudio handle={team.handle} initialBrand={brand} canEdit={canEdit} />
}
