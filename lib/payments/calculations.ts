export function hourlyRate(basePaise: number, surge: boolean) { return Math.round(basePaise * (surge ? 1.5 : 1)); }
export function calculateEarnings(seconds: number, ratePaise: number, agreedSeconds: number) {
  if (seconds<0 || ratePaise<0 || agreedSeconds<=0 || ![seconds,ratePaise,agreedSeconds].every(Number.isFinite)) throw new Error('Invalid earnings inputs');
  return Math.round(Math.min(seconds,agreedSeconds)*ratePaise/3600);
}
export function platformFee(earnings: number, basisPoints = 1000) { return Math.round(earnings*basisPoints/10_000); }
export function financialPlan(payout=600, commission=10, variable=10, fixed=45000, shifts=1000) {
  const revenuePerShift=payout*commission/100, contribution=revenuePerShift-variable;
  return {revenuePerShift,contribution,breakEven:contribution>0?Math.ceil(fixed/contribution):null,revenue:revenuePerShift*shifts,costs:fixed+variable*shifts,profit:contribution*shifts-fixed};
}
export interface PaymentProvider { settle(reference:string,amountPaise:number):Promise<{reference:string;simulated:boolean}>; }
export class DemoPaymentProvider implements PaymentProvider { async settle(reference:string,amountPaise:number) { if(amountPaise<0) throw new Error('Invalid amount'); return {reference:'DEMO-'+reference,simulated:true}; } }
