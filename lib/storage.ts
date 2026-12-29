import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { mkdir, writeFile, readFile, unlink } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { AppError } from "./auth";
const bucket=process.env.S3_BUCKET;
const s3=bucket?new S3Client({region:process.env.S3_REGION||"us-east-1",endpoint:process.env.S3_ENDPOINT||undefined,forcePathStyle:!!process.env.S3_ENDPOINT}):null;
const root=path.join(process.cwd(),".private");
export const MAX_FILE=10*1024*1024;
export function validateFile(name:string, bytes:Buffer) {
  if(!bytes.length||bytes.length>MAX_FILE) throw new AppError(400,"File must be between 1 byte and 10 MB.");
  const ext=path.extname(name).toLowerCase();
  const starts=(hex:string)=>bytes.subarray(0,hex.length/2).toString("hex")===hex;
  const types:Record<string,[string,boolean]>={
    ".pdf":["application/pdf",starts("255044462d")],
    ".png":["image/png",starts("89504e470d0a1a0a")],
    ".jpg":["image/jpeg",starts("ffd8ff")],".jpeg":["image/jpeg",starts("ffd8ff")],
    ".docx":["application/vnd.openxmlformats-officedocument.wordprocessingml.document",starts("504b0304")],
    ".xlsx":["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",starts("504b0304")]
  };
  const t=types[ext]; if(!t||!t[1]) throw new AppError(400,"Unsupported file type or file signature.");
  return t[0];
}
export async function putFile(bytes:Buffer) {
  const key=randomUUID();
  if(s3&&bucket) await s3.send(new PutObjectCommand({Bucket:bucket,Key:key,Body:bytes,ServerSideEncryption:"AES256"}));
  else {
    if(process.env.NODE_ENV==="production") throw new AppError(503,"Private object storage is not configured.");
    await mkdir(root,{recursive:true}); await writeFile(path.join(root,key),bytes,{mode:0o600});
  }
  return key;
}
function safe(key:string) { if(!/^[a-f0-9-]{36}$/.test(key)) throw new AppError(500,"Invalid storage key."); return path.join(root,key); }
export async function readFileBytes(key:string) {
  if(s3&&bucket) { const r=await s3.send(new GetObjectCommand({Bucket:bucket,Key:key})); return Buffer.from(await r.Body!.transformToByteArray()); }
  return readFile(safe(key));
}
export async function removeFile(key:string) {
  if(s3&&bucket) await s3.send(new DeleteObjectCommand({Bucket:bucket,Key:key}));
  else await unlink(safe(key)).catch((e:NodeJS.ErrnoException)=>{if(e.code!=="ENOENT") throw e;});
}
