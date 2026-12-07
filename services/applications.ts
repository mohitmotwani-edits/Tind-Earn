import { db } from '../lib/database/db';
import { ensure } from '../lib/security/http';
import { scheduleConflict,bookingConflict } from '../lib/scheduling/engine';
import { notify } from './notifications';
import type { Prisma } from '@prisma/client';
const booked=['ACCEPTED','IN_PROGRESS','AWAITING_CONFIRMATION','DISPUTED'] as const;
export async function checkBooking(tx:Prisma.TransactionClient,userId:string,shift:{startsAt:Date;endsAt:Date},excludeId?:string) {
  const bookings=await tx.application.findMany({where:{userId,status:{in:[...booked]},id:{not:excludeId}},include:{shift:true}});
  ensure(!bookingConflict(shift,bookings.map(a=>a.shift)),'This shift overlaps an already confirmed booking',409);
}
export async function applyToShift(userId:string,shiftId:string) {
  return db.$transaction(async tx=>{
    const [shift,profile,portfolio,academics,availability]=await Promise.all([tx.shift.findUnique({where:{id:shiftId},include:{business:{include:{user:{select:{suspended:true}}}}}}),tx.studentProfile.findUnique({where:{userId}}),tx.portfolioItem.count({where:{userId}}),tx.academicSchedule.findMany({where:{userId}}),tx.availabilityBlock.findMany({where:{userId}})]);
    ensure(portfolio>0,'Add a portfolio sample to unlock applications',422);
    ensure(shift&&shift.status==='OPEN'&&shift.deadline>new Date()&&shift.startsAt>new Date()&&shift.acceptedCount<shift.capacity&&!shift.business.user.suspended,'This shift is no longer accepting applications',409);
    ensure(profile?.eligibleAdult,'Complete your worker profile',422);
    ensure(!profile.guardEnabled||!scheduleConflict(shift,[...academics,...availability]),'Schedule Clash Guard found a conflict',409);
    await checkBooking(tx,userId,shift);
    const application=await tx.application.create({data:{userId,shiftId}});
    await tx.passedShift.deleteMany({where:{userId,shiftId}});
    await notify(tx,shift.business.userId,'APPLICATION','New applicant',`A worker applied for ${shift.title}.`,'/business/applicants');
    return application;
  });
}
export async function decideApplication(employerId:string,id:string,action:'accept'|'reject') {
  return db.$transaction(async tx=>{
    const application=await tx.application.findUnique({where:{id},include:{shift:{include:{business:true}},user:{select:{suspended:true}}}});
    ensure(application&&application.shift.business.userId===employerId,'Application not found',404);
    ensure(application.status==='APPLIED','This application has already been reviewed',409);
    ensure(!application.user.suspended,'Worker account is suspended',409);
    if(action==='reject') {
      await tx.application.update({where:{id},data:{status:'REJECTED'}});
      await notify(tx,application.userId,'REJECTED','Application update',`Your application for ${application.shift.title} was declined.`,'/student/applications');return {ok:true};
    }
    const shift=application.shift;
    ensure(['OPEN','CLOSED'].includes(shift.status)&&shift.startsAt>new Date(),'This shift is unavailable',409);
    await checkBooking(tx,application.userId,shift,id);
    const profile=await tx.studentProfile.findUnique({where:{userId:application.userId}});
    if(profile?.guardEnabled){
      const [academics,availability]=await Promise.all([tx.academicSchedule.findMany({where:{userId:application.userId}}),tx.availabilityBlock.findMany({where:{userId:application.userId}})]);
      ensure(!scheduleConflict(shift,[...academics,...availability]),'Schedule Clash Guard found a conflict in the worker’s updated timetable',409);
    }
    const reservation=await tx.shift.updateMany({where:{id:shift.id,acceptedCount:{lt:shift.capacity}},data:{acceptedCount:{increment:1}}});
    ensure(reservation.count===1,'All positions are filled',409);
    const changed=await tx.application.updateMany({where:{id,status:'APPLIED'},data:{status:'ACCEPTED'}});
    ensure(changed.count===1,'Application already reviewed',409);
    await tx.conversation.create({data:{applicationId:id,participants:{create:[{userId:application.userId},{userId:employerId}]}}});
    await notify(tx,application.userId,'ACCEPTED','You’re matched!',`${shift.title} is confirmed. Your manager chat is ready.`,'/student/applications');
    await notify(tx,application.userId,'UPCOMING','Prepare for your shift',`Review the venue and contact your manager for ${shift.title}.`,'/student/applications');
    return {ok:true};
  });
}
export async function withdrawApplication(userId:string,id:string) {
  return db.$transaction(async tx=>{const a=await tx.application.findUnique({where:{id},include:{shift:{include:{business:true}}}});ensure(a?.userId===userId,'Application not found',404);ensure(['APPLIED','ACCEPTED'].includes(a.status),'This application cannot be withdrawn',409);if(a.status==='ACCEPTED')await tx.shift.update({where:{id:a.shiftId},data:{acceptedCount:{decrement:1}}});await tx.application.update({where:{id},data:{status:'WITHDRAWN'}});await notify(tx,a.shift.business.userId,'WITHDRAWN','Application withdrawn',`A worker withdrew from ${a.shift.title}.`,'/business/applicants');return {ok:true};});
}
