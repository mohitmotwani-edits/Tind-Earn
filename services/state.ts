import { db } from '../lib/database/db';
import { matchScore,DEFAULT_WEIGHTS,readiness } from '../lib/matching/engine';
import { scheduleConflict,bookingConflict } from '../lib/scheduling/engine';
import { publicUser } from '../lib/auth/session';
import { recordedFinance } from './finance';
import type { Role,Prisma } from '@prisma/client';
const skillInclude={include:{skill:true}} as const;
const shiftInclude={business:{select:{id:true,name:true,verification:true,userId:true,user:{select:{suspended:true}}}},skills:skillInclude} as const;
const appInclude={shift:{include:shiftInclude},attendance:true,checkIn:true,conversation:{select:{id:true}}} as const;
export async function getState(user:{id:string;role:Role}) {
  const [account,skills,settings,notifications,wallet,conversations]=await Promise.all([
    db.user.findUnique({where:{id:user.id},select:{...publicUser,student:true,business:true,skills:{include:{skill:true}},ratingsReceived:{select:{score:true,comment:true,createdAt:true}}}}),
    db.skill.findMany({orderBy:[{category:'asc'},{name:'asc'}]}),db.platformSettings.findUnique({where:{id:'platform'}}),
    db.notification.findMany({where:{userId:user.id},orderBy:{createdAt:'desc'},take:100}),
    db.wallet.findUnique({where:{userId:user.id},include:{transactions:{orderBy:{createdAt:'desc'},take:200},withdrawals:{orderBy:{createdAt:'desc'},take:50}}}),
    db.conversation.findMany({where:{participants:{some:{userId:user.id}}},include:{application:{include:{shift:{select:{title:true,venue:true,startsAt:true,endsAt:true}}}},participants:{include:{user:{select:{id:true,name:true}}}},messages:{orderBy:{createdAt:'desc'},take:100}},orderBy:{createdAt:'desc'}})
  ]);
  const common={user:account,skills,settings,notifications,wallet,conversations:conversations.map(c=>({...c,messages:c.messages.reverse(),unread:c.messages.filter(m=>m.senderId!==user.id&&m.createdAt>(c.participants.find(p=>p.userId===user.id)?.lastReadAt??new Date(0))).length})),serverNow:new Date().toISOString()};
  if(user.role==='STUDENT') {
    const [portfolio,academics,availability,applications,saved,passed,shifts]=await Promise.all([
      db.portfolioItem.findMany({where:{userId:user.id},orderBy:{createdAt:'desc'},select:{id:true,title:true,description:true,category:true,url:true,mimeType:true,bytes:true,originalName:true,createdAt:true}}),db.academicSchedule.findMany({where:{userId:user.id}}),db.availabilityBlock.findMany({where:{userId:user.id}}),
      db.application.findMany({where:{userId:user.id},include:appInclude,orderBy:{createdAt:'desc'}}),db.savedShift.findMany({where:{userId:user.id},include:{shift:{include:shiftInclude}}}),db.passedShift.findMany({where:{userId:user.id},orderBy:{createdAt:'desc'}}),
      db.shift.findMany({where:{status:'OPEN',startsAt:{gt:new Date()},deadline:{gt:new Date()},business:{user:{suspended:false}}},include:shiftInclude,orderBy:{startsAt:'asc'},take:200})
    ]);
    const weights=(settings?.matchingWeights??DEFAULT_WEIGHTS) as typeof DEFAULT_WEIGHTS;
    const bookings=applications.filter(a=>['ACCEPTED','IN_PROGRESS','AWAITING_CONFIRMATION','DISPUTED'].includes(a.status)).map(a=>a.shift);
    const explore=shifts.filter(s=>s.acceptedCount<s.capacity&&!applications.some(a=>a.shiftId===s.id)&&!passed.some(p=>p.shiftId===s.id)).map(s=>{
      const conflict=scheduleConflict(s,[...academics,...availability]),booked=bookingConflict(s,bookings);
      return {...s,conflict,booked,...matchScore({userSkills:account?.skills.map(s=>s.skill.name)??[],requiredSkills:s.skills.map(s=>s.skill.name),conflict:conflict||booked,city:account?.student?.city,shiftCity:s.city,preferences:(account?.student?.preferences??[]) as string[],category:s.category},weights)};
    }).filter(s=>!s.booked&&(!account?.student?.guardEnabled||!s.conflict)).sort((a,b)=>b.score-a.score||+a.startsAt-+b.startsAt);
    return {...common,portfolio,readiness:readiness(portfolio.length),academics,availability,applications,saved,passed,explore};
  }
  if(user.role==='BUSINESS') {
    const shifts=await db.shift.findMany({
      where:{business:{userId:user.id}},
      include:{...shiftInclude,applications:{include:{...appInclude,user:{select:{
        id:true,name:true,student:{select:{city:true,college:true,bio:true,avatar:true}},skills:skillInclude,
        portfolio:{select:{id:true,title:true,description:true,category:true,url:true,mimeType:true}},ratingsReceived:{select:{score:true}}
      }}}}},
      orderBy:{createdAt:'desc'}
    });
    return {...common,shifts,applications:shifts.flatMap(s=>s.applications)};
  }
  const [users,businesses,shifts,transactions,reports,disputes,auditLogs,attendance]=await Promise.all([
    db.user.findMany({select:{id:true,name:true,email:true,role:true,isDemo:true,suspended:true,createdAt:true},orderBy:{createdAt:'desc'},take:500}),db.businessProfile.findMany({include:{user:{select:{id:true,name:true,suspended:true}}},take:500}),db.shift.findMany({include:shiftInclude,orderBy:{createdAt:'desc'},take:500}),
    db.ledgerTransaction.findMany({include:{wallet:{select:{user:{select:{name:true,role:true}}}}},orderBy:{createdAt:'desc'},take:500}),db.report.findMany({include:{shift:{select:{title:true}},user:{select:{name:true}}},orderBy:{createdAt:'desc'},take:200}),db.dispute.findMany({include:{application:{include:{shift:{select:{title:true}}}}},orderBy:{createdAt:'desc'},take:200}),db.auditLog.findMany({include:{actor:{select:{name:true}}},orderBy:{createdAt:'desc'},take:100}),db.shiftSession.findMany({where:{settledAt:{not:null}},select:{earningsPaise:true,feePaise:true,settledAt:true}})
  ]);
  return {...common,users,businesses,shifts,transactions,reports,disputes,auditLogs,finance:await recordedFinance(attendance),categories:settings?.categories as Prisma.JsonArray};
}
export type AppState = Awaited<ReturnType<typeof getState>>;
