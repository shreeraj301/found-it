import {detect,merchantKey,splitRow,type Sub,type Txn} from './detect'
export const cycles=['monthly','quarterly','yearly','weekly']
export const factor=(c:string)=>[1,1/3,1/12,52/12][cycles.indexOf(c)]
export const currencies=['USD','INR','EUR','GBP','CAD','AUD']
export const working=(s:string)=>s!=='excluded'&&s!=='cancelled'
export const iso=(d:Date)=>d.toISOString().slice(0,10)
export function next(date:string,c:string,n=1){
 const d=new Date(date+'T00:00Z')
 if(c==='weekly')d.setUTCDate(d.getUTCDate()+7*n)
 else {const day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+n*({monthly:1,quarterly:3,yearly:12}[c]||1))
 const last=new Date(d);last.setUTCMonth(last.getUTCMonth()+1);last.setUTCDate(0);d.setUTCDate(Math.min(day,last.getUTCDate()))}
 return iso(d)
}
export function items(d:any){
 return [...detect(d.txns),...(d.manual||[])].map(s=>({...s,category:s.category||({'ADOBE':'Design','SPOTIFY USA':'Entertainment','NETFLIX':'Entertainment','AMAZON PRIME':'Shopping','PELOTON MEMBERSHIP':'Health','HEADSPACE':'Health','ICLOUD STORAGE':'Storage'} as Record<string,string>)[s.id]||'Uncategorised',...d.meta?.[s.id],sample:d.sample,nextDate:s.manual||d.sample?s.nextDate:next(s.charges.at(-1).date,s.cadence)})).sort((a,b)=>b.monthly-a.monthly)
}
export function read(text:string){
 const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/).filter(x=>x.trim())
 if(lines.length<2||lines.length>20001)throw Error('Choose a CSV with a header and 1 to 20,000 transactions.')
 const first=lines.findIndex(l=>/date/i.test(l)&&splitRow(l).length>=3)
 const [h,...rows]=lines.slice(Math.max(0,first)).map(splitRow)
 if(!rows.length||h.length<3||h.length>100)throw Error('Check the date, description and amount columns.')
 const col=(r:RegExp,f:number)=>{let j=h.findIndex(t=>r.test(t));return j<0?f:j}
 let a=col(/withdrawal|debit(?!.*credit)/i,col(/^amount|transaction amount/i,2))
 let map=[col(/date/i,0),col(/description|merchant|payee|narration|details|particular|memo|name/i,1),a,col(/^credit|deposit/i,h.length)]
 let dayFirst=rows.some(r=>/^(1[3-9]|[23]\d|30|31)[/.-]/.test(r[map[0]]))
 return {h,rows,map,dayFirst,positive:/withdrawal|debit/i.test(h[a])||!rows.some(r=>/[-(]/.test(r[a])),inr:/₹|\bINR\b|UPI[/-]/i.test(text)}
}
function amount(v=''){
 const s=v.replace(/INR|USD|CAD|AUD|EUR|GBP|[,\s₹$€£]/gi,'').replace(/^\((.+)\)$/,'-$1')
 return /^[-+]?\d+(\.\d+)?$/.test(s)?Number(s):0
}
export function convert(rows:string[][],map:number[],dayFirst:boolean,positive:boolean){
 const [di,mi,ai,ci]=map,out:Txn[]=[]
 if(new Set(map).size<4)return out
 for(const r of rows){
 const m=r[di]?.match(/^(\d{1,4})[-/.](\d\d?)[-/.](\d{1,4})$/)
 if(!m)continue
 let [,a,b,c]=m
 const [y,mo,d]=a.length===4?[a,b,c]:[c.length===2?'20'+c:c,dayFirst?b:a,dayFirst?a:b]
 const date=y+'-'+mo.padStart(2,'0')+'-'+d.padStart(2,'0')
 let cost=amount(r[ai])*(positive?1:-1)
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||iso(new Date(date))!==date||!r[mi]||amount(r[ci])||!Number.isFinite(cost)||cost<=0)continue
 out.push({date,amount:cost,description:r[mi]})
 }
 return out
}
export function merge(old:any,rows:Txn[],currency:string){
 if(!rows.length)throw Error('No valid expenses. Check the date format and amount sign.')
 if(old.currency&&old.currency!==currency)throw Error('Choose '+old.currency+' to keep different currencies separate.')
 const key=(t:Txn)=>JSON.stringify([t.date,t.description.trim().toUpperCase(),t.amount])
 const n=new Map<string,number>()
 for(let t of old.txns)n.set(key(t),(n.get(key(t))||0)+1)
 const added=rows.filter(t=>{let k=key(t),v=n.get(k)||0;if(!v)return true;n.set(k,v-1);return false})
 if(!added.length)throw Error('These transactions are already in your statement.')
 let txns=old.txns.concat(added).sort((a,b)=>a.date.localeCompare(b.date))
 let asof=txns.at(-1).date,flags={...old.flags},status={...old.status},changes:string[]=[]
 const prev=items(old),fresh=detect(txns)
 const flag=(s:Sub,msg:string)=>{if(status[s.id]==='excluded')return;flags[s.id]=msg;status[s.id]='active';changes.push(s.name+' · '+msg)}
 for(let s of fresh){
 let p=prev.find(x=>x.id===s.id)
 if(!p&&old.txns.length)changes.push(s.name+' · New recurring payment')
 if(p&&p.amount!==s.amount){changes.push(s.name+' · '+p.amount.toFixed(2)+' → '+s.amount.toFixed(2)+' '+currency);if(status[s.id]==='keep')status[s.id]='active'}
 let dates=new Set<string>()
 for(let t of s.charges){if(dates.has(t.date)){flag(s,'Two recurring payments on the same date. Check both charges.');break}dates.add(t.date)}
 if(old.txns.length&&p&&s.nextDate<asof&&s.charges.at(-1)?.date===p.charges.at(-1)?.date)changes.push(s.name+' · Expected payment missing. Check statement coverage.')
 if(status[s.id]==='cancelled'&&added.some(t=>merchantKey(t.description)===s.id&&t.date>(old.cancelledAt?.[s.id]||old.asof||'')))flag(s,'Another charge appeared after you marked this cancelled. Check the payment before deciding.')
 }
 for(let p of prev)if(!p.manual&&!fresh.some(s=>s.id===p.id)&&working(status[p.id]))changes.push(p.name+' · No longer detected. Review the statement range.')
 return {...old,txns,status,flags,currency,asof,changes,importedAt:new Date().toISOString()}
}
