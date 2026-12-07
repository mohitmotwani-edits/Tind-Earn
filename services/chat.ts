import { db } from '../lib/database/db';
import { ensure } from '../lib/security/http';
import { notify } from './notifications';
import { z } from 'zod';
export async function participant(userId:string,id:string) {
  const p=await db.conversationParticipant.findUnique({where:{conversationId_userId:{conversationId:id,userId}},include:{conversation:{include:{participants:{include:{user:{select:{id:true,name:true,suspended:true}}}},application:true}}}});ensure(p,'Conversation not found',404);return p;
}
export async function sendMessage(userId:string,id:string,body:unknown) {
  const d=z.object({body:z.string().trim().min(1).max(2000)}).parse(body),p=await participant(userId,id);
  ensure(!p.conversation.participants.some(p=>p.blocked||p.user.suspended),'Messaging is blocked in this conversation',403);
  ensure(!['CANCELLED','WITHDRAWN'].includes(p.conversation.application.status),'This conversation is read-only',409);
  return db.$transaction(async tx=>{const message=await tx.message.create({data:{conversationId:id,senderId:userId,body:d.body}});for(const other of p.conversation.participants.filter(p=>p.userId!==userId))await notify(tx,other.userId,'MESSAGE','New manager message','You have a new message about your shift.','/'+(p.conversation.application.userId===other.userId?'student':'business')+'/chat');return message;});
}
