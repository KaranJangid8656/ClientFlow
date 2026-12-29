import { db } from "./db";
import { AppError, hash } from "./auth";
// PostgreSQL advisory locks serialize requests for a key across instances.
export async function limit(key:string,max:number,seconds:number) {
  const digest=hash(key);
  const bucket=Math.floor(Date.now()/(seconds*1000));
  const lock=parseInt(digest.slice(0,7),16);
  await db.$transaction(async tx=>{
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${lock}::bigint)`;
    const row=await tx.rateLimit.findUnique({where:{key:digest}});
    if(!row) await tx.rateLimit.create({data:{key:digest,bucket,count:1}});
    else if(row.bucket!==bucket) await tx.rateLimit.update({where:{key:digest},data:{bucket,count:1}});
    else if(row.count>=max) throw new AppError(429,"Too many requests. Please try again later.");
    else await tx.rateLimit.update({where:{key:digest},data:{count:{increment:1}}});
  });
}
