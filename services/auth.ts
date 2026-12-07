import { compare,hash } from 'bcryptjs';
import { db } from '../lib/database/db';
import { createSession,demoEnabled } from '../lib/auth/session';
import { ensure,rateLimit } from '../lib/security/http';
import { registrationSchema,loginSchema } from '../lib/validation/schemas';
export async function register(body:unknown) {
  const data=registrationSchema.parse(body);await rateLimit('register',data.email,5);
  const passwordHash=await hash(data.password,12);
  const user=await db.$transaction(async tx=>{
    ensure(!await tx.user.findUnique({where:{email:data.email}}),'An account with this email already exists',409);
    return tx.user.create({data:{name:data.name,email:data.email,mobile:data.mobile,passwordHash,role:data.role,wallet:{create:{}},
      ...(data.role==='STUDENT'?{student:{create:{city:data.city,college:data.college||null,collegeEmail:data.college?data.collegeEmail||null:null,eligibleAdult:true,avatar:data.name.split(' ').map(x=>x[0]).slice(0,2).join('')}},academics:{create:[1,2,3,4,5].map(day=>({day,label:'College classes',startMinute:540,endMinute:840}))}}:{business:{create:{name:data.businessName!,category:data.category!,address:data.address!,description:data.description!}}})}});
  });
  await createSession(user.id);return {role:user.role};
}
export async function login(body:unknown) {
  const data=loginSchema.parse(body);await rateLimit('login',data.email,10);
  const user=await db.user.findUnique({where:{email:data.email}});
  const valid=await compare(data.password,user?.passwordHash||'$2b$12$uC0rA5qEVcgKQ4sPoX2m4OrI1q5psPOgbY9DJjNZtYtqQg5fBFgwe');
  ensure(user&&valid&&!user.suspended,'Invalid email or password',401);
  await createSession(user.id);return {role:user.role};
}
export async function demoLogin(role:string) {
  ensure(demoEnabled(),'Demo quick login is disabled',404);ensure(['student','business','admin'].includes(role),'Unknown demo role');
  const user=await db.user.findUnique({where:{email:`${role}@demo.tindearn.local`}});ensure(user?.isDemo&&!user.suspended,'Run the database seed first',404);
  await createSession(user.id);return {role:user.role};
}
