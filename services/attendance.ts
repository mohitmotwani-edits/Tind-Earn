import { db } from '../lib/database/db';
import { ensure,rateLimit } from '../lib/security/http';
import { demoEnabled } from '../lib/auth/session';
import { haversineMetres } from '../lib/scheduling/engine';
import { calculateEarnings,platformFee } from '../lib/payments/calculations';
import { randomInt } from 'node:crypto';
import { compare,hash } from 'bcryptjs';
import { notify } from './notifications';
import { z } from 'zod';
export async function getApplication(id:string) {
  const a=await db.application.findUnique({where:{id},include:{shift:{include:{business:{include:{user:{select:{isDemo:true,suspended:true}}}}}},user:{select:{id:true,isDemo:true,suspended:true}},checkIn:true,attendance:true}});
  ensure(a,'Application not found',404);return a;
}
export async function checkIn(userId:string,id:string,body:unknown) {
  const d=z.object({demo:z.boolean().default(false),latitude:z.number().min(-90).max(90).optional(),longitude:z.number().min(-180).max(180).optional(),accuracy:z.number().positive().max(50).optional()}).parse(body);
  const a=await getApplication(id);ensure(a.userId===userId,'Attendance access denied',403);ensure(a.status==='ACCEPTED','This shift is not ready for check-in',409);
  let distance=0;
  if(d.demo)ensure(demoEnabled()&&a.user.isDemo&&a.shift.isDemo&&a.shift.business.user.isDemo,'Demo check-in is restricted to demonstration accounts and listings',403);
  else {
    ensure(Date.now()>=+a.shift.startsAt-30*60_000&&Date.now()<=+a.shift.endsAt,'Check in within 30 minutes before the shift and before it ends',409);
    ensure(d.latitude!=null&&d.longitude!=null&&d.accuracy!=null&&a.shift.latitude!=null&&a.shift.longitude!=null,'Accurate location and venue coordinates are required');
    distance=haversineMetres(d.latitude,d.longitude,a.shift.latitude,a.shift.longitude);ensure(distance<=50&&distance+d.accuracy<=50,'Location accuracy must place you within 50 metres of the venue',422);
  }
  return db.checkIn.upsert({where:{applicationId:id},create:{applicationId:id,distanceMetres:distance,accuracyMetres:d.accuracy??0,demo:d.demo},update:{}});
}
export async function generateOtp(userId:string,id:string) {
  await rateLimit('otp-generate',userId+id,8);
  const a=await getApplication(id);ensure(a.shift.business.userId===userId,'Only the shift employer can generate an OTP',403);ensure(a.status==='ACCEPTED'&&a.checkIn,'The worker must check in first',409);
  const previous=await db.shiftOtp.findUnique({where:{applicationId:id}});
  ensure(!previous||previous.attempts<5||previous.expiresAt<new Date(),'Attempt limit reached; wait for expiry before generating another code',429);
  const otp=String(randomInt(1000,10000)),otpHash=await hash(otp,12),expiresAt=new Date(Date.now()+Number(process.env.OTP_MINUTES||10)*60_000);
  await db.shiftOtp.upsert({where:{applicationId:id},create:{applicationId:id,hash:otpHash,expiresAt},update:{hash:otpHash,expiresAt,attempts:0,consumedAt:null}});
  return {otp,expiresAt};
}
export async function verifyOtp(userId:string,id:string,code:string) {
  ensure(/^\d{4}$/.test(code),'Enter the four-digit OTP');await rateLimit('otp-attempt',userId+id,12);
  const result=await db.$transaction(async tx=>{
    const a=await tx.application.findUnique({where:{id},include:{otp:true,checkIn:true,shift:{include:{business:true}},user:{select:{isDemo:true}}}});
    ensure(a?.userId===userId,'Attendance access denied',403);ensure(a.status==='ACCEPTED'&&a.checkIn,'Check in before entering your OTP',409);
    const otp=a.otp;ensure(otp&&!otp.consumedAt&&otp.expiresAt>new Date(),'OTP expired or unavailable',422);ensure(otp.attempts<5,'OTP attempt limit reached',429);
    await tx.shiftOtp.update({where:{id:otp.id},data:{attempts:{increment:1}}});
    if(!await compare(code,otp.hash))return {error:'Incorrect OTP'};
    if(!a.checkIn.demo)ensure(Date.now()>=+a.shift.startsAt-30*60_000&&Date.now()<=+a.shift.endsAt,'Shift start window has closed',409);
    const changed=await tx.application.updateMany({where:{id,status:'ACCEPTED'},data:{status:'IN_PROGRESS'}});ensure(changed.count===1,'Shift already started',409);
    await tx.shiftOtp.update({where:{id:otp.id},data:{consumedAt:new Date()}});
    const session=await tx.shiftSession.create({data:{applicationId:id,startedAt:new Date()}});
    await notify(tx,a.shift.business.userId,'STARTED','Shift started',`${a.shift.title} is in progress.`,'/business/active-shifts');
    return {session};
  });
  ensure(!('error' in result), 'Incorrect OTP',422);return result;
}
export async function simulateTime(userId:string,id:string) {
  const a=await getApplication(id);ensure(a.userId===userId,'Attendance access denied',403);ensure(demoEnabled()&&a.user.isDemo&&a.shift.isDemo&&a.shift.business.user.isDemo&&a.checkIn?.demo,'Time simulation is restricted to demo records',403);ensure(a.status==='IN_PROGRESS'&&a.attendance,'Shift must be in progress',409);
  const seconds=Math.floor((+a.shift.endsAt-+a.shift.startsAt)/1000);
  await db.shiftSession.update({where:{applicationId:id},data:{demoSeconds:Math.max(0,seconds-Math.floor((Date.now()-+a.attendance.startedAt)/1000))}});return {ok:true};
}
export async function endShift(userId:string,id:string) {
  return db.$transaction(async tx=>{
    const a=await tx.application.findUnique({where:{id},include:{attendance:true,shift:{include:{business:true}}}});ensure(a?.userId===userId,'Attendance access denied',403);ensure(a.status==='IN_PROGRESS'&&a.attendance&&!a.attendance.endedAt,'This shift is not running',409);
    const endedAt=new Date(),agreedSeconds=Math.floor((+a.shift.endsAt-+a.shift.startsAt)/1000),elapsed=Math.max(0,Math.floor((+endedAt-+a.attendance.startedAt)/1000)+a.attendance.demoSeconds),approvedSeconds=Math.min(agreedSeconds,elapsed);
    const earningsPaise=calculateEarnings(approvedSeconds,a.shift.ratePaise,agreedSeconds);
    const settings=await tx.platformSettings.findUnique({where:{id:'platform'}});
    const feePaise=platformFee(earningsPaise,settings?.commissionBps??1000);
    await tx.shiftSession.update({where:{applicationId:id},data:{endedAt,approvedSeconds,earningsPaise,feePaise}});
    await tx.application.update({where:{id},data:{status:'AWAITING_CONFIRMATION'}});
    await notify(tx,a.shift.business.userId,'COMPLETION','Completion confirmation requested',`${a.shift.title} is ready for your review.`,'/business/active-shifts');return {earningsPaise,feePaise,approvedSeconds};
  });
}
export async function settleShift(employerId:string,id:string) {
  return db.$transaction(async tx=>{
    const a=await tx.application.findUnique({where:{id},include:{attendance:true,shift:{include:{business:true}}}});ensure(a?.shift.business.userId===employerId,'Settlement access denied',403);
    if(a.status==='COMPLETED'&&a.attendance?.settledAt)return {ok:true,alreadySettled:true};
    ensure(a.status==='AWAITING_CONFIRMATION'&&a.attendance?.endedAt&&!a.attendance.settledAt,'Shift is not awaiting confirmation',409);
    const earnings=a.attendance.earningsPaise!,fee=a.attendance.feePaise!,total=earnings+fee;
    const employer=await tx.wallet.findUnique({where:{userId:employerId}}),worker=await tx.wallet.findUnique({where:{userId:a.userId}});ensure(employer&&worker,'Wallet unavailable',409);
    const debit=await tx.wallet.updateMany({where:{id:employer.id,balancePaise:{gte:total}},data:{balancePaise:{decrement:total}}});ensure(debit.count===1,'Insufficient demo employer funds. Add demo funding in Finance.',422);
    await tx.wallet.update({where:{id:worker.id},data:{balancePaise:{increment:earnings}}});
    const reference='DEMO-SHIFT-'+id;
    await tx.ledgerTransaction.createMany({data:[
      {walletId:worker.id,type:'SHIFT_EARNINGS',amountPaise:earnings,idempotencyKey:'worker:'+id,reference,description:`Shift earnings: ${a.shift.title}`},
      {walletId:employer.id,type:'SHIFT_EARNINGS',amountPaise:-earnings,idempotencyKey:'employer:'+id,reference,description:`Worker payout: ${a.shift.title}`},
      {walletId:employer.id,type:'PLATFORM_FEE',amountPaise:-fee,idempotencyKey:'fee:'+id,reference,description:'Employer platform commission'}
    ]});
    await tx.shiftSession.update({where:{applicationId:id},data:{settledAt:new Date()}});await tx.application.update({where:{id},data:{status:'COMPLETED'}});
    await notify(tx,a.userId,'PAYMENT','Demo earnings credited',`${a.shift.title} has been approved and credited to your demo wallet.`,'/student/wallet');return {ok:true};
  });
}
