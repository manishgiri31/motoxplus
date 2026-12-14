import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getHomepageSegmentShowcase } from "@/lib/catalog/queries";
import { HomepageSegmentShowcase } from "@/components/home/homepage-segment-showcase";

export default async function HomePage() {
  const [segments, session] = await Promise.all([
    getHomepageSegmentShowcase(),
    getServerSession(authOptions),
  ]);
  const isCustomer = session?.user?.role === "CUSTOMER";

  return (
    <HomepageSegmentShowcase
      segments={JSON.parse(JSON.stringify(segments))}
      isCustomer={isCustomer}
    />
  );
}
