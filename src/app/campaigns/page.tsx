import { redirect } from "next/navigation";

export default async function CampaignsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    for (const entry of Array.isArray(value) ? value : value ? [value] : []) query.append(key, entry);
  }
  if (!query.has("view")) query.set("view", "review");
  redirect(`/retention?${query}`);
}
