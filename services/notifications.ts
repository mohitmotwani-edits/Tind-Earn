import type { Prisma } from '@prisma/client';
export async function notify(tx:Prisma.TransactionClient,userId:string,event:string,title:string,body:string,href:string) {
  const user=await tx.user.findUnique({where:{id:userId},select:{notificationsEnabled:true}});
  if(user?.notificationsEnabled) await tx.notification.create({data:{userId,event,title,body,href}});
}
