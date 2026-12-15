function ascii(s){let out=[],n=0,k=0;for(let a of s.split('~')[0]){if(a==='z'){out.push(0,0,0,0);continue}if(/\s/.test(a))continue;n=n*85+a.charCodeAt(0)-33;if(++k===5){out.push(n>>>24,n>>>16&255,n>>>8&255,n&255);n=k=0}}if(k){for(let i=k;i<5;i++)n=n*85+84;out.push(...[n>>>24,n>>>16&255,n>>>8&255,n&255].slice(0,k-1))}return new Uint8Array(out)}

async function inflate(bytes,format,limit=1500000){
 const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream(format)).getReader()
 let chunks=[],len=0
 for(;;){const {value,done}=await reader.read();if(done)break
 if((len+=value.length)>limit){await reader.cancel();throw Error('Document is too large to read safely.')}chunks.push(value)}
 return new Uint8Array(await new Blob(chunks).arrayBuffer())
}
export async function unpack(b64){return new TextDecoder().decode(await inflate(Uint8Array.from(atob(b64),a=>a.charCodeAt(0)),'gzip',5000000))}
const raw=b=>new TextDecoder('windows-1252').decode(b)
const months='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
function dateStr(d){
 if(/^\d{4}-\d\d-\d\d$/.test(d))return d
 let [a,b,y]=d.split(/[-/ ]/);if(months.includes(b))b=String(months.indexOf(b)+1).padStart(2,'0')
 else if(d.includes('/'))[a,b]=[b,a]
 return [y,b,a].join('-')
}
const num=s=>Math.round(Number(s.replace(/[(),+]/g,''))*100)
// Explicit signs keep credit-only PDFs from being inferred as positive expenses.
export const statementHeader='Date,Description,Signed amount,Balance,Reference,Currency,Channel,Original Amount,Original Currency,FX Rate'
export async function extract(bytes){
 const text=raw(bytes)
 if(text.includes('/Encrypt'))throw Error('This PDF is password protected. Import its matching CSV or an unlocked text copy.')
 const fail=()=>{throw Error('This layout could not be reconciled. Use a CSV instead. No rows imported.')}
 const pages=[...text.matchAll(/\/Contents\s+(\d+)\s+0\s+R/g)]
 if(/\/Subtype\s*\/Image\b/.test(text))throw Error('This PDF contains scanned pages or images. Choose its CSV for complete coverage.')
 if(!pages.length||pages.length>350)fail()
 let csv=[statementHeader],size=0
 let objects=new Map([...text.matchAll(/(?:^|\n)(\d+) 0 obj\b([\s\S]*?)endobj/g)].map(m=>[m[1],m[2]]))
 for(const [,ref] of pages){
 let obj=objects.get(ref)||'',stream=obj.match(/\bstream\r?\n([\s\S]*?)endstream/)?.[1]
 if(!stream||!obj.includes('/ASCII85Decode')||!obj.includes('/FlateDecode'))fail()
 let str=raw(await inflate(ascii(stream),'deflate'))
 if((size+=str.length)>30000000)fail()
 let a=[...str.matchAll(/\((.*?)\)\s*Tj/g)].map(m=>m[1].replace(/\\001/g,'•').replace(/\\([()\\])/g,'$1'))
 const info=a.join(' ').match(/Page opening ([\d,.-]+)\s*\|\s*Page closing ([\d,.-]+)\s*\|\s*([A-Z]{3})/)
 if(!info)fail()
 let prev=num(info[1]),i=a.indexOf('RUNNING BALANCE')+1,rows=0
 if(!i)fail()
 while(i+4<a.length){
 const [day,desc,meta,amt,bal]=a.slice(i,i+5),date=dateStr(day)
 if(!/^\d{4}-\d\d-\d\d$/.test(date))fail()
 let [reference,channel='',fx='']=meta.split(/\s+\/\s+/),[cur='',v='',,rate='']=fx.split(' ')
 let balance=num(bal),signed=balance-prev
 if(Math.abs(signed)!==Math.abs(num(amt)))fail()
 csv.push([date,desc,signed/100,balance/100,reference,info[3],channel,v,cur,rate].map(x=>'"'+String(x).replaceAll('"','""')+'"').join(','))
 prev=balance;i+=5;rows++
 }
 if(!rows||prev!==num(info[2]))fail()
 }
 return csv.join('\n')
}