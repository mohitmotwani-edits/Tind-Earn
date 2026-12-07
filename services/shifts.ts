import { db } from '../lib/database/db';
import { shiftSchema } from '../lib/validation/schemas';
import { ensure } from '../lib/security/http';
import { hourlyRate } from '../lib/payments/calculations';
import { notify } from './notifications';
const prohibited=/\b(weapon|gambling|escort|adult entertainment|drug dealing|pay to apply|registration fee|unpaid trial)\b/i;
export async function publishShift(userId:string,body:unknown,id?:string) {
  const data=shiftSchema.parse(body);ensure(!prohibited.test(data.title+' '+data.description+' '+data.safety),'This listing contains prohibited work or worker fees',422);
  const business=await db.businessProfile.findUnique({where:{userId},include:{user:{select:{isDemo:true}}}});ensure(business,'Complete your business profile',422);
  const settings=await db.platformSettings.findUnique({where:{id:'platform'}});ensure(Array.isArray(settings?.categories)&&settings.categories.includes(data.category),'Select a supported work category');
  const skillCount=await db.skill.count({where:{id:{in:[...new Set(data.skills)]}}});ensure(skillCount===new Set(data.skills).size,'Choose valid skills');
  const {skills,...fields}=data;
  return db.$transaction(async tx=>{
    if(id){const existing=await tx.shift.findUnique({where:{id}});ensure(existing?.businessId===business.id,'Shift not found',404);ensure(existing.acceptedCount===0&&existing.status==='OPEN','Only open shifts without accepted workers may be edited',409);await tx.shiftSkill.deleteMany({where:{shiftId:id}});}
    const values={...fields,startsAt:new Date(data.startsAt),endsAt:new Date(data.endsAt),deadline:new Date(data.deadline),ratePaise:hourlyRate(data.baseRatePaise,data.surge),skills:{create:[...new Set(skills)].map(skillId=>({skillId}))}};
    return id?tx.shift.update({where:{id},data:values}):tx.shift.create({data:{...values,businessId:business.id,isDemo:business.user.isDemo}});
  });
}
export async function shiftAction(userId:string,id:string,action:string) {
  return db.$transaction(async tx=>{
    const shift=await tx.shift.findUnique({where:{id},include:{business:true,skills:true}});ensure(shift?.business.userId===userId,'Shift not found',404);
    if(action==='duplicate') {
      const startsAt=new Date(Math.max(Date.now()+86400_000,+shift.startsAt+7*86400_000)),endsAt=new Date(+startsAt+(+shift.endsAt-+shift.startsAt));
      return tx.shift.create({data:{businessId:shift.businessId,title:shift.title.slice(0,93)+' (copy)',description:shift.description,category:shift.category,venue:shift.venue,city:shift.city,latitude:shift.latitude,longitude:shift.longitude,startsAt,endsAt,deadline:new Date(+startsAt-3600_000),baseRatePaise:shift.baseRatePaise,ratePaise:shift.ratePaise,surge:shift.surge,capacity:shift.capacity,safety:shift.safety,isDemo:shift.isDemo,skills:{create:shift.skills.map(s=>({skillId:s.skillId}))}}});
    }
    ensure(['close','cancel'].includes(action),'Unknown shift action');ensure(!['REMOVED','CANCELLED'].includes(shift.status),'Listing is already unavailable',409);
    if(action==='cancel') {
      const active=await tx.application.count({where:{shiftId:id,status:{in:['IN_PROGRESS','AWAITING_CONFIRMATION','DISPUTED']}}});ensure(!active,'Resolve active shifts before cancelling',409);
      const applications=await tx.application.findMany({where:{shiftId:id,status:{in:['APPLIED','ACCEPTED']}}});
      await tx.application.updateMany({where:{id:{in:applications.map(a=>a.id)}},data:{status:'CANCELLED'}});
      for(const a of applications)await notify(tx,a.userId,'CANCELLATION','Shift cancelled',`${shift.title} has been cancelled.`,'/student/applications');
    }
    return tx.shift.update({where:{id},data:{status:action==='close'?'CLOSED':'CANCELLED',...(action==='cancel'?{acceptedCount:0}:{})}});
  });
}
