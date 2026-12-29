import { z } from "zod";
import { db } from "@/lib/db";
import { AppError, createSession, errorResponse, hash, passwordHash, verifyPassword } from "@/lib/auth";
import { limit } from "@/lib/rate";
import { cookies } from "next/headers";
export const runtime="nodejs";
export async function POST(req:Request) {
  try {
    const origin=req.headers.get("origin");
    if(origin && origin!==new URL(req.url).origin && origin!==process.env.APP_URL) throw new AppError(403,"Origin not allowed.");
    const ip=req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()||"local";
    await limit("auth:"+ip,20,300);
    const body=await req.json();
    const action=z.enum(["register","login","logout"]).parse(body.action);
    if(action==="logout") {
      const c=await cookies(); const token=c.get("clientflow_session")?.value;
      if(token) await db.session.deleteMany({where:{tokenHash:hash(token)}});
      c.delete("clientflow_session"); return Response.json({ok:true});
    }
    const v=z.object({email:z.string().trim().email().max(254).transform(x=>x.toLowerCase()),password:z.string().min(12).max(72).refine(x=>Buffer.byteLength(x)<=72),name:z.string().trim().min(1).max(100).optional(),organization:z.string().trim().min(1).max(150).optional()}).parse(body);
    let user;
    if(action==="register") {
      if(!v.name||!v.organization) throw new AppError(400,"Name and organization are required.");
      if(await db.user.findUnique({where:{email:v.email}})) throw new AppError(409,"Email already registered.");
      const password=await passwordHash(v.password);
      user=await db.$transaction(async tx=>{
        const u=await tx.user.create({data:{email:v.email,name:v.name!,passwordHash:password}});
        const org=await tx.organization.create({data:{name:v.organization!}});
        await tx.organizationMember.create({data:{userId:u.id,organizationId:org.id,role:"OWNER"}});
        return u;
      });
    } else {
      user=await db.user.findUnique({where:{email:v.email}});
      if(!user||!await verifyPassword(v.password,user.passwordHash)) throw new AppError(401,"Invalid email or password.");
    }
    await createSession(user.id); return Response.json({ok:true});
  } catch(e) { return errorResponse(e); }
}
