import { redirect } from "next/navigation";
import { getTemplate } from "@/lib/domain/templates";

export default async function StartPage({ searchParams }: { searchParams: Promise<{ template?: string }> }) {
  const { template } = await searchParams;
  const starter = typeof template === "string" ? getTemplate(template) : undefined;
  redirect(starter ? `/?template=${encodeURIComponent(starter.id)}#design` : "/#design");
}
