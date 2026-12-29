import { db } from "./db";
import { AppError, type Actor } from "./auth";
import { putFile, removeFile, readFileBytes, validateFile } from "./storage";
import { z } from "zod";
import { id } from "./validation";
const absent=()=>{throw new AppError(404,"Document or client not found.");};
async function audit(a:Actor,action:string,entityId:string) {
  await db.activityLog.create({data:{organizationId:a.organizationId,actorId:a.userId,action,entityId}});
}
export async function saveDocument(a:Actor,clientId:string,name:string,file?:File,itemId?:string) {
  id.parse(clientId); z.string().trim().min(1).max(200).parse(name);
  if(!await db.client.findFirst({where:{id:clientId,organizationId:a.organizationId}})) absent();
  if(itemId&&!await db.checklistItem.findFirst({where:{id:itemId,workflow:{clientId}}})) absent();
  let key:string|undefined, mime:string|undefined, size:number|undefined;
  if(file) { const bytes=Buffer.from(await file.arrayBuffer()); mime=validateFile(name,bytes); size=bytes.length; key=await putFile(bytes); }
  try {
    const d=await db.document.create({data:{clientId,checklistItemId:itemId||undefined,name,storageKey:key,mimeType:mime,size,status:file?"UPLOADED":"REQUESTED"}});
    await audit(a,file?"Document uploaded":"Document requested",d.id);
    const {storageKey,...safe}=d; return safe;
  } catch(e) { if(key) await removeFile(key); throw e; }
}
export async function getDocument(a:Actor,id:string) {
  return await db.document.findFirst({where:{id,client:{organizationId:a.organizationId}}}) ?? absent();
}
export async function downloadDocument(a:Actor,id:string) {
  const d=await getDocument(a,id); if(!d.storageKey) absent();
  return {document:d,bytes:await readFileBytes(d.storageKey!)};
}
export async function fulfillDocument(a:Actor,id:string,file:File) {
  const d=await getDocument(a,id);
  if(d.status!=="REQUESTED" || d.storageKey) throw new AppError(409,"This request already has a file.");
  const bytes=Buffer.from(await file.arrayBuffer());
  const mimeType=validateFile(file.name,bytes);
  const storageKey=await putFile(bytes);
  try {
    const result=await db.document.updateMany({where:{id:d.id,status:"REQUESTED",storageKey:null},data:{storageKey,mimeType,size:bytes.length,status:"UPLOADED",name:file.name.slice(0,200)}});
    if(result.count!==1) throw new AppError(409,"This request already has a file.");
  } catch(e) {await removeFile(storageKey);throw e;}
  await audit(a,"Document uploaded",d.id);
  return {id:d.id,status:"UPLOADED"};
}
export async function deleteDocument(a:Actor,id:string) {
  const d=await getDocument(a,id);
  if(d.storageKey) await removeFile(d.storageKey);
  await db.document.delete({where:{id:d.id}});
  await audit(a,"Document deleted",d.id); return {id};
}
