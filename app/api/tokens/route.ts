import { sessionActor,errorResponse } from "@/lib/auth";
import { db } from "@/lib/db";
export async function GET() {
  try { const a=await sessionActor(); return Response.json(await db.apiToken.findMany({where:{userId:a.userId,organizationId:a.organizationId},select:{id:true,name:true,createdAt:true},orderBy:{createdAt:"desc"}})); }
  catch(e){return errorResponse(e);}
}
