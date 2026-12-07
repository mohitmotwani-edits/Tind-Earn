import { z } from 'zod';
import { COLLEGES } from '../constants';
const text=(min=1,max=200)=>z.string().trim().min(min).max(max);
const password=(min:number)=>z.string().min(min).max(72).refine(value=>new TextEncoder().encode(value).length<=72,'Password exceeds the 72-byte limit. Use fewer characters.');
export const registrationSchema=z.object({
  role:z.enum(['STUDENT','BUSINESS']),name:text(2,80),email:z.email().max(200).transform(v=>v.toLowerCase()),mobile:z.string().regex(/^[6-9]\d{9}$/,'Enter a ten-digit Indian mobile number'),
  password:password(10),city:text(2,80).default('Jaipur'),college:z.enum([...COLLEGES,'']).optional(),collegeEmail:z.union([z.email(),z.literal('')]).optional(),eligibleAdult:z.boolean().optional(),
  businessName:text(2,100).optional(),category:text(2,80).optional(),address:text(5,300).optional(),description:text(10,2000).optional(),
}).superRefine((d,c)=>{if(d.role==='STUDENT'&&!d.eligibleAdult)c.addIssue({code:'custom',message:'Worker accounts are for adults aged 18 or older.',path:['eligibleAdult']});if(d.role==='BUSINESS')for(const k of ['businessName','category','address','description'] as const)if(!d[k])c.addIssue({code:'custom',message:'Required for businesses',path:[k]});});
export const loginSchema=z.object({email:z.email().transform(v=>v.toLowerCase()),password:password(1)});
export const blockSchema=z.object({id:z.string().optional(),kind:z.enum(['academic','personal']),label:text(1,80),day:z.number().int().min(0).max(6),startMinute:z.number().int().min(0).max(1439),endMinute:z.number().int().min(0).max(1439)}).refine(d=>d.startMinute!==d.endMinute,'Start and end must differ');
export const portfolioSchema=z.object({title:text(2,100),description:text(5,2000),category:text(2,60),url:z.union([z.url().refine(v=>/^https?:\/\//i.test(v),'Use http or https'),z.literal('')]).optional()});
export const shiftSchema=z.object({
  title:text(5,100),description:text(20,4000),category:text(2,80),venue:text(5,250),city:text(2,80).default('Jaipur'),
  latitude:z.number().min(-90).max(90).nullable().optional(),longitude:z.number().min(-180).max(180).nullable().optional(),
  startsAt:z.iso.datetime({offset:true}),endsAt:z.iso.datetime({offset:true}),deadline:z.iso.datetime({offset:true}),
  baseRatePaise:z.number().int().min(5000).max(1000000),surge:z.boolean(),capacity:z.number().int().min(1).max(100),skills:z.array(z.string()).min(1).max(12),safety:text(10,1000)
}).superRefine((d,c)=>{const start=+new Date(d.startsAt),end=+new Date(d.endsAt);if(start<=Date.now()||end<=start||end-start>12*3600_000||+new Date(d.deadline)>start||+new Date(d.deadline)<=Date.now())c.addIssue({code:'custom',message:'Use a future shift of up to 12 hours, with a future deadline before its start.'});if((d.latitude==null)!==(d.longitude==null))c.addIssue({code:'custom',message:'Provide both coordinates or neither.'});});
