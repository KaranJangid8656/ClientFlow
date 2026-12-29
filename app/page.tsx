import { redirect } from "next/navigation";
import { sessionActor } from "@/lib/auth";
export const dynamic="force-dynamic";
export default async function Home() {
  let signedIn=false;
  try { await sessionActor(); signedIn=true; } catch {}
  redirect(signedIn?"/workspace/dashboard":"/login");
}
