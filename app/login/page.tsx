import { AuthForm } from "@/components/auth-form";
export const dynamic="force-dynamic";
export default function Login(){
  const email=process.env.PUBLIC_DEMO_EMAIL;
  const password=process.env.PUBLIC_DEMO_PASSWORD;
  const demo=process.env.PUBLIC_DEMO_ENABLED==="true" && email && password
    ? {email,password} : undefined;
  return <AuthForm demo={demo}/>;
}
