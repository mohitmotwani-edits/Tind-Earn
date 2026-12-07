import { db } from '../lib/database/db';
import { portfolioSchema } from '../lib/validation/schemas';
import { ensure } from '../lib/security/http';
import { mkdir,writeFile,readFile,unlink } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
export const uploadRoot=path.resolve(process.cwd(),'private-uploads');
export async function savePortfolio(userId:string,request:Request,id?:string) {
  ensure(Number(request.headers.get('content-length')||0)<=6*1024*1024,'Upload is too large',413);
  const form=await request.formData(),d=portfolioSchema.parse({title:form.get('title'),description:form.get('description'),category:form.get('category'),url:form.get('url')||''});
  const settings=await db.platformSettings.findUnique({where:{id:'platform'}});
  ensure(Array.isArray(settings?.categories)&&settings.categories.includes(d.category),'Select a supported portfolio category');
  const existing=id?await db.portfolioItem.findUnique({where:{id}}):null;
  if(id)ensure(existing?.userId===userId,'Portfolio item not found',404);
  const file=form.get('file');let metadata={storageKey:existing?.storageKey??null,mimeType:existing?.mimeType??null,originalName:existing?.originalName??null,bytes:existing?.bytes??0};
  if(file instanceof File && file.size>0) {
    ensure(file.size<=5*1024*1024,'Files must be 5 MB or smaller',413);
    const bytes=Buffer.from(await file.arrayBuffer());
    const mime=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'image/png':bytes[0]===255&&bytes[1]===216&&bytes[2]===255?'image/jpeg':bytes.subarray(0,5).toString()==='%PDF-'?'application/pdf':null;
    ensure(mime&&mime===file.type,'Only valid PNG, JPEG or PDF files are allowed');
    const storageKey=randomUUID();await mkdir(uploadRoot,{recursive:true});await writeFile(path.join(uploadRoot,storageKey),bytes,{flag:'wx'});
    metadata={storageKey,mimeType:mime,originalName:file.name.replace(/[^a-zA-Z0-9._ -]/g,'_').slice(0,100),bytes:bytes.length};
  }
  ensure(metadata.storageKey||d.url,'Upload a sample or add a project URL');
  try {
    const item=id?await db.portfolioItem.update({where:{id},data:{...d,...metadata}}):await db.portfolioItem.create({data:{userId,...d,...metadata}});
    if(existing?.storageKey&&existing.storageKey!==metadata.storageKey)await unlink(path.join(uploadRoot,existing.storageKey)).catch(()=>{});
    return {id:item.id};
  } catch(error) {if(metadata.storageKey&&metadata.storageKey!==existing?.storageKey)await unlink(path.join(uploadRoot,metadata.storageKey)).catch(()=>{});throw error;}
}
export async function deletePortfolio(userId:string,id:string) {
  const item=await db.portfolioItem.findUnique({where:{id}});ensure(item?.userId===userId,'Portfolio item not found',404);await db.portfolioItem.delete({where:{id}});if(item.storageKey)await unlink(path.join(uploadRoot,item.storageKey)).catch(()=>{});return {ok:true};
}
export async function getPortfolioFile(userId:string,id:string) {
  const item=await db.portfolioItem.findUnique({where:{id}});ensure(item?.storageKey,'File not found',404);
  if(item.userId!==userId){const allowed=await db.application.count({where:{userId:item.userId,shift:{business:{userId}},status:{notIn:['WITHDRAWN','CANCELLED','REJECTED']}}});ensure(allowed>0,'Private portfolio access denied',403);}
  const bytes=await readFile(path.join(uploadRoot,item.storageKey));
  return new Response(bytes,{headers:{'Content-Type':item.mimeType!,'Content-Disposition':`attachment; filename="${item.originalName||'sample'}"`,'Cache-Control':'private, no-store','Content-Security-Policy':"sandbox; default-src 'none'",'X-Content-Type-Options':'nosniff'}});
}
