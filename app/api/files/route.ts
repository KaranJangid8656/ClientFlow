import { sessionActor,errorResponse,AppError } from "@/lib/auth";
import { saveDocument,downloadDocument,fulfillDocument } from "@/lib/documents";
import { MAX_FILE } from "@/lib/storage";
export const runtime="nodejs";
export async function POST(req:Request) {
  try {
    const origin=req.headers.get("origin");
    if(origin && origin!==new URL(req.url).origin && origin!==process.env.APP_URL) throw new AppError(403,"Origin not allowed.");
    const a=await sessionActor();
    if(Number(req.headers.get("content-length")||0)>MAX_FILE+65536) throw new AppError(413,"File too large.");
    const f=await req.formData(); const file=f.get("file");
    if(!(file instanceof File)||file.size>MAX_FILE) throw new AppError(400,"Valid file required.");
    const requestId=String(f.get("request_id")||"");
    if(requestId) return Response.json(await fulfillDocument(a,requestId,file));
    return Response.json(await saveDocument(a,String(f.get("client_id")||""),file.name,file,String(f.get("checklist_item_id")||"")||undefined));
  } catch(e){return errorResponse(e);}
}
export async function GET(req:Request) {
  try {
    const a=await sessionActor(); const id=new URL(req.url).searchParams.get("id")||"";
    const {document:d,bytes}=await downloadDocument(a,id);
    return new Response(new Uint8Array(bytes),{headers:{"Content-Type":d.mimeType||"application/octet-stream","Content-Disposition":"attachment; filename*=UTF-8''"+encodeURIComponent(d.name),"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
  } catch(e){return errorResponse(e);}
}
