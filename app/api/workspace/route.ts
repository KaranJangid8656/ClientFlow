import { z } from "zod";
import { sessionActor, errorResponse, AppError, secret, hash, passwordHash } from "@/lib/auth";
import { db } from "@/lib/db";
import * as s from "@/lib/service";
import { deleteDocument, saveDocument } from "@/lib/documents";
import { limit } from "@/lib/rate";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET() {
  try { return Response.json(await s.workspaceData(await sessionActor()),{headers:{"Cache-Control":"no-store"}}); }
  catch(e){return errorResponse(e);}
}
export async function POST(req:Request) {
  try {
    const origin=req.headers.get("origin");
    if(origin && origin!==new URL(req.url).origin && origin!==process.env.APP_URL) throw new AppError(403,"Origin not allowed.");
    const a=await sessionActor(); await limit("web:"+a.userId,180,60);
    const b=await req.json(); const id=z.string().min(1).max(100).parse(b.id??"");
    return Response.json(await dispatch(a,b.action,id,b.data));
  } catch(e){return errorResponse(e);}
}
import type { Actor } from "@/lib/auth";
async function dispatch(a:Actor,action:string,id:string,data:unknown) {
  switch(action) {
    case "client.create":return s.createClient(a,data);
    case "client.update":return s.updateClient(a,id,data);
    case "client.delete":return s.deleteClient(a,id);
    case "workflow.create":return s.createWorkflow(a,data);
    case "workflow.update":return s.updateWorkflow(a,id,data);
    case "workflow.delete":return s.deleteWorkflow(a,id);
    case "item.create":return s.addItem(a,data);
    case "item.update":return s.updateItem(a,id,data);
    case "task.create":return s.createTask(a,data);
    case "task.update":return s.updateTask(a,id,data);
    case "document.request": {const v=z.object({client_id:z.string(),name:z.string(),checklist_item_id:z.string().optional()}).parse(data); return saveDocument(a,v.client_id,v.name,undefined,v.checklist_item_id);}
    case "document.update":return s.updateDocument(a,id,data);
    case "document.delete":return deleteDocument(a,id);
    case "member.create": {
      const owner=await db.organizationMember.findFirst({where:{organizationId:a.organizationId,userId:a.userId,role:"OWNER"}});
      if(!owner) throw new AppError(403,"Only workspace owners can add members.");
      const v=z.object({name:z.string().trim().min(1).max(100),email:z.string().email().max(254).transform(x=>x.toLowerCase()),password:z.string().min(12).refine(x=>Buffer.byteLength(x)<=72)}).parse(data);
      if(await db.user.findUnique({where:{email:v.email}})) throw new AppError(409,"This email already has an account.");
      const password=await passwordHash(v.password);
      return db.$transaction(async tx=>{
        const u=await tx.user.create({data:{name:v.name,email:v.email,passwordHash:password}});
        const m=await tx.organizationMember.create({data:{userId:u.id,organizationId:a.organizationId}});
        await tx.activityLog.create({data:{organizationId:a.organizationId,actorId:a.userId,action:"Team member added",entityId:m.id}});
        return {id:m.id};
      });
    }
    case "token.create": {
      const name=z.string().trim().min(1).max(100).parse(data);
      const token=secret();
      const record=await db.apiToken.create({data:{name,tokenHash:hash(token),userId:a.userId,organizationId:a.organizationId}});
      await db.activityLog.create({data:{organizationId:a.organizationId,actorId:a.userId,action:"MCP token created",entityId:record.id}});
      return {token,id:record.id};
    }
    case "token.delete": {
      await db.apiToken.deleteMany({where:{id,userId:a.userId,organizationId:a.organizationId}}); return {id};
    }
    default:throw new AppError(400,"Unknown action.");
  }
}
