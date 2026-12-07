export const SKILL_GROUPS = {
  Media:['Photography','Videography','Video Editing','Content Creation'],
  Technology:['Web Development','Programming','Data Entry','Technical Support'],
  Design:['Graphic Design','UI/UX Design','Canva','Illustration'],
  Events:['Event Management','Registration Desk','Event Coordination','Guest Assistance'],
  Hospitality:['Customer Service','Café Assistance','Front Desk','Food Service'],
  Sports:['Sports Coordination','Scorekeeping','Event Assistance','Fitness Event Support'],
  Marketing:['Social Media Management','Digital Marketing','Content Writing','Brand Promotion'],
  Education:['Tutoring','Mentoring','Presentation Design','Academic Assistance'],
  Administration:['Microsoft Excel','Documentation','Office Assistance','Communication'],
};
export const CATEGORIES = Object.keys(SKILL_GROUPS);
export const COLLEGES = ['JECRC University','Manipal University Jaipur','Poornima University','MNIT Jaipur','University of Rajasthan','Other'];
export const QUICK_REPLIES = ['Thank you for accepting my application.','Could you confirm the venue?','I have reached the location.','Please confirm the shift details.','My shift has been completed.'];
export const BOOKED_STATUSES = ['ACCEPTED','IN_PROGRESS','AWAITING_CONFIRMATION','DISPUTED'];
export const money = (paise: number) => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:paise % 100 ? 2 : 0}).format(paise/100);
export const localDate = (date: string | Date) => new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',weekday:'short'}).format(new Date(date));
export const localTime = (date: string | Date) => new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',hour:'numeric',minute:'2-digit'}).format(new Date(date));
export const statusLabel = (s: string) => s.toLowerCase().replaceAll('_',' ');
