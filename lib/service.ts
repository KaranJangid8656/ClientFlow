import { db } from "./db";
import { AppError, type Actor } from "./auth";
import { clientInput, workflowInput, taskInput, itemInput, id, date, workflowStatuses, taskStatuses, documentStatuses } from "./validation";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
type Tx = Prisma.TransactionClient;
const missing = () => { throw new AppError(404,"Record not found."); };
async function clientIn(tx: Tx, a: Actor, clientId: string) {
  return await tx.client.findFirst({where:{id:clientId,organizationId:a.organizationId}}) ?? missing();
}
async function memberIn(tx: Tx, a: Actor, memberId?: string) {
  if (memberId && !await tx.organizationMember.findFirst({where:{id:memberId,organizationId:a.organizationId}})) missing();
}
async function log(tx: Tx,a:Actor,action:string,entityId:string) {
  await tx.activityLog.create({data:{organizationId:a.organizationId,actorId:a.userId,action,entityId}});
}
export async function createClient(a:Actor, raw:unknown) {
  const v=clientInput.parse(raw);
  return db.$transaction(async tx=>{
    await memberIn(tx,a,v.assigned_to);
    const c=await tx.client.create({data:{organizationId:a.organizationId,clientName:v.client_name,companyName:v.company_name,email:v.email,phone:v.phone,businessType:v.business_type,managerId:v.assigned_to}});
    await log(tx,a,"Client created",c.id); return c;
  });
}
export async function listClients(a:Actor, raw:unknown={}) {
  const v=z.object({search:z.string().max(200).optional(),status:z.enum(workflowStatuses).optional()}).parse(raw);
  return db.client.findMany({where:{organizationId:a.organizationId,status:v.status,...(v.search?{OR:[{clientName:{contains:v.search,mode:"insensitive"}},{companyName:{contains:v.search,mode:"insensitive"}},{email:{contains:v.search,mode:"insensitive"}}]}:{})},include:{workflows:{include:{checklist:true}},_count:{select:{documents:true,tasks:true}}},orderBy:{createdAt:"desc"}});
}
export async function clientDetails(a:Actor, clientId:string) {
  const client=await db.client.findFirst({where:{id:id.parse(clientId),organizationId:a.organizationId},include:{manager:{include:{user:{select:{name:true}}}},workflows:{include:{checklist:{orderBy:{createdAt:"asc"}}}},documents:true,tasks:true}}) ?? missing();
  const entities=[client.id,...client.workflows.flatMap(w=>[w.id,...w.checklist.map(i=>i.id)]),...client.documents.map(d=>d.id),...client.tasks.map(t=>t.id)];
  const activity=await db.activityLog.findMany({where:{organizationId:a.organizationId,entityId:{in:entities}},orderBy:{createdAt:"desc"}});
  return {...client,activity};
}
export async function updateClient(a:Actor, clientId:string, raw:unknown) {
  const v=clientInput.parse(raw);
  return db.$transaction(async tx=>{
    await clientIn(tx,a,clientId); await memberIn(tx,a,v.assigned_to);
    const c=await tx.client.update({where:{id:clientId},data:{clientName:v.client_name,companyName:v.company_name,email:v.email,phone:v.phone,businessType:v.business_type,managerId:v.assigned_to ?? null}});
    await log(tx,a,"Client updated",c.id); return c;
  });
}
export async function deleteClient(a:Actor, clientId:string) {
  // Storage objects are removed by the API before deleting clients with files.
  return db.$transaction(async tx=>{
    await clientIn(tx,a,clientId);
    if (await tx.document.count({where:{clientId,storageKey:{not:null}}})) throw new AppError(409,"Delete uploaded documents before deleting this client.");
    await tx.client.delete({where:{id:clientId}}); await log(tx,a,"Client deleted",clientId); return {id:clientId};
  });
}
export async function createWorkflow(a:Actor, raw:unknown) {
  const v=workflowInput.parse(raw);
  return db.$transaction(async tx=>{
    await clientIn(tx,a,v.client_id); await memberIn(tx,a,v.assigned_to);
    const w=await tx.onboardingWorkflow.create({data:{clientId:v.client_id,title:v.workflow_title,description:v.description,deadline:new Date(v.deadline),startDate:v.start_date?new Date(v.start_date):undefined,status:v.status,assigneeId:v.assigned_to,checklist:{create:v.checklist_items.map(title=>({title}))}},include:{checklist:true}});
    if(v.status) await tx.client.update({where:{id:v.client_id},data:{status:v.status}});
    await log(tx,a,"Workflow created",w.id); return w;
  });
}
export async function updateWorkflow(a:Actor, workflowId:string, raw:unknown) {
  const v=z.object({title:z.string().min(1).max(200),description:z.string().max(4000),deadline:date,status:z.enum(workflowStatuses),start_date:date.optional(),assigned_to:id.optional()}).parse(raw);
  return db.$transaction(async tx=>{
    const w=await tx.onboardingWorkflow.findFirst({where:{id:workflowId,client:{organizationId:a.organizationId}}}) ?? missing();
    await memberIn(tx,a,v.assigned_to);
    const result=await tx.onboardingWorkflow.update({where:{id:w.id},data:{title:v.title,description:v.description,deadline:new Date(v.deadline),status:v.status,startDate:v.start_date?new Date(v.start_date):undefined,assigneeId:v.assigned_to??null},include:{checklist:true}});
    await tx.client.update({where:{id:w.clientId},data:{status:v.status}});
    await log(tx,a,"Workflow updated",w.id); return result;
  });
}
export async function deleteWorkflow(a:Actor, workflowId:string) {
  return db.$transaction(async tx=>{
    const w=await tx.onboardingWorkflow.findFirst({where:{id:workflowId,client:{organizationId:a.organizationId}}}) ?? missing();
    await tx.onboardingWorkflow.delete({where:{id:w.id}});
    await log(tx,a,"Workflow deleted",w.id); return {id:w.id};
  });
}
export async function addItem(a:Actor, raw:unknown) {
  const v=itemInput.parse(raw);
  return db.$transaction(async tx=>{
    if(!await tx.onboardingWorkflow.findFirst({where:{id:v.workflow_id,client:{organizationId:a.organizationId}}})) missing();
    const item=await tx.checklistItem.create({data:{workflowId:v.workflow_id,title:v.title,description:v.description,dueDate:v.due_date?new Date(v.due_date):undefined}});
    await log(tx,a,"Checklist item added",item.id); return item;
  });
}
export async function updateItem(a:Actor, itemId:string, status:unknown) {
  const s=z.enum(taskStatuses).parse(status);
  return db.$transaction(async tx=>{
    const i=await tx.checklistItem.findFirst({where:{id:itemId,workflow:{client:{organizationId:a.organizationId}}}}) ?? missing();
    const r=await tx.checklistItem.update({where:{id:i.id},data:{status:s}});
    await log(tx,a,"Checklist item updated",i.id); return r;
  });
}
export async function createTask(a:Actor, raw:unknown) {
  const v=taskInput.parse(raw);
  return db.$transaction(async tx=>{
    await clientIn(tx,a,v.client_id); await memberIn(tx,a,v.assigned_to);
    const t=await tx.task.create({data:{clientId:v.client_id,title:v.title,description:v.description,dueDate:new Date(v.due_date),assigneeId:v.assigned_to}});
    await log(tx,a,"Task created",t.id); return t;
  });
}
export async function updateTask(a:Actor, taskId:string, status:unknown) {
  const s=z.enum(taskStatuses).parse(status);
  return db.$transaction(async tx=>{
    const t=await tx.task.findFirst({where:{id:taskId,client:{organizationId:a.organizationId}}}) ?? missing();
    const r=await tx.task.update({where:{id:t.id},data:{status:s}});
    await log(tx,a,"Task updated",t.id); return r;
  });
}
export async function listDocuments(a:Actor, clientId:string, status?:unknown) {
  await clientIn(db,a,id.parse(clientId));
  const s=z.enum(documentStatuses).optional().parse(status);
  return db.document.findMany({where:{clientId,status:s},select:{id:true,clientId:true,checklistItemId:true,name:true,mimeType:true,size:true,status:true,createdAt:true,updatedAt:true},orderBy:{createdAt:"desc"}});
}
export async function updateDocument(a:Actor, documentId:string, status:unknown) {
  const s=z.enum(documentStatuses).parse(status);
  return db.$transaction(async tx=>{
    const d=await tx.document.findFirst({where:{id:documentId,client:{organizationId:a.organizationId}}}) ?? missing();
    if(s==="REQUESTED" && d.storageKey) throw new AppError(400,"An uploaded document cannot return to requested.");
    if(s!=="REQUESTED" && !d.storageKey) throw new AppError(400,"Upload a file before reviewing it.");
    const r=await tx.document.update({where:{id:d.id},data:{status:s}});
    await log(tx,a,"Document status updated",d.id); return {id:r.id,status:r.status};
  });
}
export async function onboardingStatus(a:Actor, clientId:string) {
  const c=await clientDetails(a,clientId);
  const items=c.workflows.flatMap(w=>w.checklist);
  const completed=items.filter(i=>i.status==="COMPLETED").length;
  return {clientId:c.id,status:c.status,progress:items.length?Math.round(completed/items.length*100):0,completedChecklistItems:completed,totalChecklistItems:items.length,workflows:c.workflows,completedTasks:c.tasks.filter(t=>t.status==="COMPLETED"),pendingDocuments:c.documents.filter(d=>d.status!=="APPROVED").map(({storageKey,...d})=>d),overdueTasks:c.tasks.filter(t=>t.status!=="COMPLETED"&&t.dueDate<new Date()),overdueChecklistItems:items.filter(i=>i.status!=="COMPLETED"&&i.dueDate&&i.dueDate<new Date())};
}
export async function summary(a:Actor) {
  const scope={organizationId:a.organizationId};
  const [clients,active,completed,pending,overdue,activity,workflows]=await Promise.all([
    db.client.count({where:scope}),db.onboardingWorkflow.count({where:{client:scope,status:{notIn:["NOT_STARTED","COMPLETED"]}}}),
    db.onboardingWorkflow.count({where:{client:scope,status:"COMPLETED"}}),db.document.count({where:{client:scope,status:{not:"APPROVED"}}}),
    db.task.count({where:{client:scope,status:{not:"COMPLETED"},dueDate:{lt:new Date()}}}),
    db.activityLog.findMany({where:scope,orderBy:{createdAt:"desc"},take:12}),
    db.onboardingWorkflow.findMany({where:{client:scope},include:{client:true,checklist:true},orderBy:{updatedAt:"desc"},take:8})
  ]);
  return {clients,active,completed,pending,overdue,activity,workflows};
}
export async function workspaceData(a:Actor) {
  const scope={organizationId:a.organizationId};
  const [clients,workflows,documents,tasks,activity,members,org]=await Promise.all([
    listClients(a),
    db.onboardingWorkflow.findMany({where:{client:scope},include:{client:true,checklist:true},orderBy:{updatedAt:"desc"}}),
    db.document.findMany({where:{client:scope},select:{id:true,clientId:true,checklistItemId:true,name:true,mimeType:true,size:true,status:true,createdAt:true,updatedAt:true},orderBy:{createdAt:"desc"}}),
    db.task.findMany({where:{client:scope},include:{client:true},orderBy:{dueDate:"asc"}}),
    db.activityLog.findMany({where:scope,orderBy:{createdAt:"desc"},take:100}),
    db.organizationMember.findMany({where:scope,include:{user:{select:{name:true,email:true}}}}),
    db.organization.findUnique({where:{id:a.organizationId}})
  ]);
  return {clients,workflows,documents,tasks,activity,members,org,summary:await summary(a),actor:a};
}
