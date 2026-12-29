import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { bearerActor, errorResponse, AppError } from "@/lib/auth";
import { makeMcp } from "@/lib/mcp";
import { limit } from "@/lib/rate";
export const runtime="nodejs";
export const dynamic="force-dynamic";
async function handle(request:Request) {
  try {
    const origin=request.headers.get("origin");
    if(origin && origin!==new URL(request.url).origin && origin!==process.env.APP_URL) throw new AppError(403,"Origin not allowed.");
    const ip=request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()||"local";
    await limit("mcp-ip:"+ip,240,60);
    const actor=await bearerActor(request);
    await limit("mcp-user:"+actor.userId,120,60);
    const server=makeMcp(actor);
    const transport=new WebStandardStreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true});
    await server.connect(transport);
    const response=await transport.handleRequest(request);
    await server.close();
    return response;
  } catch(e) { return errorResponse(e); }
}
export { handle as POST, handle as GET, handle as DELETE };
