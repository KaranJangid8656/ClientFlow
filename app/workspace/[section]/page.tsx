import { redirect, notFound } from "next/navigation";
import { sessionActor } from "@/lib/auth";
import { workspaceData } from "@/lib/service";
import { Workspace } from "@/components/workspace";
export const dynamic="force-dynamic";
const sections=["dashboard","clients","onboarding","documents","tasks","activity","settings"];
export default async function Page({params}:{params:Promise<{section:string}>}) {
  const {section}=await params;
  if(!sections.includes(section)) notFound();
  let actor;
  try {actor=await sessionActor();} catch {redirect("/login");}
  const data=await workspaceData(actor);
  return <Workspace section={section} initial={JSON.parse(JSON.stringify(data))}/>;
}
