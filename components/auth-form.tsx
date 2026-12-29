"use client";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Layers3, ShieldCheck, FolderCheck, Activity } from "lucide-react";
const schema=z.object({email:z.string().email(),password:z.string().min(12,"Use at least 12 characters"),name:z.string().optional(),organization:z.string().optional()});
type Values=z.infer<typeof schema>;
export function AuthForm({demo}:{demo?:{email:string;password:string}}) {
  const [register,setRegister]=useState(false),[error,setError]=useState("");
  const {register:field,handleSubmit,setValue,formState:{errors,isSubmitting}}=useForm<Values>({resolver:zodResolver(schema)});
  async function submit(v:Values) {
    setError("");
    try {
      const r=await fetch("/api/auth",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...v,action:register?"register":"login"})});
      const j=await r.json(); if(!r.ok) throw new Error(j.error);
      window.location.href="/workspace/dashboard";
    } catch(e){setError(e instanceof Error?e.message:"Unable to sign in.");}
  }
  return <main className="auth-page">
    <section className="auth-story">
      <div className="brand"><span className="brand-mark"><Layers3 size={23}/></span>ClientFlow</div>
      <div className="story-content"><div className="eyebrow light">CLIENT OPERATIONS</div><h1>Every onboarding,<br/>in one place.</h1><p>Manage client information, documents and follow-ups in a secure workspace connected to Claude through MCP.</p>
      <div className="story-features"><span><FolderCheck size={18}/> Document tracking</span><span><Activity size={18}/> Workflow visibility</span><span><ShieldCheck size={18}/> Private workspace</span></div></div>
      <small>ClientFlow · Client onboarding workspace</small>
    </section>
    <section className="auth-form-wrap"><form className="auth-form" onSubmit={handleSubmit(submit)}>
      <div className="eyebrow">WORKSPACE ACCESS</div><h2>{register?"Create your workspace":"Welcome back"}</h2>
      <p>{register?"Set up your organization to start onboarding clients.":"Sign in to access your ClientFlow workspace."}</p>
      {!register&&demo&&<section className="demo-access" aria-label="Evaluator demo access">
        <strong>Evaluator demo access</strong>
        <span>Email <code>{demo.email}</code></span>
        <span>Password <code>{demo.password}</code></span>
        <button type="button" className="button secondary" disabled={isSubmitting} onClick={()=>{
          setValue("email",demo.email);
          setValue("password",demo.password);
          void handleSubmit(submit)();
        }}>Sign in to demo <ArrowRight size={15}/></button>
        <small>Shared workspace. Please use sample data only.</small>
      </section>}
      {register&&<><label>Full name<input {...field("name",{required:register})} placeholder="Your name" required/></label><label>Organization<input {...field("organization",{required:register})} placeholder="Firm name" required/></label></>}
      <label>Email address<input type="email" {...field("email")} placeholder="you@company.com"/></label>
      <label>Password<input type="password" autoComplete={register?"new-password":"current-password"} {...field("password")} placeholder="At least 12 characters"/></label>
      {Object.values(errors).map((e,i)=><div className="field-error" key={i}>{e?.message}</div>)}
      {error&&<div className="error-box">{error}</div>}
      <button className="primary wide" disabled={isSubmitting}>{isSubmitting?"Please wait…":register?"Create workspace":"Sign in"} <ArrowRight size={16}/></button>
      <div className="auth-switch">{register?"Already have an account?":"New to ClientFlow?"} <button type="button" onClick={()=>{setRegister(!register);setError("");}}>{register?"Sign in":"Create workspace"}</button></div>
    </form></section>
  </main>;
}
