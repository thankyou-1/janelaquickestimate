// Only the booking date matters. Seasons switch at midnight Eastern.
export function offerFor(now=new Date()){
 const [year,month]=now.toLocaleDateString('sv-SE',{timeZone:'America/New_York'}).split('-').map(Number)
 const [name,amount,end,code]=month<=3||month===12?['Winter Special',50,'March 31','WINTER']:
   month<=5?['Spring Refresh',0,'May 31','SPRING']:
   month<=8?['Summer Shine',40,'August 31','SUMMER']:['Fall Cleanup',25,'November 30','FALL']
 const until=end+', '+(month===12?year+1:year)
 const benefit=amount?'$'+amount+' off':'Cleaning for up to 3 accessible window screens included'
 const label=name+' · '+(amount?benefit+' your first job over $300':'Free cleaning for up to 3 accessible screens on your first job over $300 with window cleaning')+'. Book by '+until+'.'
 return {name,amount,benefit,until,code,label}
}
export function qualifies(base,windows,offer){
 return Number.isFinite(base)&&base>(offer.code==='NEIGHBOR'?200:300)&&(offer.amount>0||windows===true)
}
export function firstDiscount(base,first,now){
 return base>300&&first===true?offerFor(now).amount:0
}
export function hangerOffer(remaining){
 if(!Number.isInteger(remaining)||remaining<1||remaining>10)return null
 const urgency=remaining===1?'Last offer remaining!':remaining<=6?'Only '+remaining+' of 10 offers remaining.':'Limited to the first 10 confirmed bookings in your area.'
 return {code:'NEIGHBOR',amount:50,name:'Neighborhood offer',benefit:'$50 off',label:'$50 off your first cleaning over $200. '+urgency+' Subject to availability at booking approval.'}
}
