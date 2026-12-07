import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/database/db';
import { requireUser,logout,demoEnabled } from '@/lib/auth/session';
import { sameOrigin,errorResponse,ensure,rateLimit } from '@/lib/security/http';
import { register,login,demoLogin } from '@/services/auth';
import { getState } from '@/services/state';
import { applyToShift,decideApplication,withdrawApplication } from '@/services/applications';
import { checkIn,generateOtp,verifyOtp,simulateTime,endShift,settleShift,getApplication } from '@/services/attendance';
import { publishShift,shiftAction } from '@/services/shifts';
import { withdraw,fundEmployer } from '@/services/wallet';
import { savePortfolio,deletePortfolio,getPortfolioFile } from '@/services/portfolio';
import { participant,sendMessage } from '@/services/chat';
import { adminAction } from '@/services/admin';
import { blockSchema } from '@/lib/validation/schemas';
import { COLLEGES } from '@/lib/constants';
export const runtime='nodejs';
type Context={params:Promise<{path:string[]}>};
export async function GET(request:Request,context:Context) {
  try {
    const p=(await context.params).path;
    if(p[0]==='demo')return NextResponse.json({enabled:demoEnabled()});
    const user=await requireUser();
    if(p[0]==='state')return NextResponse.json(await getState(user),{headers:{'Cache-Control':'private, no-store'}});
    if(p[0]==='portfolio'&&p[2]==='file')return await getPortfolioFile(user.id,p[1]);
    return NextResponse.json({error:'Not found'},{status:404});
  } catch(error){return errorResponse(error);}
}
export async function POST(request:Request,context:Context) {
  try {
    sameOrigin(request);
    const p=(await context.params).path;
    ensure(Number(request.headers.get('content-length')||0)<=6*1024*1024,'Request too large',413);
    if(p[0]==='auth') {
      await rateLimit('auth-global','local',150,60_000);
      const body=await request.json();
      if(p[1]==='register')return NextResponse.json(await register(body));
      if(p[1]==='login')return NextResponse.json(await login(body));
      if(p[1]==='demo')return NextResponse.json(await demoLogin(z.object({role:z.string()}).parse(body).role));
      if(p[1]==='logout'){await logout();return NextResponse.json({ok:true});}
    }
    const user=await requireUser();await rateLimit('mutations',user.id,200,60_000);
    const role=(r:string)=>ensure(user.role===r,'Role access denied',403);
    if(p[0]==='portfolio'){role('STUDENT');if(p[2]==='delete')return NextResponse.json(await deletePortfolio(user.id,p[1]));return NextResponse.json(await savePortfolio(user.id,request,p[1]));}
    const body=await request.json();let result:unknown={ok:true};
    switch(p[0]) {
      case 'profile': {
        if(user.role==='STUDENT') {
          const d=z.object({name:z.string().trim().min(2).max(80),bio:z.string().trim().max(1000),city:z.string().trim().min(2).max(80),college:z.enum([...COLLEGES,'']),collegeEmail:z.union([z.email(),z.literal('')]).optional(),avatar:z.string().trim().min(1).max(4),preferences:z.array(z.string().max(60)).max(30),skills:z.array(z.string()).max(36),guardEnabled:z.boolean().optional()}).parse(body);
          const {skills,name,...profile}=d;ensure(await db.skill.count({where:{id:{in:[...new Set(skills)]}}})===new Set(skills).size,'Invalid skill');
          await db.$transaction(async tx=>{await tx.user.update({where:{id:user.id},data:{name}});await tx.studentProfile.update({where:{userId:user.id},data:{...profile,college:profile.college||null,collegeEmail:profile.college?profile.collegeEmail||null:null}});await tx.userSkill.deleteMany({where:{userId:user.id}});await tx.userSkill.createMany({data:[...new Set(skills)].map(skillId=>({userId:user.id,skillId}))});});
        } else {role('BUSINESS');const d=z.object({name:z.string().trim().min(2).max(100),category:z.string().trim().min(2).max(80),address:z.string().trim().min(5).max(300),description:z.string().trim().min(10).max(2000)}).parse(body);await db.businessProfile.update({where:{userId:user.id},data:{...d,verification:'PENDING'}});}
        break;
      }
      case 'guard':role('STUDENT');await db.studentProfile.update({where:{userId:user.id},data:{guardEnabled:z.boolean().parse(body.enabled)}});break;
      case 'schedule': {
        role('STUDENT');if(p[2]==='delete'){const kind=z.enum(['academic','personal']).parse(body.kind);const count=kind==='academic'?await db.academicSchedule.deleteMany({where:{id:p[1],userId:user.id}}):await db.availabilityBlock.deleteMany({where:{id:p[1],userId:user.id}});ensure(count.count===1,'Schedule block not found',404);break;}
        const {kind,id,...d}=blockSchema.parse(body);
        if(kind==='academic'){if(id){const changed=await db.academicSchedule.updateMany({where:{id,userId:user.id},data:d});ensure(changed.count===1,'Schedule block not found',404);}else await db.academicSchedule.create({data:{userId:user.id,...d}});}
        else {if(id){const changed=await db.availabilityBlock.updateMany({where:{id,userId:user.id},data:d});ensure(changed.count===1,'Schedule block not found',404);}else await db.availabilityBlock.create({data:{userId:user.id,...d}});}break;
      }
      case 'shifts':role('BUSINESS');result=p[2]?await shiftAction(user.id,p[1],p[2]):await publishShift(user.id,body,p[1]);break;
      case 'apply':role('STUDENT');result=await applyToShift(user.id,p[1]);break;
      case 'saved':role('STUDENT');if(body.remove)await db.savedShift.deleteMany({where:{userId:user.id,shiftId:p[1]}});else await db.savedShift.upsert({where:{userId_shiftId:{userId:user.id,shiftId:p[1]}},create:{userId:user.id,shiftId:p[1]},update:{}});break;
      case 'pass':role('STUDENT');if(body.undo)await db.passedShift.deleteMany({where:{userId:user.id,shiftId:p[1]}});else await db.passedShift.upsert({where:{userId_shiftId:{userId:user.id,shiftId:p[1]}},create:{userId:user.id,shiftId:p[1]},update:{}});break;
      case 'applications': {
        if(p[2]==='withdraw'){role('STUDENT');result=await withdrawApplication(user.id,p[1]);}
        else {role('BUSINESS');result=await decideApplication(user.id,p[1],z.enum(['accept','reject']).parse(p[2]));}break;
      }
      case 'attendance': {
        if(p[2]==='check-in'){role('STUDENT');result=await checkIn(user.id,p[1],body);}
        else if(p[2]==='otp'){role('BUSINESS');result=await generateOtp(user.id,p[1]);}
        else if(p[2]==='verify'){role('STUDENT');result=await verifyOtp(user.id,p[1],z.object({otp:z.string()}).parse(body).otp);}
        else if(p[2]==='simulate'){role('STUDENT');result=await simulateTime(user.id,p[1]);}
        else if(p[2]==='end'){role('STUDENT');result=await endShift(user.id,p[1]);}
        else if(p[2]==='confirm'){role('BUSINESS');result=await settleShift(user.id,p[1]);}
        else ensure(false,'Unknown attendance action',404);break;
      }
      case 'chat': {
        ensure(user.role!=='ADMIN','Participant access only',403);
        if(p[2]==='read'){await participant(user.id,p[1]);await db.conversationParticipant.update({where:{conversationId_userId:{conversationId:p[1],userId:user.id}},data:{lastReadAt:new Date()}});}
        else if(p[2]==='block'){await participant(user.id,p[1]);await db.conversationParticipant.update({where:{conversationId_userId:{conversationId:p[1],userId:user.id}},data:{blocked:z.boolean().parse(body.blocked)}});}
        else result=await sendMessage(user.id,p[1],body);break;
      }
      case 'wallet':if(p[1]==='withdraw'){role('STUDENT');result=await withdraw(user.id,body);}else {role('BUSINESS');result=await fundEmployer(user.id,body);}break;
      case 'notifications':if(p[1]==='preferences')await db.user.update({where:{id:user.id},data:{notificationsEnabled:z.boolean().parse(body.enabled)}});else await db.notification.updateMany({where:{userId:user.id,...(p[1]!=='all'?{id:p[1]}:{})},data:{readAt:new Date()}});break;
      case 'reports': {
        const d=z.object({shiftId:z.string().optional(),conversationId:z.string().optional(),subjectUserId:z.string().optional(),reason:z.string().trim().min(10).max(2000)}).parse(body);
        ensure(d.shiftId||d.conversationId||d.subjectUserId,'Select something to report');if(d.conversationId)await participant(user.id,d.conversationId);
        if(d.subjectUserId)ensure(await db.user.count({where:{id:d.subjectUserId}}),'User not found',404);
        result=await db.report.create({data:{userId:user.id,...d}});break;
      }
      case 'disputes': {
        const d=z.object({applicationId:z.string(),reason:z.string().trim().min(10).max(2000)}).parse(body),a=await getApplication(d.applicationId);
        ensure(a.userId===user.id||a.shift.business.userId===user.id,'Dispute access denied',403);ensure(['IN_PROGRESS','AWAITING_CONFIRMATION'].includes(a.status),'A dispute can be opened for running or unconfirmed work',409);
        result=await db.$transaction(async tx=>{const record=await tx.dispute.create({data:{...d,userId:user.id,previousStatus:a.status}});await tx.application.update({where:{id:a.id},data:{status:'DISPUTED'}});return record;});break;
      }
      case 'ratings': {
        const d=z.object({applicationId:z.string(),score:z.number().int().min(1).max(5),comment:z.string().trim().max(500)}).parse(body),a=await getApplication(d.applicationId);ensure(a.status==='COMPLETED'&&(a.userId===user.id||a.shift.business.userId===user.id),'Only completed shift participants may rate',403);result=await db.rating.create({data:{...d,authorId:user.id,subjectId:a.userId===user.id?a.shift.business.userId:a.userId}});break;
      }
      case 'admin':role('ADMIN');result=await adminAction(user.id,body);break;
      default:ensure(false,'Endpoint not found',404);
    }
    return NextResponse.json(result);
  }catch(error){return errorResponse(error);}
}
