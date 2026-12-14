import type { Metadata } from "next";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getSegmentExplorerData } from "@/lib/catalog/queries";
import { storefrontSegmentByKey } from "@/lib/catalog/storefront-segments";
import { SegmentExplorer } from "@/components/vehicles/segment-explorer";
import { parsePageParam } from "@/lib/query-limits";
import { buildMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

interface ElectricPageProps {
  searchParams: Promise<{
    brand?: string;
    vehicle?: string;
    category?: string;
    sort?: string;
    page?: string;
  }>;
}

export async function generateMetadata(props: ElectricPageProps): Promise<Metadata> {
  const searchParams = await props.searchParams;
  const seg = storefrontSegmentByKey("e-vehicle");
  const data = await getSegmentExplorerData({
    segmentKey: "e-vehicle",
    brandSlug: searchParams.brand ?? null,
    vehicleSlug: searchParams.vehicle ?? null,
    categorySlug: searchParams.category ?? null,
    page: 1,
  });

  const title = data.selectedVehicle
    ? `${data.selectedVehicle.manufacturerName} ${data.selectedVehicle.name} EV Spare Parts`
    : data.selectedBrand
      ? `${data.selectedBrand.name} E-Vehicle Spare Parts & Models`
      : "E-Vehicle Spare Parts & Electric Models";

  return buildMetadata({
    title,
    description: seg.description,
    path: "/vehicles/electric",
  });
}

/**
 * Legacy /vehicles/electric entry point — renders the same E-Vehicle segment explorer as /vehicles/e-vehicle.
 */
export default async function ElectricVehiclesPage(props: ElectricPageProps) {
  const searchParams = await props.searchParams;
  const page = parsePageParam(searchParams.page);
  const seg = storefrontSegmentByKey("e-vehicle");
  const [data, session] = await Promise.all([
    getSegmentExplorerData({
      segmentKey: "e-vehicle",
      brandSlug: searchParams.brand ?? null,
      vehicleSlug: searchParams.vehicle ?? null,
      categorySlug: searchParams.category ?? null,
      sort: searchParams.sort ?? null,
      page,
    }),
    getServerSession(authOptions),
  ]);

  return (
    <SegmentExplorer
      activeSegment={seg}
      brands={JSON.parse(JSON.stringify(data.brands))}
      vehicles={JSON.parse(JSON.stringify(data.vehicles))}
      selectedBrand={JSON.parse(JSON.stringify(data.selectedBrand))}
      selectedVehicle={JSON.parse(JSON.stringify(data.selectedVehicle))}
      categories={JSON.parse(JSON.stringify(data.categories))}
      currentCategory={searchParams.category ?? null}
      currentSort={data.sort}
      products={JSON.parse(JSON.stringify(data.products))}
      totalProducts={data.totalProducts}
      currentPage={data.page}
      pageSize={data.pageSize}
      isCustomer={session?.user?.role === "CUSTOMER"}
      basePath="/vehicles/electric"
    />
  );
}
