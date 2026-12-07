import { cookies } from 'next/headers';
import { createHash,randomBytes } from 'node:crypto';
import { db } from '../database/db';
import { ensure } from '../security/http';
import type { Role } from '@prisma/client';
export const hashToken=(token:string)=>createHash('sha256').update(token).digest('hex');
export const publicUser = {id:true,name:true,email:true,mobile:true,role:true,isDemo:true,suspended:true,notificationsEnabled:true,createdAt:true} as const;
export async function currentUser() {
  const token=(await cookies()).get('te_session')?.value;
  if(!token) return null;
  const session=await db.session.findUnique({where:{tokenHash:hashToken(token)},include:{user:{select:publicUser}}});
  return session && session.expiresAt>new Date() && !session.user.suspended ? session.user : null;
}
export async function requireUser(role?:Role) {const user=await currentUser();ensure(user,'Please sign in',401);ensure(!role||user.role===role,'You do not have access to this area',403);return user;}
export async function createSession(userId:string) {
  const token=randomBytes(32).toString('hex'),expiresAt=new Date(Date.now()+7*86400_000);
  await db.session.create({data:{userId,tokenHash:hashToken(token),expiresAt}});
  (await cookies()).set('te_session',token,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',expires:expiresAt});
}
export async function logout() {const jar=await cookies(),token=jar.get('te_session')?.value;if(token) await db.session.deleteMany({where:{tokenHash:hashToken(token)}});jar.delete('te_session');}
export function demoEnabled() {return process.env.DEMO_MODE==='true'&&process.env.NODE_ENV!=='production';}
