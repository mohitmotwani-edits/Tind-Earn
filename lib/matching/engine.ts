export const DEFAULT_WEIGHTS = {skills:50,schedule:25,location:15,category:10};
export function readiness(count: number) { return count === 0 ? 58 : Math.min(99,84+count*3); }
export function matchScore(input: {userSkills:string[]; requiredSkills:string[]; conflict:boolean; city?:string|null; shiftCity:string; preferences:string[]; category:string}, weights = DEFAULT_WEIGHTS) {
  const skills = input.requiredSkills.length ? input.requiredSkills.filter(s=>input.userSkills.includes(s)).length/input.requiredSkills.length : 1;
  const dimensions = [
    {value:skills,weight:weights.skills}, {value:input.conflict?0:1,weight:weights.schedule},
    {value:input.city ? Number(input.city.toLowerCase()===input.shiftCity.toLowerCase()) : null,weight:weights.location},
    {value:input.preferences.length ? Number(input.preferences.includes(input.category)) : null,weight:weights.category}
  ].filter(d=>d.value !== null);
  const total = dimensions.reduce((s,d)=>s+d.weight,0);
  const score = total ? Math.round(dimensions.reduce((s,d)=>s+(d.value??0)*d.weight,0)/total*100) : 0;
  const reasons = [skills>0?'Matches '+(input.requiredSkills.filter(s=>input.userSkills.includes(s)).join(', ')||'open skill requirements'): 'Build the requested skills',input.conflict?'Schedule conflict':'Fits your timetable',input.city ? (input.city.toLowerCase()===input.shiftCity.toLowerCase()?'In your city':'Outside your city'):'Location not provided',!input.preferences.length?'No category preference set':input.preferences.includes(input.category)?'Preferred category':'Explore a new category'];
  return {score:Math.max(0,Math.min(100,score)),reason:reasons.join(' · ')};
}
