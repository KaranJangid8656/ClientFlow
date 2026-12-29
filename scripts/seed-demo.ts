import bcrypt from "bcryptjs";
import { db } from "../lib/db";
const email=process.env.DEMO_EMAIL?.trim().toLowerCase();
const password=process.env.DEMO_PASSWORD;
if(!email||!password||Buffer.byteLength(password)<12||Buffer.byteLength(password)>72) throw new Error("Set DEMO_EMAIL and a 12–72 byte DEMO_PASSWORD.");
async function seed() {
  if(await db.user.findUnique({where:{email:email!}})) throw new Error("Demo email already exists. Use a new email to seed a separate workspace.");
  const passwordHash=await bcrypt.hash(password!,12);
  await db.$transaction(async tx=>{
    const user=await tx.user.create({data:{email:email!,name:"Demo Owner",passwordHash}});
    const org=await tx.organization.create({data:{name:"Northstar Advisory"}});
    const member=await tx.organizationMember.create({data:{userId:user.id,organizationId:org.id,role:"OWNER"}});
    const records=[
      ["Aster Technologies","Technology","IN_PROGRESS",3],
      ["Meridian Ventures","Consulting","WAITING_FOR_DOCUMENTS",2],
      ["Oakwell Finance","Financial services","UNDER_REVIEW",4],
      ["Harbor Legal","Legal services","COMPLETED",5],
      ["Atlas Manufacturing","Manufacturing","NOT_STARTED",0],
      ["Lumen Studio","Professional services","IN_PROGRESS",1]
    ] as const;
    for(const [company,business,status,done] of records) {
      const client=await tx.client.create({data:{organizationId:org.id,clientName:company.split(" ")[0]+" Contact",companyName:company,email:"contact@"+company.toLowerCase().replace(/[^a-z]/g,"")+".example",phone:"",businessType:business,status,managerId:member.id}});
      const workflow=await tx.onboardingWorkflow.create({data:{clientId:client.id,title:"New Business Onboarding",description:"Collect and verify the client’s onboarding information.",deadline:new Date(Date.now()+14*86400000),status,assigneeId:member.id,checklist:{create:["Company registration certificate","PAN card","GST registration certificate","Bank statements","Financial statements"].map((title,i)=>({title,status:i<done?"COMPLETED":"PENDING"}))}}});
      await tx.activityLog.create({data:{organizationId:org.id,actorId:user.id,action:"Workflow created",entityId:workflow.id}});
      if(status==="WAITING_FOR_DOCUMENTS") await tx.document.create({data:{clientId:client.id,name:"Bank statements",status:"REQUESTED"}});
      if(status==="IN_PROGRESS") await tx.task.create({data:{clientId:client.id,title:"Review onboarding checklist",description:"Confirm outstanding items.",dueDate:new Date(Date.now()-86400000),assigneeId:member.id}});
    }
  });
  console.log("Demo workspace created for "+email);
}
seed().finally(()=>db.$disconnect());
