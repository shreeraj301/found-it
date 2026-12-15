// All matches are inferred from imported postings. Keep the source row intact.
import {merchantKey,next} from './detect'
const month=d=>d.slice(0,7)
const daydiff=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000)
export const monthIndex=d=>Number(d.slice(0,4))*12+Number(d.slice(5,7))-1
export const monthStr=n=>new Date(Date.UTC(Math.floor(n/12),n%12,1)).toISOString().slice(0,7)
const countBy=(a,k)=>{let m=new Map();for(let v of a){let key=k(v);if(!m.has(key))m.set(key,[]);m.get(key).push(v)}return m}
const excluded=/\b(EMI|LOAN|RENT|INVESTMENT|INDEX SIP|SIP|INVEST|MORTGAGE|PAYROLL|SALARY|MUTUAL FUND|BROKERAGE|SETTLEMENT|TOP UP|RECHARGE|MERCH|ONE OFF|TEMPLATE|INVOICE ADDON|STOCK ORDER|ELECTRICITY|VERIFICATION|REIMB|REVERSAL|SAVINGS|TRANSFER|USAGE|FUEL|GROCERIES|AUTO LOAN|TICKET)\b/i
const known=[
 [/CHATGPT|CHAT GPT/i,'ChatGPT','AI tools'],[/\bOPEN ?AI[ *]*API\b/i,'OpenAI','AI tools'],[/CLAUDE/i,'Claude','AI tools'],[/PERPLEXITY/i,'Perplexity','AI tools'],[/MIDJOURNEY/i,'Midjourney','Creative tools'],
 [/NETFLIX/i,'Netflix','Entertainment'],[/SPOTIFY/i,'Spotify','Entertainment'],[/DISNEY PLUS/i,'Disney+','Entertainment'],[/ICLOUD/i,'iCloud','Storage'],[/GOOGLE ONE/i,'Google One','Storage'],[/DROPBOX/i,'Dropbox','Storage'],[/\b(?:(?:AMAZON|AMZN)[ *]*PRIME|PRIME (?:VIDEO|MEMBERSHIP))\b/i,'Amazon Prime','Shopping'],[/HEADSPACE/i,'Headspace','Health'],[/STRAVA/i,'Strava','Health'],[/PELOTON/i,'Peloton','Health'],[/\bYOUTUBE[ *]*MUSIC\b/i,'YouTube Music','Entertainment'],[/YOUTUBE/i,'YouTube Premium','Entertainment'],[/JIO ?FIBER/i,'JioFiber','Internet'],[/MICROSOFT 365/i,'Microsoft 365','Productivity'],[/ADOBE/i,'Adobe','Design'],[/FIGMA/i,'Figma','Design'],[/CANVA/i,'Canva','Design'],[/FRAMER/i,'Framer','Design'],[/GITHUB COPILOT/i,'GitHub Copilot','Developer tools'],[/CURSOR/i,'Cursor','Developer tools'],[/VERCEL/i,'Vercel','Developer tools'],[/EVERNOTE/i,'Evernote','Productivity'],[/NOTION/i,'Notion','Productivity'],[/ZOOM/i,'Zoom','Productivity']
]
const rates={weekly:52/12,monthly:1,quarterly:1/3,yearly:1/12,fortnightly:26/12,'four-weekly':13/12,'half-yearly':1/6}
const lengths={weekly:7,monthly:30.44,quarterly:91,yearly:365,fortnightly:14,'four-weekly':28,'half-yearly':182}
export const keyOf=t=>t.identity||merchantKey(t.description)
const pay=t=>(t.source||'Primary')+' · '+(t.channel||'Account')
const stamp=t=>t.postingId??(t.ref?JSON.stringify([t.source||"Primary",t.ref]):[t.date,t.description,t.amount,pay(t)].join('/'))
function schedule(rows){
 let gaps=rows.slice(1).map((t,i)=>daydiff(rows[i].date,t.date))
 if(!gaps.length)return
 let typical=gaps.slice().sort((a,b)=>a-b)[Math.floor(gaps.length/2)]
 if(gaps.length>=2&&gaps.filter(n=>n===28).length/gaps.length>=.8)return 'four-weekly'
 return Object.keys(lengths).find(k=>{const d=lengths[k],tol=[7,14,28].includes(d)?1:d<32?5:d<100?10:20
 return Math.abs(typical-d)<=tol&&gaps.filter(n=>Math.abs(n-d)<=tol).length/gaps.length>=.55})
}
export function inspect(d){
 const groups=new Map(), findings=[],services=[],tx=d.txns||[],asof=d.asof||tx.at(-1)?.date||'',sources=countBy(tx,t=>t.source||'Primary')
 const covered=new Map()
 for(let [name,rows] of sources){
 const ms=new Set(rows.map(t=>month(t.date))),gaps=[]
 for(let n=monthIndex(rows[0].date);n<=monthIndex(rows.at(-1).date);n++)if(!ms.has(monthStr(n)))gaps.push(monthStr(n))
 covered.set(name,{name,rows,gaps,ms})
 if(gaps.length&&ms.size>=3)findings.push({id:'coverage/'+name,type:'Coverage',level:1,title:'Missing statement months',name,sub:gaps.length+' months with no posted rows. Review coverage before assuming payments stopped.',rows:rows.filter((t,i)=>i&&monthIndex(t.date)-monthIndex(rows[i-1].date)>1),gaps})
 }
 const debit=tx.filter(t=>t.amount>0)
 for(let t of debit){
 const k=keyOf(t)
 if(!k||excluded.test(t.description)||/^P2P /i.test(t.description))continue
 const hit=known.find(a=>a[0].test(t.description))
 if(!hit&&/^POS /i.test(t.description))continue
 let identity=hit?.[1]||k
 if(!groups.has(identity))groups.set(identity,[])
 groups.get(identity).push(t)
 }
 for(let [identity,raw] of groups){
 raw.sort((a,b)=>a.date.localeCompare(b.date))
 const hit=known.find(a=>a[1]===identity)
 const id=merchantKey(raw[0].description),alias=d.aliases?.[id],name=alias||hit?.[1]||id.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase())
 if(!id)continue
 const uniformFX=raw.every(t=>t.fx===raw[0].fx&&t.original)
 const price=t=>uniformFX&&t.fx?Math.round(t.original*100):Math.round(t.amount*100)
 const levels=countBy(raw,t=>price(t))
 let rows=raw.filter(t=>levels.get(price(t)).length>=2)
 if(rows.length<2||(!d.cancelledAt?.[id]&&rows.length<raw.length*.55))continue
 let duos=[],omit=new Set()
 const byMonth=countBy(rows,t=>month(t.date)),weekly=schedule(rows)
 if(!['weekly','fortnightly','four-weekly'].includes(weekly)){
 const freq=countBy(rows,pay)
 for(let a of byMonth.values()){
 if(a.length<2)continue
 let pair=a.slice().sort((u,v)=>freq.get(pay(v)).length-freq.get(pay(u)).length)
 for(let t of pair.slice(1)){
 let u=pair[0]
 if(Math.abs(daydiff(u.date,t.date))<=10&&u.amount===t.amount&&(pay(u)!==pay(t)||u.date===t.date)){
 duos.push([u,t]);omit.add(t)
 }}
 }}
 let main=rows.filter(t=>!omit.has(t)), cadence=schedule(main)
 if(!cadence)continue
 if(!hit&&main.length<3&&cadence!=='yearly'&&!alias){
   if(!d.cancelledAt?.[id]){findings.push({id:'candidate/'+id,type:'Unknown',level:2,name,title:'Is this a subscription?',sub:'Only two matching charges. Identify a plan to include it in your total.',rows:main,s:{id,name,ambiguous:true}});continue}
 }
 const latest=main.at(-1)
 const matched=new Set(rows)
 const pending=raw.filter(t=>!matched.has(t)&&t.date>latest.date&&Math.abs(daydiff(latest.date,t.date)-lengths[cadence])<=5)
 const observed=raw.filter(t=>matched.has(t)||pending.includes(t)||t.date>d.cancelledAt?.[id])
 let last=main.at(-1),first=main[0],nextDate=next(pending.at(-1)?.date||last.date,cadence)
 let archived=daydiff(last.date,asof)>lengths[cadence]*1.65+4
 const ambiguous=!alias&&/AGGREGATOR|APPLE\.COM\/BILL|PAYMENT GATEWAY|MOBILE PAY|^PAYPAL|RAZORPAY/i.test(first.description)&&!hit
 let steps=[]
 for(let t of main){
 const v=price(t)/100
 if(steps.at(-1)?.v===v)steps.at(-1).count++
 else steps.push({v,date:t.date,count:1,row:t})
 }
 if(!hit&&steps.length>2&&steps.every(x=>x.count===1))continue
 let current=steps.at(-1),prev=steps.at(-2),increase=prev&&current.v>prev.v&&!last.fx
 let s={name,id,cadence,amount:last.amount,monthly:last.amount*rates[cadence],charges:observed,anchor:pending.at(-1)?.date||last.date,nextDate,steps,previousAmount:prev?.v,priceIncrease:!!increase,changedOn:prev?current.date:undefined,archived,ambiguous,category:hit?.[2],base:main,extra:[...omit],last,confidence:main.length>=3||cadence==="yearly"?1:0.65}
 const push=(type,level,title,sub,evidence,more={})=>findings.push({type,level,title,sub,rows:evidence,id:type+'/'+id,name,s,...more})
 if(ambiguous){push('Unknown',2,'Who billed you?',main.length+' payments share a pattern. The description does not identify a provider.',main);continue}
 services.push(s)
 if(d.status?.[id]==='excluded')continue
 if(duos.length){let extra=duos.map(a=>a[1]),total=extra.reduce((v,r)=>v+r.amount,0)
 push('Possible duplicate',1,'Two billing paths',duos.length+' paired '+(duos.length===1?'charge':'charges')+'. Check whether these paid for separate accounts.',duos.flat(),{value:total,duos})}
 if(pending.length&&!d.cancelledAt?.[id])push('New amount',1,'Check a different charge','A new amount appeared near the expected date. The estimate uses the last repeated rate.',pending)
 if(steps.length>1){
 let delta=(last.amount-first.amount)*rates[cadence]
 push('Price history',0,delta>0?'Your charge went up':delta<0?'Your charge went down':'Your price changed',steps.length-1+' rate '+(steps.length===2?'change':'changes')+' across '+main.length+' payments.',main,{delta:delta,value:Math.abs(delta),version:current.date})
 }
 if(uniformFX&&last.fx&&steps.length===1&&new Set(main.map(t=>t.amount)).size>1)push('Exchange rates',0,'Same plan, different totals','The original '+last.fx+' price stayed flat. The settled amounts changed.',main)
 if(['four-weekly','fortnightly','half-yearly'].includes(cadence))push('Schedule',0,cadence==='four-weekly'?'13 bills in a typical year':'An unusual schedule','Payments repeat '+cadence+'. Your monthly figure reflects that rhythm.',main)
 if(cadence==='monthly'){
 let gaps=[]
 for(let i=1;i<main.length;i++){
 let a=main[i-1],b=main[i],ms=covered.get(a.source||'Primary')?.ms
 if(a.source!==b.source)continue
 for(let n=monthIndex(a.date)+1;n<monthIndex(b.date);n++)if(ms?.has(monthStr(n)))gaps.push(monthStr(n))
 }
 if(gaps.length)push('Billing gap',1,'A break in billing',gaps.length+' months have other account activity but no matching charge. Check for a pause.',main,{gaps})
 }
 if(!archived&&main.length>=6&&!d.status?.[id]?.match(/keep|cancelled/)&&!steps.slice(1).length)
 push('Usage',2,'Still using '+name+'?',main.length+' payments since '+first.date+'. Only you can tell whether it’s worth keeping.',main,{value:main.reduce((n,t)=>n+t.amount,0)})
 const cutoff=d.cancelledAt?.[id]
 if(cutoff){const after=s.charges.filter(t=>t.date>cutoff&&!(d.splits?.[id]&&s.extra.includes(t)))
 if(after.length)push('After cancellation',0,'Charged after cancellation',after.length+(after.length===1?' payment':' payments')+' after the date you recorded, '+cutoff+'. Check for a restart or a final invoice.',after,{value:after.reduce((n,t)=>n+t.amount,0),version:after.at(-1).date})}
 }

 for(const f of findings.filter(x=>x.type==='Possible duplicate')){
   const s=f.s
   if(!(d.splits?.[s.id]??(d.decisions?.[f.id+'@'+f.rows.at(-1).date]==='Separate plans')))continue
   for(const [channel,extra] of countBy(s.extra,pay)){
     if(extra.length<2||s.base.some(t=>pay(t)===channel))continue
     const id=s.id+'::'+channel
     const part=inspect({txns:extra,asof,cancelledAt:{[s.id]:d.cancelledAt?.[id]}}).services[0]
     if(!part)continue
     s.charges=s.charges.filter(t=>!extra.includes(t))
     services.push({...part,id,name:s.name+' · '+channel})
     const after=extra.filter(t=>t.date>d.cancelledAt?.[id])
     if(after.length)findings.push({id:'After cancellation/'+id,s:services.at(-1),type:'After cancellation',level:0,name:s.name,title:'Charged after cancellation',sub:channel,rows:after})
   }
 }
 for(let cat of ['AI tools','Storage','Developer tools','Design']){
 let users=services.filter(s=>s.category===cat&&d.status?.[s.id]!=='excluded')
 let timeline=countBy(users.flatMap(s=>s.base.map(t=>({s,t}))),a=>month(a.t.date))
 let window=[...timeline].sort((a,b)=>b[1].length-a[1].length||b[0].localeCompare(a[0]))[0]
 if(!window||new Set(window[1].map(a=>a.s.id)).size<2)continue
 const names=[...new Set(window[1].map(a=>a.s.name))]
 findings.push({type:'Overlap',level:1,name:cat,id:'overlap/'+cat,title:names.length+' plans in one month',rows:window[1].map(a=>a.t),sub:names.join(', ')+' billed in '+window[0]+'. Compare what you use before deciding.'})
 }
 const credits=tx.filter(t=>t.amount<0),taken=new Set()
 const refunds=[]
 for(let row of debit){
 let pool=credits.filter(t=>/REFUND|REVERSAL|RETURN|CREDIT NOTE/i.test(t.description)&&t.date>=row.date&&!taken.has(t)&&t.source===row.source&&merchantKey(t.description.replace(/REFUND|REVERSAL|RETURN/ig,''))===merchantKey(row.description.replace(/ORDER|PURCHASE/ig,'')))
 const request=d.claims?.[stamp(row)]
 if(!request&&!pool.length)continue
 let got=[],received=0,expected=request?.amount??row.amount
 for(let c of pool){
 if(received-c.amount>expected+.005)continue
 let closer=debit.some(x=>x.source===row.source&&x.date>row.date&&x.date<=c.date&&merchantKey(x.description)===merchantKey(row.description))
 if(closer)continue
 got.push(c);taken.add(c);received-=c.amount
 }
 if(!got.length&&!request)continue
 const balance=Math.round((expected-received)*100)/100
 const due=request?.due,late=due&&got.at(-1)?.date>due
 const info={name:row.description,type:'Refund',level:request?0:1,title:balance>0?(received?'Partial credit':due&&asof>due?'Refund overdue':'Awaiting a credit'):late?'Refund arrived late':got.length>1?'Split credit matches':'Credit matches the debit',id:'refund/'+stamp(row),version:got.length,sub:request?'Expected by '+due+'. Checked through '+asof+'.':'Matched by merchant and date. Confirm the expected amount and due date.',rows:[row,...got],value:balance||received,received,expected,due}
 findings.push(info);refunds.push(info)
 }
 for(let t of credits.filter(t=>/REIMB/i.test(t.description)))findings.push({name:'Reimbursement',type:'Credit',level:1,id:'credit/'+stamp(t),title:'A reimbursement was posted',sub:'Kept separate from your subscription prices. Check the source before counting it.',rows:[t],value:-t.amount})
 const order=['After cancellation','Possible duplicate','Refund','Price history','Unknown','Coverage','Billing gap','Schedule','Overlap','Exchange rates','Usage','Credit']
 for(let f of findings){f.key=f.id+'@'+(f.version??f.rows.at(-1)?.date??'');f.decision=d.decisions?.[f.key]}
 findings.sort((a,b)=>order.indexOf(a.type)-order.indexOf(b.type)||b.rows.length-a.rows.length)
 return {services,findings,covered,refunds,credits}
}
export {stamp,pay,rates}
