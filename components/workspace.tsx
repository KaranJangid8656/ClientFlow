"use client";
import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { LayoutDashboard, UsersRound, Workflow, Files, ListTodo, History, Settings2, Layers3, ChevronDown, ChevronRight, Plus, Search, ArrowUpRight, ArrowRight, CircleCheck, Clock3, FileClock, BriefcaseBusiness, PanelLeft, X, LogOut, KeyRound, Upload, Download, Pencil, Trash2, ShieldCheck, Activity, Check, CalendarDays } from "lucide-react";
import { Dialog } from "./ui/dialog";
import { Button } from "./ui/button";
import { workflowStatuses, taskStatuses, documentStatuses } from "@/lib/validation";
type Row = {id:string;[key:string]:any};
type Data = {clients:Row[];workflows:Row[];documents:Row[];tasks:Row[];activity:Row[];members:Row[];org:Row;actor:{userId:string;organizationId:string};summary:{clients:number;active:number;completed:number;pending:number;overdue:number;activity:Row[];workflows:Row[]}};
type Field={key:string;label:string;type?:"text"|"email"|"password"|"date"|"select"|"area"|"file";options?:{value:string;label:string}[];required?:boolean;placeholder?:string};
type FormSpec={title:string;action:string;id?:string;fields:Field[];values?:Record<string,string>;transform?:(v:Record<string,string>)=>unknown};
const nav=[
  ["dashboard","Dashboard",LayoutDashboard],["clients","Clients",UsersRound],["onboarding","Onboarding",Workflow],["documents","Documents",Files],["tasks","Tasks",ListTodo],["activity","Activity",History],["settings","Settings",Settings2]
] as const;
const label=(s:string)=>s.toLowerCase().replaceAll("_"," ").replace(/\b\w/g,c=>c.toUpperCase());
const day=(s?:string)=>s?new Date(s).toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"}):"—";
const inputDay=(s?:string)=>s?s.slice(0,10):"";
const progress=(w:Row)=>w.checklist?.length?Math.round(w.checklist.filter((i:Row)=>i.status==="COMPLETED").length/w.checklist.length*100):w.status==="COMPLETED"?100:0;
const opts=(list:readonly string[])=>list.map(v=>({value:v,label:label(v)}));
function Badge({status}:{status:string}) {
  return <span className={"badge s-"+status.toLowerCase()}><i/>{label(status)}</span>;
}
function Bar({value}:{value:number}) {return <div className="progress-cell"><div className="track"><span style={{width:value+"%"}}/></div><b>{value}%</b></div>;}
function DynamicForm({spec,onSave,onClose}:{spec:FormSpec;onSave:(v:any)=>Promise<void>;onClose:()=>void}) {
  const shape=Object.fromEntries(spec.fields.filter(f=>f.type!=="file").map(f=>[f.key,f.required?z.string().trim().min(1,f.label+" is required"):z.string().optional()]));
  const {register,handleSubmit,formState:{errors,isSubmitting}}=useForm<Record<string,string>>({resolver:zodResolver(z.object(shape)) as any,defaultValues:spec.values||{}});
  const [file,setFile]=useState<File|null>(null),[error,setError]=useState("");
  async function submit(v:Record<string,string>) {
    try {setError("");if(spec.action==="file.upload"){if(!file) throw new Error("Choose a file.");const form=new FormData();form.set("file",file);form.set("client_id",v.client_id||"");if(spec.id) form.set("request_id",spec.id);if(v.checklist_item_id) form.set("checklist_item_id",v.checklist_item_id);await onSave(form);}else await onSave(spec.transform?spec.transform(v):v);}
    catch(e){setError(e instanceof Error?e.message:"Unable to save.");}
  }
  return <Dialog title={spec.title} onClose={onClose}><form className="modal-form" onSubmit={handleSubmit(submit)}>
    {spec.fields.map(f=><label key={f.key}>{f.label}{f.required&&<em> *</em>}
      {f.type==="select"?<select {...register(f.key)}><option value="">{f.required?"Select…":"Unassigned / none"}</option>{f.options?.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>:
      f.type==="area"?<textarea rows={3} placeholder={f.placeholder} {...register(f.key)}/>:
      f.type==="file"?<input type="file" accept=".pdf,.png,.jpg,.jpeg,.docx,.xlsx" onChange={e=>setFile(e.target.files?.[0]||null)} required/>:
      <input type={f.type||"text"} placeholder={f.placeholder} {...register(f.key)}/>}
      {errors[f.key]&&<span className="field-error">{String(errors[f.key]?.message)}</span>}
    </label>)}
    {error&&<div className="error-box">{error}</div>}
    <footer><Button type="button" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={isSubmitting}>{isSubmitting?"Saving…":"Save changes"}</Button></footer>
  </form></Dialog>;
}
export function Workspace({section,initial}:{section:string;initial:Data}) {
  const [data,setData]=useState(initial),[form,setForm]=useState<FormSpec|null>(null),[confirm,setConfirm]=useState<{action:string;id:string;name:string}|null>(null);
  const [detail,setDetail]=useState<string|null>(null),[toast,setToast]=useState(""),[error,setError]=useState(""),[search,setSearch]=useState(""),[filter,setFilter]=useState(""),[mobile,setMobile]=useState(false);
  const [token,setToken]=useState(""),[tokens,setTokens]=useState<Row[]>([]),[busy,setBusy]=useState(false);
  const [clientFilter,setClientFilter]=useState("");
  useEffect(()=>{setSearch("");setFilter("");setClientFilter("");},[section]);
  const refresh=useCallback(async()=>{const r=await fetch("/api/workspace",{cache:"no-store"});if(r.status===401){window.location.href="/login";return;}const j=await r.json();if(!r.ok)throw new Error(j.error);setData(j);},[]);
  useEffect(()=>{
    const timer=setInterval(()=>{if(document.visibilityState==="visible") void refresh().catch(()=>{});},15000);
    return ()=>clearInterval(timer);
  },[refresh]);
  useEffect(()=>{if(section==="settings") fetch("/api/tokens").then(r=>r.json()).then(j=>setTokens(Array.isArray(j)?j:[])).catch(()=>setError("Could not load tokens."));},[section,toast]);
  useEffect(()=>{if(toast){const t=setTimeout(()=>setToast(""),3500);return ()=>clearTimeout(t);}},[toast]);
  async function mutate(action:string,id:string,v:unknown) {
    const r=await fetch(action==="file.upload"?"/api/files":"/api/workspace",{method:"POST",headers:action==="file.upload"?undefined:{"Content-Type":"application/json"},body:action==="file.upload"?v as FormData:JSON.stringify({action,id:id||"new",data:v})});
    const j=await r.json(); if(!r.ok)throw new Error(j.error||"Operation failed.");
    await refresh(); setToast("Changes saved");return j;
  }
  async function quick(action:string,id:string,v:unknown){try{setError("");await mutate(action,id,v);}catch(e){setError(e instanceof Error?e.message:"Operation failed.");}}
  async function save(v:unknown) {if(!form)return;const result=await mutate(form.action,form.id||"",v);if(form.action==="token.create")setToken(result.token);setForm(null);}
  const clientOptions=data.clients.map(c=>({value:c.id,label:c.companyName}));
  const memberOptions=data.members.map(m=>({value:m.id,label:m.user.name}));
  const clientField:Field={key:"client_id",label:"Client",type:"select",options:clientOptions,required:true};
  const assignee:Field={key:"assigned_to",label:"Assigned to",type:"select",options:memberOptions};
  const clientFields:Field[]=[{key:"client_name",label:"Client contact",required:true},{key:"company_name",label:"Company name",required:true},{key:"email",label:"Email",type:"email",required:true},{key:"phone",label:"Phone"},{key:"business_type",label:"Business type",required:true},assignee];
  function clientForm(c?:Row){setForm({title:c?"Edit client":"New client",action:c?"client.update":"client.create",id:c?.id,fields:clientFields,values:c?{client_name:c.clientName,company_name:c.companyName,email:c.email,phone:c.phone,business_type:c.businessType,assigned_to:c.managerId||""}:{assigned_to:data.members.find(m=>m.userId===data.actor.userId)?.id||""},transform:v=>({...v,assigned_to:v.assigned_to||undefined})});}
  function workflowForm(w?:Row,clientId?:string){
    const fields:Field[]=w?[{key:"title",label:"Workflow title",required:true},{key:"description",label:"Description",type:"area"},{key:"start_date",label:"Start date",type:"date"},{key:"deadline",label:"Deadline",type:"date",required:true},{key:"status",label:"Status",type:"select",options:opts(workflowStatuses),required:true},assignee]:[clientField,{key:"workflow_title",label:"Workflow title",required:true},{key:"description",label:"Description",type:"area"},{key:"start_date",label:"Start date",type:"date"},{key:"deadline",label:"Deadline",type:"date",required:true},assignee,{key:"checklist",label:"Checklist items, one per line",type:"area"}];
    setForm({title:w?"Edit workflow":"New onboarding",action:w?"workflow.update":"workflow.create",id:w?.id,fields,values:w?{title:w.title,description:w.description,start_date:inputDay(w.startDate),deadline:inputDay(w.deadline),status:w.status,assigned_to:w.assigneeId||""}:{client_id:clientId||"",start_date:new Date().toISOString().slice(0,10)},transform:v=>w?{...v,assigned_to:v.assigned_to||undefined,start_date:v.start_date||undefined}:{...v,assigned_to:v.assigned_to||undefined,start_date:v.start_date||undefined,checklist_items:(v.checklist||"").split("\n").map(x=>x.trim()).filter(Boolean)}});
  }
  function itemForm(w:Row){setForm({title:"Add checklist item",action:"item.create",fields:[{key:"title",label:"Item title",required:true},{key:"description",label:"Description",type:"area"},{key:"due_date",label:"Due date",type:"date"}],transform:v=>({...v,workflow_id:w.id,due_date:v.due_date||undefined})});}
  function taskForm(){setForm({title:"New task",action:"task.create",fields:[clientField,{key:"title",label:"Task title",required:true},{key:"description",label:"Description",type:"area"},{key:"due_date",label:"Due date",type:"date",required:true},assignee],transform:v=>({...v,assigned_to:v.assigned_to||undefined})});}
  function documentForm(upload:boolean){setForm({title:upload?"Upload document":"Request document",action:upload?"file.upload":"document.request",fields:[clientField,...(upload?[{key:"file",label:"File (up to 10 MB)",type:"file" as const,required:true}]:[{key:"name",label:"Document name",required:true}]),{key:"checklist_item_id",label:"Checklist item",type:"select",options:data.workflows.flatMap(w=>w.checklist.map((i:Row)=>({value:i.id,label:w.client.companyName+" · "+i.title})))}],transform:v=>({...v,checklist_item_id:v.checklist_item_id||undefined})});}
  function deleteAsk(action:string,r:Row,name:string){setConfirm({action,id:r.id,name});}
  const title=nav.find(n=>n[0]===section)?.[1]||"Dashboard";
  const cName=(id:string)=>data.clients.find(c=>c.id===id)?.companyName||"Client";
  const memberName=data.members.find(m=>m.userId===data.actor.userId)?.user.name||"Team member";
  const filtered=(rows:Row[],text:(r:Row)=>string)=>rows.filter(r=>(!search||text(r).toLowerCase().includes(search.toLowerCase()))&&(!filter||r.status===filter)&&(!clientFilter||r.clientId===clientFilter));
  async function logout(){await fetch("/api/auth",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"logout"})});window.location.href="/login";}
  const metricItems=[
    ["Total clients",data.summary.clients,UsersRound,"All client accounts","blue"],
    ["Active onboardings",data.summary.active,Workflow,"Currently in progress","violet"],
    ["Completed",data.summary.completed,CircleCheck,"Finished workflows","green"],
    ["Pending documents",data.summary.pending,FileClock,"Awaiting approval","amber"],
    ["Overdue tasks",data.summary.overdue,Clock3,"Past due date","rose"]
  ] as const;
  const workflowTable=(rows:Row[],compact=false)=><div className="table-wrap"><table><thead><tr><th>Workflow / Client</th><th>Status</th><th>Progress</th><th>Deadline</th>{!compact&&<th/>}</tr></thead><tbody>
    {rows.map(w=><tr key={w.id}><td><button className="row-link" onClick={()=>setDetail(w.clientId)}><span className="mini-icon"><Workflow size={17}/></span><span><strong>{w.title}</strong><small>{w.client?.companyName||cName(w.clientId)}</small></span></button></td><td><Badge status={w.status}/></td><td><Bar value={progress(w)}/></td><td className="muted nowrap">{day(w.deadline)}</td>
      {!compact&&<td><div className="actions"><button className="icon-button" title="Edit workflow" onClick={()=>workflowForm(w)}><Pencil size={16}/></button><button className="icon-button" title="Delete workflow" onClick={()=>deleteAsk("workflow.delete",w,w.title)}><Trash2 size={16}/></button></div></td>}</tr>)}
  </tbody></table>{!rows.length&&<Empty text="No workflows yet."/>}</div>;
  const activityList=(rows:Row[],compact=false)=><div className={compact?"activity-list compact":"activity-list"}>{rows.length?rows.map((r,i)=><div className="activity-item" key={r.id}><span className={"activity-dot tone-"+(i%4)}><Activity size={15}/></span><div><strong>{r.action}</strong><small>{day(r.createdAt)} · {new Date(r.createdAt).toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"})}</small></div></div>):<Empty text="Activity will appear here as your team works."/>}</div>;
  const current=data.clients.find(c=>c.id===detail);
  const addAction=section==="clients"?()=>clientForm():section==="onboarding"?()=>workflowForm():section==="tasks"?taskForm:section==="documents"?()=>documentForm(true):null;
  return <div className="app-shell">
    <aside className={"sidebar "+(mobile?"open":"")}>
      <div className="brand"><span className="brand-mark"><Layers3 size={23}/></span>ClientFlow<button className="mobile-close icon-button" onClick={()=>setMobile(false)}><X size={18}/></button></div>
      <div className="workspace-label">WORKSPACE</div>
      <div className="workspace-card"><span className="org-icon"><BriefcaseBusiness size={19}/></span><span><strong>{data.org.name}</strong><small>Organization workspace</small></span></div>
      <div className="workspace-label nav-label">NAVIGATION</div>
      <nav>{nav.map(([key,name,Icon])=><Link key={key} href={"/workspace/"+key} onClick={()=>setMobile(false)} className={section===key?"nav-active":""}><Icon size={19} strokeWidth={1.8}/>{name}{section===key&&<span className="active-dot"/>}</Link>)}</nav>
      <div className="sidebar-bottom"><div className="profile"><span className="avatar">{memberName.slice(0,2).toUpperCase()}</span><span><strong>{memberName}</strong><small>Workspace member</small></span><button className="icon-button" title="Sign out" onClick={logout}><LogOut size={17}/></button></div></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div className="crumb"><button className="icon-button menu-toggle" onClick={()=>setMobile(true)}><PanelLeft size={20}/></button><span>Workspace</span><ChevronRight size={15}/><strong>{title}</strong></div><span className="secure-pill"><ShieldCheck size={15}/> Secure workspace</span></header>
      <div className="content">
        <div className="page-heading"><div><div className="eyebrow">CLIENT OPERATIONS</div><h1>{title}</h1><p>{({dashboard:"Your client onboarding workspace at a glance.",clients:"Manage client profiles and account ownership.",onboarding:"Track workflows, deadlines and checklists.",documents:"Collect and verify client documents.",tasks:"Manage assignments and upcoming deadlines.",activity:"A chronological record of workspace changes.",settings:"Manage your workspace connection to Claude."} as Record<string,string>)[section]}</p></div>
          {addAction&&<Button variant="primary" onClick={addAction}><Plus size={17}/>{section==="clients"?"New client":section==="onboarding"?"New onboarding":section==="tasks"?"New task":"Upload document"}</Button>}
          {section==="dashboard"&&<Button variant="primary" onClick={()=>clientForm()}><Plus size={17}/> New client</Button>}
        </div>
        {error&&<div className="error-box dismiss" onClick={()=>setError("")}>{error}<X size={16}/></div>}
        {section==="dashboard"&&<>
          <section className="overview-banner"><div className="banner-copy"><span className="banner-kicker"><span/> WORKSPACE OVERVIEW</span><h2>Client onboarding overview</h2><p>Monitor your pipeline, documents and team activity in one place.</p></div>
            <div className="banner-art" aria-hidden="true"><div className="art-sheet back"/><div className="art-sheet front"><i/><i/><i/></div><span className="art-check"><Check size={22}/></span></div>
          </section>
          <div className="section-label"><h2>Workspace metrics</h2><span>Live overview</span></div>
          <div className="metrics">{metricItems.map(([name,value,Icon,sub,color])=><div className="metric-card" key={name}><span className={"metric-icon "+color}><Icon size={19}/></span><span className="metric-label">{name}</span><strong>{value}</strong><small>{sub}</small></div>)}</div>
          <div className="dashboard-grid"><section className="panel"><div className="panel-heading"><div><h2>Recent workflows</h2><p>Latest onboarding activity</p></div><Link className="text-link" href="/workspace/onboarding">View all <ArrowRight size={15}/></Link></div>{workflowTable(data.summary.workflows,true)}</section>
          <section className="panel"><div className="panel-heading"><div><h2>Recent activity</h2><p>Workspace updates</p></div><Link className="text-link" href="/workspace/activity" aria-label="View activity"><ArrowUpRight size={17}/></Link></div>{activityList(data.activity.slice(0,5),true)}</section></div>
        </>}
        {["clients","onboarding","documents","tasks"].includes(section)&&<section className="panel list-panel">
          <div className="toolbar"><div className="search"><Search size={17}/><input placeholder={"Search "+title.toLowerCase()+"…"} value={search} onChange={e=>setSearch(e.target.value)}/></div>
          {section!=="clients"&&<select aria-label="Filter by client" value={clientFilter} onChange={e=>setClientFilter(e.target.value)}><option value="">All clients</option>{clientOptions.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>}
          {section!=="clients"&&<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="">All statuses</option>{opts(section==="onboarding"?workflowStatuses:section==="documents"?documentStatuses:taskStatuses).map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>}
          {section==="documents"&&<Button onClick={()=>documentForm(false)}><Plus size={16}/> Request document</Button>}</div>
          {section==="clients"&&<div className="table-wrap"><table><thead><tr><th>Client / Company</th><th>Business type</th><th>Status</th><th>Created</th><th/></tr></thead><tbody>{filtered(data.clients,c=>c.clientName+" "+c.companyName+" "+c.email).map(c=><tr key={c.id}><td><button className="row-link" onClick={()=>setDetail(c.id)}><span className="mini-icon"><UsersRound size={17}/></span><span><strong>{c.companyName}</strong><small>{c.email}</small></span></button></td><td>{c.businessType}</td><td><Badge status={c.status}/></td><td className="muted">{day(c.createdAt)}</td><td><div className="actions"><button className="icon-button" title="Edit client" onClick={()=>clientForm(c)}><Pencil size={16}/></button><button className="icon-button" title="Delete client" onClick={()=>deleteAsk("client.delete",c,c.companyName)}><Trash2 size={16}/></button></div></td></tr>)}</tbody></table>{!filtered(data.clients,c=>c.companyName+" "+c.email).length&&<Empty text="No matching clients."/>}</div>}
          {section==="onboarding"&&workflowTable(filtered(data.workflows,w=>w.title+" "+w.client.companyName))}
          {section==="tasks"&&<div className="table-wrap"><table><thead><tr><th>Task</th><th>Client</th><th>Due date</th><th>Status</th></tr></thead><tbody>{filtered(data.tasks,t=>t.title+" "+cName(t.clientId)).map(t=><tr key={t.id}><td><strong>{t.title}</strong><small className="cell-sub">{t.description}</small></td><td>{cName(t.clientId)}</td><td className={t.status!=="COMPLETED"&&new Date(t.dueDate)<new Date()?"overdue":""}>{day(t.dueDate)}</td><td><StatusSelect value={t.status} options={taskStatuses} onChange={v=>quick("task.update",t.id,v)}/></td></tr>)}</tbody></table>{!filtered(data.tasks,t=>t.title+" "+cName(t.clientId)).length&&<Empty text="No matching tasks."/>}</div>}
          {section==="documents"&&<div className="table-wrap"><table><thead><tr><th>Document</th><th>Client</th><th>Added</th><th>Status</th><th/></tr></thead><tbody>{filtered(data.documents,d=>d.name+" "+cName(d.clientId)).map(d=><tr key={d.id}><td><strong>{d.name}</strong></td><td>{cName(d.clientId)}</td><td>{day(d.createdAt)}</td><td><StatusSelect value={d.status} options={documentStatuses} onChange={v=>quick("document.update",d.id,v)}/></td><td><div className="actions">{d.status==="REQUESTED"&&<button className="icon-button" title="Upload requested document" onClick={()=>setForm({title:"Upload requested document",action:"file.upload",id:d.id,fields:[{key:"file",label:"File (up to 10 MB)",type:"file",required:true}]})}><Upload size={16}/></button>}{d.status!=="REQUESTED"&&<a className="icon-button" title="Download" href={"/api/files?id="+d.id}><Download size={16}/></a>}<button className="icon-button" title="Delete document" onClick={()=>deleteAsk("document.delete",d,d.name)}><Trash2 size={16}/></button></div></td></tr>)}</tbody></table>{!filtered(data.documents,d=>d.name+" "+cName(d.clientId)).length&&<Empty text="No matching documents."/>}</div>}
        </section>}
        {section==="activity"&&<section className="panel"><div className="panel-heading"><h2>Activity history</h2></div>{activityList(data.activity)}</section>}
        {section==="settings"&&<section className="panel settings-panel"><div className="panel-heading"><div><h2>MCP access tokens</h2><p>Connect a compatible Claude client to this workspace.</p></div><Button variant="primary" onClick={()=>setForm({title:"Create access token",action:"token.create",fields:[{key:"name",label:"Token name",required:true}],transform:v=>v.name})}><KeyRound size={16}/> Create token</Button></div>
          <div className="settings-body"><p>Endpoint</p><code>{typeof window!=="undefined"?window.location.origin:""}/api/mcp</code><p>Tokens grant access to this organization. Copy a new token immediately. It is shown once.</p>
          {tokens.map(t=><div className="token-row" key={t.id}><span><strong>{t.name}</strong><small>{day(t.createdAt)}</small></span><Button variant="danger" onClick={()=>setConfirm({action:"token.delete",id:t.id,name:t.name})}>Revoke</Button></div>)}</div></section>}
        {section==="settings"&&<section className="panel settings-panel"><div className="panel-heading"><div><h2>Team members</h2><p>Manage account assignments within your organization.</p></div>
          {data.members.some(m=>m.userId===data.actor.userId&&m.role==="OWNER")&&<Button onClick={()=>setForm({title:"Add team member",action:"member.create",fields:[{key:"name",label:"Full name",required:true},{key:"email",label:"Email",type:"email",required:true},{key:"password",label:"Initial password (12 characters minimum)",type:"password",required:true}]})}><Plus size={16}/> Add member</Button>}</div>
          <div className="settings-body">{data.members.map(m=><div className="token-row" key={m.id}><span><strong>{m.user.name}</strong><small>{m.user.email}</small></span><Badge status={m.role}/></div>)}</div></section>}
      </div>
    </main>
    {form&&<DynamicForm key={form.action+(form.id||"")} spec={form} onSave={save} onClose={()=>setForm(null)}/>}
    {confirm&&<Dialog title="Confirm deletion" onClose={()=>setConfirm(null)}><div className="modal-form"><p>Delete or revoke <strong>{confirm.name}</strong>? This action cannot be undone.</p><footer><Button onClick={()=>setConfirm(null)}>Cancel</Button><Button variant="danger" disabled={busy} onClick={async()=>{setBusy(true);try{await mutate(confirm.action,confirm.id,null);setConfirm(null);setDetail(null);}catch(e){setError(e instanceof Error?e.message:"Unable to delete.");setConfirm(null);}finally{setBusy(false);}}}>Confirm</Button></footer></div></Dialog>}
    {current&&!form&&!confirm&&<Dialog title={current.companyName} onClose={()=>setDetail(null)}><div className="detail-body"><div className="detail-meta"><Badge status={current.status}/><Button onClick={()=>clientForm(current)}><Pencil size={15}/> Edit client</Button></div><p>{current.clientName} · {current.email}<br/>{current.phone||"No phone"} · {current.businessType}</p>
      <div className="detail-heading"><h3>Onboarding workflows</h3><Button onClick={()=>workflowForm(undefined,current.id)}><Plus size={15}/> Add</Button></div>
      {data.workflows.filter(w=>w.clientId===current.id).map(w=><div className="detail-workflow" key={w.id}><div className="detail-heading"><strong>{w.title}</strong><button className="icon-button" onClick={()=>workflowForm(w)} title="Edit workflow"><Pencil size={15}/></button></div><Bar value={progress(w)}/>{w.checklist.map((i:Row)=><div className="check-row" key={i.id}><span>{i.title}</span><StatusSelect value={i.status} options={taskStatuses} onChange={v=>quick("item.update",i.id,v)}/></div>)}<Button onClick={()=>itemForm(w)}><Plus size={15}/> Add checklist item</Button></div>)}
    </div></Dialog>}
    {token&&<Dialog title="Copy your access token" onClose={()=>setToken("")}><div className="modal-form"><p>Store this token securely. It will not be shown again.</p><code className="token-value">{token}</code><Button variant="primary" onClick={()=>{navigator.clipboard?.writeText(token);setToast("Token copied");}}>Copy token</Button><Button onClick={()=>setToken("")}>Done</Button></div></Dialog>}
    {toast&&<div className="toast"><CircleCheck size={17}/>{toast}</div>}
  </div>;
}
function Empty({text}:{text:string}) {return <div className="empty"><Layers3 size={23}/><span>{text}</span></div>;}
function StatusSelect({value,options,onChange}:{value:string;options:readonly string[];onChange:(v:string)=>void}) {
  return <select className={"status-select s-"+value.toLowerCase()} value={value} onChange={e=>onChange(e.target.value)}>{options.map(v=><option key={v} value={v}>{label(v)}</option>)}</select>;
}
