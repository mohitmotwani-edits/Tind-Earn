import { NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { db } from '../database/db';
export class HttpError extends Error { constructor(public status:number,message:string){super(message);} }
export function ensure(condition:unknown,message:string,status=400):asserts condition { if(!condition) throw new HttpError(status,message); }
export function sameOrigin(request:Request) {
  const origin=request.headers.get('origin');
  const expected=process.env.APP_ORIGIN || new URL(request.url).origin;
  ensure(origin===expected,'Request origin rejected',403);
  ensure(request.headers.get('x-tindearn-client')==='web','Missing CSRF request header',403);
}
export async function rateLimit(scope:string,identity:string,limit=20,windowMs=15*60_000) {
  const key=createHash('sha256').update(scope+':'+identity).digest('hex');
  const now=new Date();
  const row=await db.rateLimit.upsert({where:{key},create:{key,count:1,resetsAt:new Date(+now+windowMs)},update:{count:{increment:1}}});
  if(row.resetsAt<now) {await db.rateLimit.update({where:{key},data:{count:1,resetsAt:new Date(+now+windowMs)}});return;}
  ensure(row.count<=limit,'Too many requests. Please try again later.',429);
}
export function errorResponse(error:unknown) {
  if(error instanceof HttpError) return NextResponse.json({error:error.message},{status:error.status});
  if(error instanceof SyntaxError) return NextResponse.json({error:'The request must contain valid JSON.'},{status:400});
  if(error && typeof error==='object' && 'name' in error && error.name==='ZodError') return NextResponse.json({error:'Please check the form fields.',issues:'issues' in error?error.issues:[]},{status:400});
  if(error && typeof error==='object' && 'code' in error && error.code==='P2002') return NextResponse.json({error:'This record already exists. Refresh before trying again.'},{status:409});
  if(error && typeof error==='object' && 'code' in error && error.code==='P2025') return NextResponse.json({error:'The requested record was not found.'},{status:404});
  if(error && typeof error==='object' && 'code' in error && error.code==='P2003') return NextResponse.json({error:'A referenced record is unavailable.'},{status:400});
  return NextResponse.json({error:'The request could not be completed. Please retry.'},{status:500});
}
