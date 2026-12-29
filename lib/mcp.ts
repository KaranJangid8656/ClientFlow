import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import * as s from "./service";
import { type Actor, AppError } from "./auth";
import { clientInput, workflowInput, taskInput, itemInput, id, workflowStatuses, taskStatuses, documentStatuses } from "./validation";
export function makeMcp(a:Actor) {
  const server=new McpServer({name:"ClientFlow",version:"1.0.0"});
  function tool<T extends z.ZodRawShape>(name:string,description:string,schema:z.ZodObject<T>,fn:(v:z.infer<z.ZodObject<T>>)=>Promise<unknown>, readOnly=false) {
    server.registerTool(name,{description,inputSchema:schema as any,annotations:{readOnlyHint:readOnly}},async (v:any)=>{
      try {
        const result=await fn(v as z.infer<z.ZodObject<T>>);
        return {content:[{type:"text" as const,text:JSON.stringify(result)}],structuredContent:{data:JSON.parse(JSON.stringify(result))}};
      } catch(e) {
        const message=e instanceof AppError?e.message:e instanceof z.ZodError?"Invalid input": "Operation failed.";
        if(!(e instanceof AppError)&&!(e instanceof z.ZodError)) console.error(e);
        return {isError:true,content:[{type:"text" as const,text:message}]};
      }
    });
  }
  tool("create_client","Create a client in the connected organization.",clientInput,v=>s.createClient(a,v));
  tool("list_clients","Search clients by name, company or email and optionally filter by status.",z.object({search:z.string().max(200).optional(),status:z.enum(workflowStatuses).optional()}),v=>s.listClients(a,v),true);
  tool("get_client_details","Get a client and its workflows, tasks and documents.",z.object({client_id:id}),async v=>{
    const c=await s.clientDetails(a,v.client_id);
    return {...c,documents:c.documents.map(({storageKey,...d})=>d)};
  },true);
  tool("create_onboarding","Create a workflow and its checklist for a client. Supply the checklist titles in checklist_items.",workflowInput,v=>s.createWorkflow(a,v));
  tool("add_checklist_item","Add a checklist item to a workflow.",itemInput,v=>s.addItem(a,v));
  tool("update_checklist_item","Update a checklist item status.",z.object({checklist_item_id:id,status:z.enum(taskStatuses)}),v=>s.updateItem(a,v.checklist_item_id,v.status));
  tool("create_task","Create a task for a client. assigned_to is an organization membership ID.",taskInput,v=>s.createTask(a,v));
  tool("update_task","Update a task status.",z.object({task_id:id,status:z.enum(taskStatuses)}),v=>s.updateTask(a,v.task_id,v.status));
  tool("get_onboarding_status","Get progress, completed tasks, pending documents and overdue items.",z.object({client_id:id}),v=>s.onboardingStatus(a,v.client_id),true);
  tool("list_documents","List document metadata for a client.",z.object({client_id:id,document_status:z.enum(documentStatuses).optional()}),v=>s.listDocuments(a,v.client_id,v.document_status),true);
  tool("update_document_status","Update a document verification status.",z.object({document_id:id,status:z.enum(documentStatuses)}),v=>s.updateDocument(a,v.document_id,v.status));
  tool("get_dashboard_summary","Get organization dashboard statistics.",z.object({}),()=>s.summary(a),true);
  return server;
}
