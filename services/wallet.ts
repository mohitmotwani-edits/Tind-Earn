import { db } from '../lib/database/db';
import { ensure } from '../lib/security/http';
import { notify } from './notifications';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
const requestSchema=z.object({amountPaise:z.number().int().min(100).max(10000000),idempotencyKey:z.string().uuid()});
export async function withdraw(userId:string,body:unknown) {
  const d=requestSchema.parse(body);
  return db.$transaction(async tx=>{
    const wallet=await tx.wallet.findUnique({where:{userId}});ensure(wallet,'Wallet unavailable',404);
    const existing=await tx.withdrawal.findUnique({where:{idempotencyKey:d.idempotencyKey}});if(existing){ensure(existing.walletId===wallet.id,'Invalid reference',403);return existing;}
    const changed=await tx.wallet.updateMany({where:{id:wallet.id,balancePaise:{gte:d.amountPaise}},data:{balancePaise:{decrement:d.amountPaise}}});ensure(changed.count===1,'Insufficient demonstration balance',422);
    const reference='DEMO-WD-'+randomUUID().slice(0,8).toUpperCase();
    const record=await tx.withdrawal.create({data:{walletId:wallet.id,...d,reference}});
    await tx.ledgerTransaction.create({data:{walletId:wallet.id,type:'WITHDRAWAL',amountPaise:-d.amountPaise,idempotencyKey:'withdraw:'+d.idempotencyKey,reference,description:'Withdrawal simulation — no money transferred'}});
    await notify(tx,userId,'WITHDRAWAL','Withdrawal simulated','Your demonstration balance has been updated. No money was transferred.','/student/wallet');return record;
  });
}
export async function fundEmployer(userId:string,body:unknown) {
  const d=requestSchema.parse(body);
  return db.$transaction(async tx=>{
    const wallet=await tx.wallet.findUnique({where:{userId}});ensure(wallet,'Wallet unavailable',404);
    const existing=await tx.ledgerTransaction.findUnique({where:{idempotencyKey:'fund:'+d.idempotencyKey}});if(existing){ensure(existing.walletId===wallet.id,'Invalid reference',403);return existing;}
    await tx.wallet.update({where:{id:wallet.id},data:{balancePaise:{increment:d.amountPaise}}});
    return tx.ledgerTransaction.create({data:{walletId:wallet.id,type:'EMPLOYER_FUNDING',amountPaise:d.amountPaise,idempotencyKey:'fund:'+d.idempotencyKey,reference:'DEMO-FUND-'+randomUUID().slice(0,8),description:'Simulated employer funding — no money transferred'}});
  });
}
