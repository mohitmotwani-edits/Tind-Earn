import { db } from '../lib/database/db';
export async function recordedFinance(settlements:{earningsPaise:number|null;feePaise:number|null}[]){
  const [expenses,sums,variable]=await Promise.all([
    db.operatingExpense.findMany({orderBy:{incurredAt:'desc'},take:100,select:{id:true,category:true,description:true,kind:true,amountPaise:true,incurredAt:true}}),
    db.operatingExpense.aggregate({_sum:{amountPaise:true}}),
    db.operatingExpense.aggregate({where:{kind:'VARIABLE'},_sum:{amountPaise:true}})
  ]);
  const workerPayouts=settlements.reduce((s,a)=>s+(a.earningsPaise||0),0),revenue=settlements.reduce((s,a)=>s+(a.feePaise||0),0),operatingExpenses=sums._sum.amountPaise||0,variableExpenses=variable._sum.amountPaise||0;
  return {completed:settlements.length,workerPayouts,revenue,operatingExpenses,variableExpenses,contribution:revenue-variableExpenses,operatingProfit:revenue-operatingExpenses,contributionMarginBps:revenue?Math.round((revenue-variableExpenses)/revenue*10000):null,expenses};
}
