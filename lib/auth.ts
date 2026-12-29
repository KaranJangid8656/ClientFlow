import { randomBytes, createHash } from "node:crypto";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { db } from "./db";
export class AppError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export const secret = () => randomBytes(32).toString("base64url");
export const passwordHash = (s: string) => bcrypt.hash(s, 12);
export const verifyPassword = (s: string, h: string) => bcrypt.compare(s,h);
export type Actor = { userId: string; organizationId: string };
export async function sessionActor(): Promise<Actor> {
  const token = (await cookies()).get("clientflow_session")?.value;
  if (!token) throw new AppError(401,"Please sign in.");
  const session = await db.session.findUnique({ where: { tokenHash: hash(token) } });
  if (!session || session.expiresAt < new Date()) throw new AppError(401,"Session expired.");
  const member = await db.organizationMember.findFirst({ where: { userId: session.userId }, orderBy: { createdAt: "asc" } });
  if (!member) throw new AppError(403,"Organization membership required.");
  return { userId: session.userId, organizationId: member.organizationId };
}
export async function createSession(userId: string) {
  const token = secret();
  await db.session.create({ data: { tokenHash: hash(token), userId, expiresAt: new Date(Date.now()+30*86400000) } });
  (await cookies()).set("clientflow_session",token,{ httpOnly:true, secure:process.env.NODE_ENV==="production", sameSite:"lax", path:"/", maxAge:30*86400 });
}
export async function bearerActor(request: Request): Promise<Actor> {
  const header = request.headers.get("authorization") || "";
  if (!header.startsWith("Bearer ")) throw new AppError(401,"Bearer token required.");
  const token = await db.apiToken.findUnique({ where: { tokenHash: hash(header.slice(7)) } });
  if (!token || !await db.organizationMember.findUnique({ where: { organizationId_userId: { organizationId:token.organizationId,userId:token.userId } } })) throw new AppError(401,"Invalid token.");
  return { userId: token.userId, organizationId: token.organizationId };
}
export function errorResponse(e: unknown) {
  if (e instanceof AppError) return Response.json({error:e.message},{status:e.status});
  if (e && typeof e === "object" && "issues" in e) return Response.json({error:"Invalid input", details:e.issues},{status:400});
  console.error(e);
  return Response.json({error:"An unexpected error occurred."},{status:500});
}
