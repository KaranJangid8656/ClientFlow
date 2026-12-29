import test from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
const base=process.env.TEST_URL||"http://localhost:3100";
async function post(path:string,body:unknown,cookie="") {
  const r=await fetch(base+path,{method:"POST",headers:{"content-type":"application/json",...(cookie?{cookie}:{})},body:JSON.stringify(body)});
  return {r,json:await r.json() as any};
}
async function register() {
  const email="test-"+crypto.randomUUID()+"@example.com";
  const {r,json}=await post("/api/auth",{action:"register",name:"Test Owner",organization:"Test Firm",email,password:"test-password-12345"});
  assert.equal(r.status,200,JSON.stringify(json));
  return r.headers.get("set-cookie")!.split(";")[0];
}
test("authenticated MCP and workspace operations persist and isolate records",async()=>{
  const cookie=await register(),other=await register();
  const action=async(action:string,id:string,data:unknown,session=cookie)=>{
    const result=await post("/api/workspace",{action,id,data},session);
    assert.equal(result.r.status,200,JSON.stringify(result.json));return result.json;
  };
  const token=await action("token.create","new","Integration test");
  const client=new Client({name:"clientflow-test",version:"1.0.0"});
  await client.connect(new StreamableHTTPClientTransport(new URL(base+"/api/mcp"),{requestInit:{headers:{Authorization:"Bearer "+token.token}}}));
  try {
    const tools=await client.listTools();assert.equal(tools.tools.length,12);
    const call=async(name:string,args:Record<string,unknown>)=>{
      const result=await client.callTool({name,arguments:args});
      assert.ok(!result.isError,JSON.stringify(result));
      return (result.structuredContent as {data:any}).data;
    };
    const c=await call("create_client",{client_name:"ABC Contact",company_name:"ABC Technologies",email:"abc@example.com",phone:"123456789",business_type:"Technology"});
    const w=await call("create_onboarding",{client_id:c.id,workflow_title:"New Business Onboarding",description:"",deadline:"2027-01-10",checklist_items:["Company registration certificate","PAN card","GST registration certificate","Bank statements","Financial statements"]});
    assert.equal(w.checklist.length,5);
    assert.equal((await call("list_clients",{search:"ABC"})).length,1);
    await call("add_checklist_item",{workflow_id:w.id,title:"Review",description:""});
    await call("update_checklist_item",{checklist_item_id:w.checklist[0].id,status:"COMPLETED"});
    const t=await call("create_task",{client_id:c.id,title:"Review files",description:"",due_date:"2027-01-10"});
    await call("update_task",{task_id:t.id,status:"COMPLETED"});
    assert.equal((await call("list_documents",{client_id:c.id})).length,0);
    const d=await action("document.request","new",{client_id:c.id,name:"Registration"});
    await call("update_document_status",{document_id:d.id,status:"REQUESTED"});
    const form=new FormData();
    form.set("request_id",d.id);
    form.set("file",new File(["%PDF-1.4\nDemo document"],"registration.pdf",{type:"application/pdf"}));
    const uploaded=await fetch(base+"/api/files",{method:"POST",headers:{cookie},body:form});
    assert.equal(uploaded.status,200,await uploaded.text());
    const downloaded=await fetch(base+"/api/files?id="+d.id,{headers:{cookie}});
    assert.equal(downloaded.status,200);
    assert.match(await downloaded.text(),/%PDF-1.4/);
    await call("update_document_status",{document_id:d.id,status:"APPROVED"});
    const status=await call("get_onboarding_status",{client_id:c.id});assert.equal(status.completedChecklistItems,1);
    assert.equal((await call("get_client_details",{client_id:c.id})).companyName,"ABC Technologies");
    assert.equal((await call("get_dashboard_summary",{})).clients,1);
    await action("item.update",w.checklist[1].id,"COMPLETED");
    assert.equal((await call("get_onboarding_status",{client_id:c.id})).completedChecklistItems,2);
    const member=await action("member.create","new",{name:"Team Member",email:"member-"+crypto.randomUUID()+"@example.com",password:"test-password-12345"});
    await action("task.create","new",{client_id:c.id,title:"Assigned review",description:"",due_date:"2027-01-10",assigned_to:member.id});
    await action("workflow.update",w.id,{title:"Updated onboarding",description:"Review",deadline:"2027-01-10",status:"IN_PROGRESS"});
    await action("client.update",c.id,{client_name:"Updated contact",company_name:"ABC Technologies",email:"abc@example.com",phone:"123456789",business_type:"Technology"});
    await action("document.delete",d.id,null);
    const otherData=await fetch(base+"/api/workspace",{headers:{cookie:other}}).then(r=>r.json()) as any;
    assert.equal(otherData.clients.length,0);
    const denied=await post("/api/workspace",{action:"item.update",id:w.checklist[0].id,data:"PENDING"},other);
    assert.equal(denied.r.status,404);
    const bad=await fetch(base+"/api/mcp",{method:"POST",headers:{"content-type":"application/json"},body:"{}"});
    assert.equal(bad.status,401);
    await action("token.delete",token.id,null);
  } finally {await client.close();}
});
