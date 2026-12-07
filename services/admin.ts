import { db } from '../lib/database/db';
import { ensure } from '../lib/security/http';
import { z } from 'zod';
import { notify } from './notifications';
import { DEFAULT_WEIGHTS } from '../lib/matching/engine';
export async function adminAction(actorId:string,body:unknown) {
  const d=z.object({action:z.enum(['suspend','verify','moderate','report','dispute','settings','expense']),id:z.string().optional(),value:z.unknown(),note:z.string().trim().min(3).max(1000)}).parse(body);
  return db.$transaction(async tx=>{
    let targetId=d.id||'platform';
    if(d.action==='expense'){
      const expense=z.object({category:z.string().trim().min(2).max(80),description:z.string().trim().min(3).max(500),kind:z.enum(['FIXED','VARIABLE']),amountPaise:z.number().int().min(1).max(100000000),incurredAt:z.iso.datetime({offset:true})}).parse(d.value);
      ensure(+new Date(expense.incurredAt)<=Date.now()+86400_000,'Record an incurred cost, not a future projection');
      ensure(!/reserve/i.test(expense.category),'Budget reserves are not incurred operating expenses');
      const entry=await tx.operatingExpense.create({data:{...expense,incurredAt:new Date(expense.incurredAt),actorId}});targetId=entry.id;
    }
    if(d.action==='suspend'){ensure(d.id!==actorId,'You cannot suspend your own account');const target=await tx.user.findUnique({where:{id:d.id}});ensure(target&&target.role!=='ADMIN','Account cannot be changed',403);await tx.user.update({where:{id:d.id},data:{suspended:z.boolean().parse(d.value)}});await tx.session.deleteMany({where:{userId:d.id}});}
    if(d.action==='verify')await tx.businessProfile.update({where:{id:d.id},data:{verification:z.enum(['REVIEWED','REJECTED','PENDING']).parse(d.value)}});
    if(d.action==='moderate'){
      const shift=await tx.shift.findUnique({where:{id:d.id}});ensure(shift,'Listing not found',404);
      const affected=await tx.application.findMany({where:{shiftId:d.id,status:{in:['APPLIED','ACCEPTED']}}});
      const accepted=affected.filter(a=>a.status==='ACCEPTED').length;
      await tx.shift.update({where:{id:d.id},data:{status:'REMOVED',acceptedCount:{decrement:accepted}}});
      await tx.application.updateMany({where:{id:{in:affected.map(a=>a.id)}},data:{status:'CANCELLED'}});
      for(const a of affected)await notify(tx,a.userId,'CANCELLATION','Listing removed','An administrator removed a listing associated with your application.','/student/applications');
    }
    if(d.action==='report')await tx.report.update({where:{id:d.id},data:{status:z.enum(['RESOLVED','DISMISSED']).parse(d.value),resolution:d.note}});
    if(d.action==='dispute'){
      const dispute=await tx.dispute.findUnique({where:{id:d.id},include:{application:{include:{shift:{include:{business:true}}}}}});ensure(dispute?.status==='OPEN','Dispute already resolved or unavailable',409);
      await tx.dispute.update({where:{id:d.id},data:{status:'RESOLVED',resolution:d.note}});
      const other=await tx.dispute.count({where:{applicationId:dispute.applicationId,status:'OPEN'}});
      if(!other)await tx.application.update({where:{id:dispute.applicationId},data:{status:dispute.previousStatus}});
      for(const userId of [dispute.application.userId,dispute.application.shift.business.userId])await notify(tx,userId,'DISPUTE','Dispute reviewed',d.note,'/'+(userId===dispute.application.userId?'student/applications':'business/active-shifts'));
    }
    if(d.action==='settings'){
      const settings=z.object({commissionBps:z.number().int().min(0).max(3000),categories:z.array(z.string().trim().min(2).max(60)).min(1).max(30),matchingWeights:z.object({skills:z.number().min(0).max(100),schedule:z.number().min(0).max(100),location:z.number().min(0).max(100),category:z.number().min(0).max(100)}).default(DEFAULT_WEIGHTS)}).parse(d.value);
      ensure(Object.values(settings.matchingWeights).reduce((s,n)=>s+n,0)===100,'Matching weights must total 100');await tx.platformSettings.upsert({where:{id:'platform'},create:settings,update:settings});
    }
    await tx.auditLog.create({data:{actorId,action:d.action,targetId,detail:d.note}});return {ok:true};
  });
}
