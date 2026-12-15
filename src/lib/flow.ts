import type {Workspace,Imported,Posting,Service} from './model'
import {splitRow,type Txn} from './detect'
export const cycles=['monthly','quarterly','yearly','weekly','four-weekly','fortnightly','half-yearly']
export const factor=(c:string)=>rates[c]
export const currencies=['USD','INR','EUR','GBP','CAD','AUD']
export const working=(s:string)=>s!=='excluded'&&s!=='cancelled'
export const iso=(d:Date)=>d.toISOString().slice(0,10)
import {next} from './detect'
export {next}
export function read(text:string){
 const lines:string[]=[]
 let quoted=false,start=0
 text=text.replace(/^\uFEFF/,'')
 for(let i=0;i<=text.length;i++){
   if(text[i]==='"') quoted=!quoted
   if(!quoted && (i===text.length||text[i]==='\n')){
     const line=text.slice(start,i).trim()
     if(line)lines.push(line)
     start=i+1
   }
 }
 if(quoted)throw Error('Unclosed quotation mark in the statement.')
 const first=lines.findIndex(l=>/date/i.test(l)&&/[,;\t]/.test(l))
 const records=lines.slice(Math.max(0,first))
 if(records.length<2||records.length>20001)throw Error('Choose a CSV with a header and 1 to 20,000 transactions.')
 const sep=[',',';','\t'].sort((a,b)=>splitRow(records[0],b).length-splitRow(records[0],a).length)[0]
 const [h,...rows]=records.map(l=>splitRow(l,sep))
 if(rows.some(r=>r.length!==h.length))throw Error('Column count differs at record '+(rows.findIndex(r=>r.length!==h.length)+2)+'. Check delimiters and quotes.')
 if(!rows.length||h.length<3||h.length>100)throw Error('Check the date, description and amount columns.')
 const col=(r:RegExp,f:number)=>{let j=h.findIndex(t=>r.test(t));return j<0?f:j}
 let a=col(/withdrawal|debit(?!.*credit)/i,col(/^(?:signed )?amount|transaction amount/i,2))
 let map=[col(/date/i,0),col(/description|merchant|payee|narration|details|particular|memo|name/i,1),a,col(/^credit|deposit/i,h.length)]
 let dayFirst=rows.some(r=>/^(1[3-9]|[23]\d|30|31)[/.-]/.test(r[map[0]]))
 const currency=rows[0][col(/^currency$/i,-1)]?.toUpperCase();const ambiguous=!dayFirst&&rows.some(r=>/^\d{1,2}[/.-]\d{1,2}[/.-]/.test(r[map[0]]))&&!rows.some(r=>/^\d{1,2}[/.-](1[3-9]|[23]\d)[/.-]/.test(r[map[0]]))
 return {h,rows,map,dayFirst,currency,ambiguous,positive:/withdrawal|debit/i.test(h[a])||(!/^signed amount$/i.test(h[a])&&!rows.some(r=>/[-(]/.test(r[a]))),inr:currency?currency==='INR':/₹|\bINR\b|UPI[/-]/i.test(text)}
}
function amount(v=''){
 let s=v.replace(/INR|USD|CAD|AUD|EUR|GBP|[\s₹$€£]/gi,'').replace(/^\((.+)\)$/,'-$1')
 if(!s)return 0
 if(/^[+-]?(?:\d+|\d{1,3}(?:\.\d{3})+),\d{1,2}$/.test(s))s=s.replaceAll('.','').replace(',','.')
 if(!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,2})?$/.test(s))throw Error('Check amount “'+v.slice(0,35)+'” before importing.')
 return Number(s.replaceAll(',',''))
}
export function convert(rows:string[][],map:number[],dayFirst:boolean,positive:boolean,h:string[]=[]){
 const field=(l:string)=>h.findIndex(x=>x.toLowerCase()===l),ref=field("reference"),channel=field("channel"),orig=field("original amount"),fx=field("original currency"),curr=field("currency"),bal=field("balance")
 const [di,mi,ai,ci]=map,out:Txn[]=[]
 if(new Set(map).size<4)return out
 for(const r of rows){
 const m=r[di]?.match(/^(\d{1,4})[-/.](\d\d?)[-/.](\d{1,4})$/)
 if(!m)continue
 let [,a,b,c]=m
 const [y,mo,d]=a.length===4?[a,b,c]:[c.length===2?'20'+c:c,dayFirst?b:a,dayFirst?a:b]
 const date=y+'-'+mo.padStart(2,'0')+'-'+d.padStart(2,'0')
 let cost=amount(r[ci])?-Math.abs(amount(r[ci])):amount(r[ai])*(positive?1:-1)
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||iso(new Date(date))!==date||!r[mi]||!Number.isFinite(cost)||cost===0)continue
 out.push({date,amount:cost,description:r[mi],ref:r[ref],channel:r[channel],currency:r[curr]?.toUpperCase(),balance:r[bal]?amount(r[bal]):undefined,original:Math.abs(amount(r[orig])),fx:r[fx]})
 }
 return out
}

import {inspect,rates,monthIndex} from './ledger'
export function findBalanceMismatch(rows:Txn[],opening?:number){
 return rows.find((row,i)=>{
   const previous=i?rows[i-1].balance:opening
   if(previous==null||row.balance==null)return false
   if(i&&monthIndex(row.date)-monthIndex(rows[i-1].date)>1)return false
   return Math.abs(previous-row.amount-row.balance)>.005
 })
}
export function items(d:Workspace,report=inspect(d)):Service[]{
 return [...report.services,...(d.manual||[])].map(s=>({...s,...d.meta?.[s.id],sample:d.sample,nextDate:s.nextDate})).sort((a,b)=>b.monthly-a.monthly)
}
export function merge(old:Workspace,rows:Posting[],currency:string,source='Primary',file='Statement'):Imported{
 if(!rows.length)throw Error('No valid transactions. Check the date format and amount columns.')
 if(old.currency&&old.currency!==currency)throw Error('This workspace uses '+old.currency+'. Start a separate session for '+currency+'.')
 if(rows.some(t=>t.currency&&t.currency!==currency))throw Error('The settlement currency in the file must match '+currency+'.')
 const key=(t:Posting)=>JSON.stringify([t.source||'Primary',t.ref||'',t.date,t.description.trim().toUpperCase(),t.amount,t.channel||''])
 const n=new Map<string,number>()
 for(let t of old.txns)n.set(key(t),(n.get(key(t))||0)+1)
 const id=crypto.randomUUID(),seen=new Set(),added:Posting[]=rows.map(t=>({...t,source,batch:id})).filter(t=>{let k=key(t),v=n.get(k)||0;if(t.ref&&seen.has(k))return false;seen.add(k);if(!v)return true;n.set(k,v-1);return false})
 if(!added.length)throw Error('Already imported. No new transactions for this account.')
 const refs=new Set(old.txns.filter((t:Posting)=>t.ref).map((t:Posting)=>JSON.stringify([t.source||'Primary',t.ref])))
 for(const t of added)if(t.ref){
   const ref=JSON.stringify([source,t.ref])
   if(refs.has(ref))t.postingId=key(t)
   refs.add(ref)
 }
 let txns=old.txns.concat(added).sort((a,b)=>a.date.localeCompare(b.date))
 const asof=txns[txns.length-1].date, changes:string[]=[],status={...old.status},flags={...old.flags}
 const data={...old,txns,status,flags,currency,asof,changes,importedAt:new Date().toISOString(),imports:[...(old.imports||[]),{id,source,file,date:new Date().toISOString(),count:added.length,skipped:rows.length-added.length}]}
 if(old.txns.length){
 const before=items(old),report=inspect(data)
 for(const s of report.services){
 const prev=before.find(t=>t.id===s.id)
 if(!prev)changes.push(s.name+' · Newly detected')
 else if(s.amount!==prev.amount&&!s.last.fx){changes.push(s.name+' · '+prev.amount.toFixed(2)+' → '+s.amount.toFixed(2)+' '+currency);if(status[s.id]==='keep')status[s.id]='active'}
 }
 for(const f of report.findings)if(f.type==='After cancellation'&&f.rows.some(r=>r.batch===id)){flags[f.s.id]=f.sub;changes.push(f.name+' · '+f.sub)}
 }
 const shared=added.filter(t=>t.postingId)
 if(shared.length)changes.unshift('Shared references · '+shared.length+' distinct postings kept. Compare charges and refunds before confirming.')
 return data
}
export function removeImport(data:Workspace,id:string){
 const txns=data.txns.filter(t=>t.batch!==id)
 return {...data,txns,asof:txns.at(-1)?.date,imports:(data.imports||[]).filter(b=>b.id!==id),flags:{},changes:[]}
}