import {splitRow} from './lib/detect'
import {Brand,brands,brandKey,Choose,MonthPicker,DateField,FileButton,Suggest,Appearance,LogoPicker,ask} from './Controls'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Session, Conflict, hasVault, wipeVault } from './lib/vault';
import { detect, parseCSV, type Sub, type Txn } from './lib/detect';
import { SAMPLE_CSV } from './lib/sample';
import { NOTE, interviews, journey } from './lib/research';

import {working,factor,cycles,currencies,iso,next,items,read,convert,merge,findBalanceMismatch} from './lib/flow'

import type { Workspace as Data, Imported, Posting, Service, Detected, Finding, PriceChange, Report, PlanFields, Pricing, PlanOptions, Trial } from './lib/model'
import type { ScanPage } from './lib/importer'
import type { LucideIcon } from 'lucide-react'

type Go = (page:string, target?:{id:string; nextDate?:string})=>void
type Update = (data:Data, message?:string, where?:string, undoable?:boolean)=>Promise<void>
type Mark = (key:string,status:string,date?:string)=>void
type Cancel = (key:string)=>void
type ReadStatement = (text:string,filename:string)=>void
type ScanDraft = {csv:string;name:string;scans:ScanPage[]}
type FileDraft = ReturnType<typeof read> & {filename:string}
type Draft = {name:string;cost:number|string;cycle:number;date?:string}
type Edit = PlanFields & Partial<Pricing>
type PageProps = {
  data:Data
  report:Report
  go:Go
  update:Update
  asof:string
  id:string
  page:string
  all:Service[]
  subs:Service[]
  s?:Service
}
type Section<K extends keyof PageProps> = Pick<PageProps,K>
type ViewState = {
  Subscriptions:{filter:number;cycle:number;cat:number;q:string;search:boolean;order:number;annual:boolean;all?:boolean}
  Discover:{filter:number}
  Spending:{index:number;period:number;compare:number|null;group?:boolean}
  Savings:{ids:string[];review:boolean}
  Renewals:{start:string;range:number;list:boolean;chosen:string;annualOnly:boolean;dir?:number}
}
type Controls<K extends keyof ViewState> = {p:ViewState[K];P:(delta:Partial<ViewState[K]>)=>void}
type DashboardProps = Section<'report'|'subs'> & {
  mode:string;status:Data['status'];onStatus:Mark;onCancel:Cancel;onReimport:()=>void
  open:Go;flags:Record<string,string>;annual:boolean;onAnnual:()=>void;order:number
  tools:ReactNode;shownRows:Service[];reviewAll?:boolean;showAll:()=>void
}
type CalendarEntry={date:string;s:Service|Trial;trial?:boolean}
type AnalysisProps = Section<'data'|'report'|'go'>
type EditProps={s?:Service;save:(v:Edit)=>void;asof:string}
type Route = ReturnType<typeof route> & {sample:boolean}

type Status=string
type View='home'|'research'
const EMPTY:Data={txns:[],status:{}}
const orders=['monthly cost','renewal date','name']
let unit='USD'
const money=(n:number)=>n.toLocaleString(unit==='INR'?'en-IN':'en-US',{style:'currency',currency:unit})
const fmtDate=(s:string)=>new Date(s+'T00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'})
const per:Record<string,string>={'four-weekly':'4 weeks',fortnightly:'2 weeks','half-yearly':'6 months',weekly:'wk',monthly:'mo',quarterly:'qtr',yearly:'yr'}
const stagger=(i:number)=>({'--i':i}) as CSSProperties
const sum=<K extends string>(arr:Record<K,number>[],key:K)=>arr.reduce((n,x)=>n+x[key],0)
function download(content:string,name:string,type='application/json'){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
function useFocus(){useEffect(()=>{
 const last=document.activeElement as HTMLElement,box=document.querySelector('[role=dialog]') as HTMLElement
 if(!box)return
 box.focus({preventScroll:true})
 const trap=(e:KeyboardEvent)=>{if(e.key!=='Tab')return
 let a=Array.from(box.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select,a[href]')).filter(x=>x.offsetWidth),first=a[0],end=a.at(-1)
 if(e.shiftKey&&(document.activeElement===first||document.activeElement===box)){e.preventDefault();end?.focus()}
 else if(!e.shiftKey&&document.activeElement===end){e.preventDefault();first?.focus()}}
 document.addEventListener('keydown',trap)
 return ()=>{document.removeEventListener('keydown',trap);last?.focus({preventScroll:true})}
},[])}
function sampleData(){return {...merge(EMPTY,parseCSV(SAMPLE_CSV),'USD'),sample:true}}
function Mapping({file,base,apply}:{file:FileDraft;base:Data;apply:(d:Imported)=>void}){
 const [source,setSource]=useState(base.imports?.at(-1)?.source||'Primary')
 const [map,M]=useState(file.map),[day,D]=useState(+file.dayFirst),[pos,P]=useState(+file.positive),[cur,C]=useState(base.currency?currencies.indexOf(base.currency):currencies.includes(file.currency)?currencies.indexOf(file.currency):file.inr?1:0)
 const [confirmed,confirm]=useState(!file.ambiguous)
 const [acceptSkipped,accept]=useState(false)
 useEffect(()=>accept(false),[map,day,pos])
 const parsed=useMemo(()=>{try{return {rows:convert(file.rows,map,!!day,!!pos,file.h),error:''}}catch(e){return {rows:[],error:String(e)}}},[map,day,pos])
 const rows=parsed.rows
 const result=useMemo(()=>{try{return merge(base,rows,currencies[cur],source.trim()||'Primary',file.filename)}catch(e){return e instanceof Error?e.message:String(e)}},[base,rows,cur,source])
 const pairs=useMemo(()=>typeof result==='string'?[]:(result.manual||[]).flatMap(m=>{const hits=inspect(result).services.filter(s=>s.name.toLowerCase().split(' ')[0]===m.name.toLowerCase().split(' ')[0]&&Math.abs(s.amount-m.amount)<0.01&&s.cadence===m.cadence);return hits.length===1?[{m,s:hits[0]}]:[]}),[result])
 const [links,L]=useState<string[]>([])
 function submit(){if(typeof result==='string')return;let d={...result,manual:[...result.manual||[]],meta:{...result.meta},status:{...result.status}}
 for(const {m,s} of pairs)if(links.includes(m.id)){d.manual=d.manual.filter(x=>x.id!==m.id);d.meta[s.id]={name:m.name,category:m.category,notes:m.notes,logo:m.logo};if(d.options?.[m.id])d.options={...d.options,[s.id]:d.options[m.id]};if(!d.status[s.id]&&d.status[m.id])d.status[s.id]=d.status[m.id]}
 apply(d)}
 return <div className="split equal"><div className="formBlock"><h2 className="heading">Match your columns</h2><label>Account name<Suggest sources={[...new Set((base.imports||[]).map(b=>b.source))]} aria-describedby="account-hint" initial={source} placeholder="Primary" maxLength={48} onValue={setSource}/></label><small id="account-hint" className="fine fieldHint">Reuse the same name for this account to avoid counting repeat imports.</small><div className="fields">{['Date','Merchant','Amount or debit','Credit'].map((x,i)=><Choose key={x} label={x} choices={i===3?[...file.h,'None']:file.h} value={map[i]} set={n=>M(map.map((v,j)=>i===j?n:v))}/>)}
 <Choose label="Date order" choices={['Month first','Day first']} value={day} set={n=>{D(n);confirm(true)}}/><Choose label="Currency" choices={currencies} value={cur} set={C}/></div>
 <Choose label="Expenses" choices={['Negative amounts','Positive amounts']} value={pos} set={P}/>
 </div><div className="formBlock"><h2 className="heading">Statement preview</h2><p className="fine">{countTitle(rows.filter(r=>r.amount>0).length,'debit')} · {countTitle(rows.filter(r=>r.amount<0).length,'credit')} · {file.rows.length-rows.length} skipped. {file.filename}</p>
 {file.ambiguous&&!confirmed&&<button className="btn-outline" onClick={()=>confirm(true)}>Confirm {day?'day':'month'} first for {file.rows[0][map[0]]}</button>}
 {file.rows.length>rows.length&&!parsed.error&&<div role="alert"><details><summary>Review omitted records</summary>{file.rows.map((r:string[],i:number)=>convert([r],map,!!day,!!pos,file.h).length?null:<p key={i}>Row {i+2} · {!r[map[1]]?'Missing merchant':!Number(r[map[2]])&&!r[map[3]]?'Check amount':'Check date or amount'} · {r.slice(0,4).join(' · ')}</p>).filter(Boolean).slice(0,50)}</details><label><input type="checkbox" checked={acceptSkipped} onChange={e=>accept(e.target.checked)}/> Continue without the skipped rows</label></div>}
 {rows.slice(0,5).map((r,i)=><div className="entry" key={i}><span>{r.description}<small>{r.date}</small></span>{r.amount<0?"+":"−"}{Math.abs(r.amount).toFixed(2)}</div>)}
 {typeof result==='string'?<p role="alert">{parsed.error||result}</p>:<><p>{countTitle(result.txns.length-base.txns.length,'new transaction')} · {rows.length-result.txns.length+base.txns.length} already imported</p>
 {result.changes.map((s,i)=><small key={i}>{s}</small>)}{pairs.map(({m,s})=><button key={m.id} className="entry" aria-pressed={links.includes(m.id)} onClick={()=>L(links.includes(m.id)?links.filter(x=>x!==m.id):[...links,m.id])}><i>{links.includes(m.id)?'✓':''}</i><span>Link {m.name} to {s.name}<small>Combine the manual entry and matching charge so it counts once.</small></span></button>)}<button className="btn-primary" disabled={!confirmed||(!acceptSkipped&&file.rows.length>rows.length)} onClick={submit}>Review statement</button></>}</div>
 </div>
}
function Editor({s,save,asof,onDraft}:EditProps & {onDraft:(d:Partial<Draft>)=>void}){
 const [cycle,c]=useState(s?cycles.indexOf(s.cadence):0)
 return <form className="editor" onInput={e=>onDraft(Object.fromEntries(new FormData(e.currentTarget)))} onSubmit={e=>{e.preventDefault();let f=Object.fromEntries(new FormData(e.currentTarget)),name=String(f.name).trim()
 if(!name)return
 const cadence=cycles[cycle],amount=+f.cost
 save({name,category:String(f.category||'Uncategorised'),notes:String(f.notes||''),...(!s||s.manual?{amount,cadence,nextDate:String(f.date),monthly:amount*factor(cadence)}:{})})}}>
 <label>Service<Suggest required name="name" maxLength={64} pattern=".*[^ ].*" initial={s?.name}/></label>
 {(!s||s.manual)&&<><div className="fields"><label>Cost ({unit})<input type="number" name="cost" required min=".01" max="99999999" step=".01" defaultValue={s?.amount} className="input"/></label><Choose label="Frequency" choices={cycles} value={cycle} set={i=>{c(i);onDraft({cycle:i})}}/></div><DateField label="Next payment" name="date" min={asof} initial={s?.nextDate}/></>}
 <label>Category<input name="category" className="input" maxLength={32} defaultValue={s?.category}/></label><label>Notes<input name="notes" className="input" maxLength={240} defaultValue={s?.notes}/></label><button className="btn-primary">Save subscription</button></form>
}
function Backup({session,data,restore}:{session:Session|null;data:Data;restore:(d:Data)=>void}){
 const [error,E]=useState(''),[file,F]=useState<File>(),[pass,P]=useState('')
 return <><p>Statements stay in this browser. There is no passphrase recovery. Keep your encrypted backup and passphrase separately.</p>
 {session&&<button className="btn-secondary" onClick={async()=>{try{const r=await session.pack(data);download(JSON.stringify({version:1,salt:[...r.salt],iv:[...r.iv],data:[...new Uint8Array(r.data)]}),'Found-it-backup.json')}catch{E('Unable to create backup.')}}}>Download encrypted backup</button>}
 <FileButton label="Restore an encrypted backup" accept=".json" onChange={e=>F(e.target.files?.[0])}/>
 {file&&<><label>Backup passphrase<input className="input" type="password" value={pass} onChange={e=>P(e.target.value)}/></label><button className="btn-primary" onClick={async()=>{try{
 if(file.size>40000000)throw Error()
 let v=JSON.parse(await file.text());if(v.version!==1||!Array.isArray(v.data))throw Error()
 let r=await Session.decode<Data>(pass,{salt:Uint8Array.from(v.salt),iv:Uint8Array.from(v.iv),data:Uint8Array.from(v.data).buffer})
 if(!Array.isArray(r.data.txns)||!r.data.status||r.data.currency&&!currencies.includes(r.data.currency))throw Error()
 items(r.data)
 if(await ask('Replace this session with the backup? '+(session?'Your vault will be updated.':'This copy stays in memory.')))restore(r.data)
 }catch{E('Check your backup and passphrase. Nothing was replaced.')}}}>Restore backup</button></>}
 {error&&<p role="alert">{error}</p>}</>
}
/* Signature gradient mesh: a skewed band of blurred blobs behind the hero, fading into white canvas. */
function Orbit() {
  return (
    <svg width="20" height="20" viewBox="0 0 100 100" fill="var(--color-primary)" aria-hidden="true" focusable="false">
      <path d="M68.8 3.7A50 50 0 1 0 96.3 31.2Q85 36 76 28A34 34 0 1 1 72 24Q64 15 68.8 3.7Z"/>
      <circle cx="84" cy="16" r="11"/>
    </svg>
  )
}

function Mesh() {
  return (
    <div aria-hidden className="mesh pointer-events-none absolute inset-x-0 -top-40 h-[560px] origin-top-left -skew-y-6 overflow-hidden sm:h-[640px]">
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1440 640" preserveAspectRatio="xMidYMid slice">
        <defs><filter id="blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="80" /></filter></defs>
        <rect width="1440" height="640" fill="#f6f9fc" />
        <g filter="url(#blur)">
          <ellipse className="blob-a" cx="120" cy="380" rx="420" ry="220" fill="#f5e9d4" />
          <ellipse className="blob-b" cx="620" cy="320" rx="360" ry="190" fill="#ffc29a" opacity="0.8" />
          <ellipse className="blob-c" cx="960" cy="380" rx="360" ry="200" fill="#b9b9f9" />
          <ellipse className="blob-a" cx="1240" cy="300" rx="320" ry="200" fill="#533afd" opacity="0.85" />
          <ellipse className="blob-b" cx="1440" cy="440" rx="260" ry="180" fill="#ea2261" opacity="0.7" />
          <ellipse className="blob-c" cx="1100" cy="200" rx="220" ry="120" fill="#f96bee" opacity="0.55" />
        </g>
      </svg>
      <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-b from-transparent to-white" />
    </div>
  );
}

function Header({ view, go, onLock }: { view: View; go: (v: View) => void; onLock?: () => void }) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const f = () => setScrolled(window.scrollY > 8);
    f(); window.addEventListener('scroll', f, { passive: true });
    return () => window.removeEventListener('scroll', f);
  }, []);
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); document.querySelector<HTMLButtonElement>('header [aria-label="Menu"]')?.focus(); }
    };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [open]);
  const nav = (v: View) => { go(v); setOpen(false); };
  const link = (v: View, label: string) => (
    <button onClick={() => nav(v)} aria-current={view===v?'page':undefined} className="publicLink">{label}</button>
  );
  return (
    <header className={`sticky top-0 z-20 transition-[background-color,box-shadow,backdrop-filter] duration-300 ${scrolled || open ? 'bg-white/85 shadow-1 backdrop-blur-md' : ''}`}>
      <div className="mx-auto flex max-w-[1080px] items-center justify-between px-4 py-3 sm:px-6 md:py-4">
        <button onClick={() => nav('home')} className="flex items-center gap-2 text-[20px] font-normal tracking-[-0.4px] text-ink">
          <Orbit/>Found it
        </button>
        <nav className="hidden items-center gap-1 md:flex">
          {link('home', 'Subscriptions')}{link('research', 'Research')}<Appearance/>
          {onLock && <button className="btn-secondary ml-2" onClick={onLock}>Lock vault</button>}
        </nav>
        <button className="btn-ghost -mr-2 md:hidden" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span className="relative block h-3 w-5">
            <span className={`absolute left-0 top-0 h-px w-5 bg-ink transition-transform duration-300 ${open ? 'translate-y-1.5 rotate-45' : ''}`} />
            <span className={`absolute bottom-0 left-0 h-px w-5 bg-ink transition-transform duration-300 ${open ? '-translate-y-1.5 -rotate-45' : ''}`} />
          </span>
        </button>
      </div>
      <div inert={!open} className={`grid overflow-hidden transition-[grid-template-rows] duration-300 ease-out md:hidden ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
        <div className="min-h-0">
          <div className="flex flex-col gap-1 border-t border-hairline px-4 py-3"><Appearance mobile/>
            {link('home', 'Subscriptions')}{link('research', 'Research')}
            {onLock && <button className="btn-secondary mt-2" onClick={() => { onLock(); setOpen(false); }}>Lock vault</button>}
          </div>
        </div>
      </div>
    </header>
  );
}

function useCountUp(target: number, ms = 1100) {
  const [v, setV] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setV(target); from.current = target; return; }
    const start = performance.now(), a = from.current; let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / ms), e = 1 - Math.pow(1 - p, 4);
      setV(a + (target - a) * e); from.current = a + (target - a) * e;
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

function Unlock({ exists, onOpen, onReset, explore }: { explore:()=>void; exists: boolean; onOpen: (s: Session, d: Data) => void; onReset: () => void }) {
  const [pass, setPass] = useState(''); const [confirm, setConfirm] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr('');
    if (!exists && pass.length < 8) return setErr('Use at least 8 characters.');
    if (!exists && pass !== confirm) return setErr('Passphrases don’t match.');
    setBusy(true);
    try {
      if (exists) { const { session, data } = await Session.unlock<Data>(pass); onOpen(session, data); }
      else { if(await hasVault()){setErr('A vault already exists. Reload to unlock it.');setBusy(false);return} const s = await Session.create(pass); await s.save(EMPTY); onOpen(s, EMPTY); }
    } catch { setErr('That passphrase didn’t unlock your vault.'); }
    setBusy(false);
  };
  return (
    <section className="grid gap-12 pt-12 md:pt-24 lg:grid-cols-[1.25fr_1fr] lg:items-start lg:gap-20">
      <div className="lg:pt-6">
        <h1 className="display-hero animate-rise">Find recurring charges.{' '}
          <span className="text-mute">Without your data leaving this browser.</span></h1>
        <p className="mt-6 max-w-md animate-rise text-[17px] leading-relaxed text-ink-2" style={stagger(1)}>
          Import a bank statement and review likely subscriptions, changes in charges and plans you may have forgotten. All on one screen.
        </p>
        <dl className="mt-12 grid max-w-lg animate-rise grid-cols-3 gap-6 border-t border-hairline pt-6" style={stagger(2)}>
          {[['01', 'Import a CSV'], ['02', 'We detect patterns'], ['03', 'Cancel what you don’t need']].map(([n, t]) => (
            <div key={n}><dt className="num text-[13px] text-primary">{n}</dt><dd className="mt-1 text-[14px] leading-snug text-ink-2">{t}</dd></div>
          ))}
        </dl>
      </div>
      <form onSubmit={submit} className="animate-rise rounded-2xl bg-white/90 p-6 shadow-2 ring-1 ring-hairline backdrop-blur sm:p-10" style={stagger(3)}>
        <span className="mb-6 grid size-10 place-items-center rounded-full bg-soft text-primary ring-1 ring-hairline">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4"><rect x="3" y="7" width="10" height="7" rx="1.5" /><path d="M5.5 7V5a2.5 2.5 0 015 0v2" /></svg>
        </span>
        <h2 className="heading !text-[24px] !tracking-[-0.5px]">{exists ? 'Unlock your vault' : 'Create a private vault'}</h2>
        <p className="mt-2 text-[14px] leading-relaxed text-mute">AES-GCM encryption, keyed from your passphrase. We can’t recover a lost passphrase.</p>
        <div className="mt-6 space-y-3">
          <label className="block"><span className="mb-1 block text-[13px] font-normal text-ink-2">Passphrase</span>
            <input className="input" type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoFocus /></label>
          {!exists && <label className="block animate-rise"><span className="mb-1 block text-[13px] font-normal text-ink-2">Confirm passphrase</span>
            <input className="input" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} /></label>}
        </div>
        {err && <p key={err} className="mt-3 animate-rise text-[13px] text-ruby">{err}</p>}
        <button className="btn-primary mt-6 w-full" disabled={busy}>
          {busy && <span className="size-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
          {busy ? 'Deriving key…' : exists ? 'Unlock' : 'Create vault'}
        </button>
        <button type="button" className="mt-4 w-full text-primary" onClick={explore}>Try a sample or continue without saving</button>
        {exists && <button type="button" className="mt-4 w-full text-[13px] text-primary hover:text-primary-deep" onClick={async() => await ask('Erase all local data?') && onReset()}>Forgot it? Erase and start over</button>}
      </form>
    </section>
  );
}

function Import({ onData, sample, temporary, comparing }:{onData:ReadStatement;sample:()=>void;temporary:boolean;comparing?:boolean}) {
  const [scan,Scan]=useState<ScanDraft|null>(null),[password,Pass]=useState(""),[needed,Need]=useState<File|null>(null),[progress,Progress]=useState("")
  const [err, setErr] = useState(''); const [drag, setDrag] = useState(false); const [busy, setBusy] = useState(false);
  const live=useRef(true)
  useEffect(()=>{live.current=true;return()=>{live.current=false}},[])
  async function file(f?:File,pw=""){
   if(!f||busy)return
   setErr('');Progress('Opening file');setBusy(true)
   try{
    if(f.size>16000000)throw Error('Choose a file under 16 MB.')
    let text
    if(/\.pdf$/i.test(f.name)){let result=await processFile(new Uint8Array(await f.arrayBuffer()),pw,Progress,live);Need(null);Pass("");if(result.scans?.length){Scan({...result,scans:result.scans,name:f.name});return}text=result.csv}
    else if(/\.csv$/i.test(f.name))text=await f.text()
    else throw Error('Choose a CSV or PDF.')
    if(live.current)onData(text,f.name)
   }catch(e){if(e instanceof Error&&e.name==='PasswordException'){Need(f);Pass('');setErr(pw?'That password did not unlock the statement.':'')}else if(live.current)setErr(e instanceof Error?e.message:'Could not read this file. Try a CSV.')}
   finally{if(live.current)setBusy(false)}
  }
    if(scan)return <ScanReview scan={scan} onData={onData} close={()=>Scan(null)}/>
    if(needed)return <form className="formBlock narrow panel pad" onSubmit={e=>{e.preventDefault();file(needed,password)}}><h1 className="heading">Unlock this statement</h1><p>{needed.name}</p><label>PDF password<input aria-describedby="password-hint" type="password" autoComplete="off" required autoFocus className="input" value={password} onChange={e=>Pass(e.target.value)}/></label><p id="password-hint" className="fine fieldHint">Used on this device for this import only.</p>{err&&<p role="alert">{err}</p>}<button className="btn-primary" disabled={busy}>{busy?progress:'Unlock PDF'}</button><button type="button" disabled={busy} className="link" onClick={()=>{Need(null);Pass('');setErr('')}}>Choose another file</button></form>
    return (
      <section className="mx-auto max-w-3xl pt-12 md:pt-24">
      <h1 className="display-hero animate-rise">Bring in a statement. <span className="text-mute">We’ll find the rest.</span></h1>
      <p className="mt-4 animate-rise text-[16px] text-ink-2" style={stagger(2)}>Choose a CSV or PDF. Scanned pages need review and can take several minutes. Three months or more gives the best results.</p>
      <label onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); file(e.dataTransfer.files[0]); }}
        style={stagger(3)}
        className={`mt-8 flex animate-rise cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed bg-canvas px-6 py-14 text-center shadow-1 transition-all duration-300 focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2 sm:py-20 ${drag ? 'scale-[1.01] border-primary bg-subdued/20 shadow-2' : 'border-hairline-input hover:border-primary hover:shadow-2'}`}>
        <input type="file" accept=".csv,.pdf,text/csv,application/pdf" className="sr-only" aria-label="Choose a statement" aria-describedby="csv-requirements" onChange={(e) => {file(e.target.files?.[0]); e.target.value=""}} />
        <span className={`grid size-12 place-items-center rounded-full bg-subdued/50 text-primary transition-transform duration-300 ${drag ? '-translate-y-1 scale-110' : ''}`}>
          {busy ? <span className="size-5 animate-spin rounded-full border-2 border-primary/30 border-t-primary" /> :
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M10 13V3m0 0L6 7m4-4l4 4M3 13v3a1 1 0 001 1h12a1 1 0 001-1v-3" /></svg>}
        </span>
        <span className="heading mt-4">{busy ? progress : drag ? 'Drop to import' : 'Drop a CSV or PDF, or click to choose'}</span>
        <span id="csv-requirements" className="mt-2 text-[13px] text-mute">CSV with dates, descriptions and amounts, or a PDF with running balances. Recognition runs on your device.</span>
      </label>
      {err && <p key={err} role="alert" className="mt-4 animate-rise text-[13px] text-ruby">{err}</p>}
      <div className="mt-6 flex animate-rise flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-4" style={stagger(4)}>
        <button className="btn-primary w-full sm:w-auto" disabled={busy} onClick={sample}>{comparing?'Compare two sample months':'Try a sample statement'}</button>
        <span className="text-[13px] text-mute">{comparing?'Review August and September before merging.':temporary?'Temporary session. Nothing saved.':'Parsed in your browser. Stored encrypted.'}</span>
      </div>
    </section>
  );
}

const TINTS = ['bg-subdued/60 text-primary-deep', 'bg-cream text-lemon', 'bg-ruby/10 text-ruby', 'bg-soft text-ink-2 ring-1 ring-hairline', 'bg-magenta/15 text-[#a3289b]'];
const Mono = ({ name, i }: { name: string; i: number }) => (
  <span className={`monogram grid size-9 shrink-0 place-items-center rounded-full text-[14px] font-normal ${TINTS[i % TINTS.length]}`}>{name[0]}</span>
);

function Dashboard({ report, mode, subs, status, onStatus, onCancel, onReimport, open, flags, annual, onAnnual, order, tools, shownRows, reviewAll, showAll }:DashboardProps) {
  const active = subs.filter((s) => !s.archived&&working(status[s.id]));
  const total = active.reduce((a, s) => a + s.monthly, 0);
  const saved = subs.filter((s) => status[s.id] === 'cancelled'&&!report.findings.some(f=>f.type==='After cancellation'&&f.s.id===s.id)).reduce((a, s) => a + s.monthly, 0);
  const attention=report.findings.filter(f=>!f.decision&&(f.level!==2||f.type==='Usage')&&!['Credit','Overlap','Coverage'].includes(f.type)).slice(0,3)
  const shown = useCountUp(total*(annual?12:1));


  if (!subs.length) return (
    <section className="pt-24"><h1 className="display-hero animate-rise">No recurring charges found. <span className="text-mute">Try three months or more.</span></h1>
      <button className="btn-primary mt-8" onClick={onReimport}>Import another file</button>{tools}</section>
  );
  return (
    <section className="pt-12 md:pt-24">
      {/* Focal point: the one number that matters */}
      <div className="grid gap-10 lg:grid-cols-[1fr_auto] lg:items-end">
        <div className="animate-rise">
          <p className="text-[15px] text-ink-2">{annual?'Annual estimate':'Monthly average'}</p>
          <p className="figure-xl mt-3 text-ink amount"><AmountDigits value={shown} target={total*(annual?12:1)}/><button onClick={onAnnual} aria-label="Switch monthly and annual totals" data-tip="Switch monthly and annual totals" className="ml-2 align-baseline text-[20px] tracking-[-0.3px] text-mute md:text-[24px]">/ {annual?"year":"month"}</button></p>
          <p className="mt-5 text-[15px] text-ink-2">
            <span className="num text-ink">{money(total * (annual?1:12))}</span> a {annual?"month":"year"} across {countTitle(active.length,'service')}
            {saved > 0 && <span key={saved} className="ml-3 inline-flex animate-rise items-center gap-1.5 text-primary"><span className="size-1.5 rounded-full bg-primary" />estimated savings <span className="num">{money(saved * 12)}</span>/yr</span>}
          </p>
        </div>
        <div className="dashActions animate-rise"><button className="btn-ghost" onClick={onReimport}>Import new statement</button>{mode==='sample'&&<button className="link" onClick={()=>open('Scenarios')}>Explore scenarios <ArrowRight/></button>}</div>
      </div>

      {/* Secondary: things that need a decision */}
      {attention.length > 0 && (
        <div className="mt-16 animate-rise md:mt-20" style={stagger(2)}>
          <div className="between attentionTitle"><h2 className="heading">Worth a look <span className="num ml-1 text-mute">{attention.length}</span></h2><button className="link" onClick={()=>open('Discover')}>View all findings ({report.findings.filter(f=>!f.decision).length}) <ArrowRight/></button></div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {attention.map((f,i)=><button key={f.key} className="spot" style={stagger(i+3)} onClick={()=>open('Investigation',f)}>
 <span className="identity"><SymbolFor f={f}/><span>{f.name}<small>{f.type}</small></span></span>
 <span>{f.type==='Price history'&&f.delta?money(f.s.base[0].amount)+' to '+money(f.s.last.amount)+'. That’s '+money(f.value*12)+(f.delta>0?' more':' less')+' a year.':f.sub}</span><span className="btn-primary">Review finding <ArrowRight/></span></button>)}
          </div>
        </div>
      )}

      {/* Tertiary: the complete ledger */}
      <div className="mt-16 animate-rise md:mt-20" style={stagger(4)}>
        {tools}<ul>{shownRows.map((s, i) => { const st = status[s.id] ?? 'active'; const off = !working(st)||s.archived; return (
            <li key={s.id} style={stagger(Math.min(i,8) + 5)}
              className="service fullRow grid animate-rise grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-3 border-b border-hairline py-4 transition-colors duration-200 sm:-mx-3 sm:grid-cols-[auto_1fr_auto_auto] sm:gap-x-4 sm:rounded-lg sm:border-transparent sm:px-3 sm:hover:bg-soft">
              <Brand s={s}/>
              <div className={`min-w-0 transition-opacity duration-300 ${off ? 'opacity-50' : ''}`}>
                <button onClick={()=>open("Details",s)} className="font-normal clickname opener">{titleFor(s)}</button>
                <p className="serviceMeta text-[13px] text-mute">
                  {s.archived&&working(st)?'No recent charges':off ? (st==='excluded'?'Excluded':'Cancelled') : st==='later'?'Review later':st==='pending'?'Cancellation pending':st === 'keep' ? <>Keeping · next <span className="num">{fmtDate(s.nextDate)}</span></> : <><span className="capitalize">{s.cadence}</span> · next <span className="num">{fmtDate(s.nextDate)}</span></>}
                  {s.priceIncrease && !off && <span className="text-ruby"> · price up</span>}
                </p>
              </div>
              <p className={`num text-right text-[15px] transition-colors duration-300 sm:order-last sm:w-28 ${off ? 'text-mute line-through' : 'text-ink'}`}>{money(s.amount)}<span className="text-[12px] text-mute"> /{per[s.cadence]}</span></p>
              <div className="col-span-3 flex gap-2 pl-12 sm:col-span-1 sm:pl-0">
                {off&&s.archived&&working(st)?<button className="btn-outline" onClick={()=>open("Details",s)}>History</button>:off ? <button className="btn-outline flex-1 sm:flex-none" onClick={() => onStatus(s.id, 'active')}>Undo</button> : <>
                  {st !== 'keep' && <button className="btn-outline flex-1 sm:flex-none" onClick={() => onStatus(s.id, 'keep')}>Keep</button>}
                  <button className="btn-outline flex-1 !text-primary hover:!border-primary sm:flex-none" onClick={() => onCancel(s.id)}>Cancel</button>
                </>}
              </div>
            </li>
          ); })}
        </ul>
      </div>
    </section>
  );
}

const localDay=()=>{const d=new Date();return iso(new Date(+d-d.getTimezoneOffset()*60000))}
function CancelFlow({sub,onClose,onDone,onPending,today}:{sub:Service;onClose:()=>void;onDone:(date:string)=>void;onPending:()=>void;today:string}) {
  const [effective,setEffective]=useState(today)
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [leaving, setLeaving] = useState(false);
  const close = (after = onClose) => { if (leaving) return; setLeaving(true); setTimeout(after, reduced()?0:200); };
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });
  useEffect(() => {
    const b = document.documentElement;
    b.style.overflow = 'hidden';
    return () => { b.style.overflow = ''; };
  }, []);
  const move = (d: number) => { setDir(d); setStep(step + d); };
  useFocus();
  const steps: { t: string; b: ReactNode }[] = [
    { t: 'Check what you’ll lose', b: <>You’ve paid <span className="num font-normal">{money(sub.charges.reduce((a, c) => a + c.amount, 0))}</span> to {sub.name} over {sub.charges.length} charges. Cancelling could save <span className="num font-normal">{money(sub.monthly * 12)}</span> a year. Download anything you want to keep first.</> },
    { t: 'Cancel with the provider', b: <>Sign in to {sub.name}, open Account or Billing, and choose cancel. Decline retention offers unless you want them. Use the app or website shown on your receipt. If billed through an app store, cancel in its subscription settings.</> },
    { t: 'Confirm and watch', b: <>Save the confirmation email. Estimated renewal around <span className="num font-normal">{fmtDate(sub.nextDate)}</span>. Check your statement after that date. This only records your decision.</> },
  ];
  return (
    <div className={`fixed inset-0 z-30 flex items-end justify-center overscroll-contain bg-ink/35 sm:items-center sm:p-4 ${leaving ? 'animate-fade-out' : 'animate-fade'}`} onClick={() => close()}>
      <div role="dialog" aria-label="Cancellation guide" tabIndex={-1} aria-modal className={`max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-canvas p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2 ring-1 ring-hairline sm:rounded-xl sm:p-8 ${leaving ? 'animate-pop-out' : 'animate-pop'}`} onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-hairline sm:hidden" />
        <p className="eyebrow">Cancel {sub.name} · Step {step + 1} of 3</p>
        <div className="mt-3 flex gap-1.5">{steps.map((_, i) => (
          <div key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-hairline">
            <div className="h-full origin-left rounded-full bg-primary transition-transform duration-500 ease-out" style={{ transform: `scaleX(${i <= step ? 1 : 0})` }} />
          </div>))}</div>
        <div key={step} className="mt-6 min-h-48 overflow-hidden sm:min-h-44" style={{ animation: `${dir > 0 ? 'step-next' : 'step-back'} 0.4s var(--ease-out) both` }}>
          <h2 className="display-lg">{steps[step].t}</h2>
          <p className="mt-3 text-[16px] leading-relaxed text-ink-2">{steps[step].b}</p>
        </div>
        {step===2&&<label className="block mt-4">Effective cancellation date<input type="date" className="input" value={effective} max={today} onChange={e=>setEffective(e.target.value)}/></label>}
        <div className="cancelActions mt-6 grid grid-cols-2 gap-2 sm:flex sm:justify-between">
          <button className="btn-ghost" onClick={step ? () => move(-1) : () => close()}>{step ? 'Back' : 'Not now'}</button>
          {step < 2 ? <button className="btn-primary" onClick={() => move(1)}>Continue</button>
            : <><button className="btn-outline" onClick={()=>close(onPending)}>Pending</button><button className="btn-primary" disabled={!effective||effective>today} onClick={() => close(()=>onDone(effective))}>Mark as cancelled</button></>}
        </div>
      </div>
    </div>
  );
}

function Research() {
  const chart=useRef<HTMLDivElement>(null)
  const [W,setWidth]=useState(600)
  useLayoutEffect(()=>{
    const el=chart.current!
    const resize=()=>setWidth(Math.max(1,el.clientWidth))
    resize()
    const observer=new ResizeObserver(resize)
    observer.observe(el)
    return ()=>observer.disconnect()
  },[])
  const compact=W<600, H=compact?144:Math.round(W*160/600)
  const step=(W+(compact?0:12))/journey.length
  const pts=journey.map((j,i)=>[(i+.5)*step-(compact?0:6), H*.85-(j.feel-1)*H*.175]);
  const path = pts.map(([x, y], i) => (i ? `L${x},${y}` : `M${x},${y}`)).join(' ');
  const peak = journey.findIndex((j) => j.key);
  return (
    <section className="pt-12 md:pt-24">
      <div className="max-w-3xl">
        <h1 className="display-hero animate-rise">Eight stories, one moment. <span className="text-mute">The relief of “found it.”</span></h1>
        <p className="mt-6 animate-rise text-[13px] text-mute" style={stagger(1)}>{NOTE}</p>
      </div>

      <div className="relative mt-16 animate-rise overflow-hidden rounded-2xl bg-navy p-6 text-white shadow-2 sm:p-10 md:mt-20" style={stagger(2)}>
        <div aria-hidden className="blob-c absolute -right-32 -top-32 size-96 rounded-full bg-primary opacity-40 blur-3xl" />
        <div className="relative flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="heading !text-white">Emotional journey</h2>
          <span className="text-[13px] text-subdued">Illustrative scores, stage by stage</span>
        </div>
        <div className="relative mt-8" ref={chart}>
          <div className={compact?'journeyCompact':''}>
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible" role="img" aria-label={journey.map(j=>j.stage+' '+j.feel+' of 5').join(', ')}>
              {[0, 1, 2, 3, 4].map((k) => <line key={k} x1="0" x2={W} y1={H*(.15+k*.175)} y2={H*(.15+k*.175)} stroke="white" strokeOpacity="0.06" />)}
              <path className="journeyLine" d={path} fill="none" stroke="#665efd" strokeWidth="2" strokeLinejoin="round" />
              {pts.map(([x, y], i) => (
                <g key={i} style={{ animation: `fade 0.4s ease ${0.4 + i * 0.2}s both` }}>
                  {i === peak && <circle cx={x} cy={y} r="16" fill="#533afd" opacity="0.35" />}
                  <circle cx={x} cy={y} r={i === peak ? 6 : 4} fill={i === peak ? '#fff' : '#1c1e54'} stroke={i === peak ? '#fff' : '#665efd'} strokeWidth="2" />
                </g>
              ))}
            </svg>
            {compact&&<div className="stageTicks" aria-hidden>{journey.map((j,i)=><span key={j.stage}>0{i+1}</span>)}</div>}
            <ol className="mt-4 grid grid-cols-6 gap-3">
              {journey.map((j, i) => (
                <li key={j.stage} className="animate-rise" style={stagger(i + 3)}>
                  <p className={`text-[14px] font-normal ${j.key ? 'text-white' : 'text-subdued'}`}>{compact&&<span className="stageIndex" aria-hidden>0{i+1}</span>}{j.stage}</p>
                  <p className={`mt-1 text-[12px] leading-snug ${j.key ? 'text-white/80' : 'text-subdued'}`}>{j.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>

      <div className="mt-16 md:mt-24">
        <h2 className="heading">Example situations</h2>
        <div className="mt-6 grid gap-x-12 md:grid-cols-2">
          {interviews.map((p, i) => (
            <article key={p.name} className="animate-rise border-t border-hairline py-8" style={stagger(i + 4)}>
              <blockquote className={`text-[22px] leading-[1.3] tracking-[-0.4px] md:text-[24px] ${i === 6 ? 'text-primary' : 'text-ink'}`}>“{p.quote}”</blockquote>
              <p className="mt-4 text-[13px] text-mute">{p.name}, {p.role} · <span className="num">{p.subs}</span> subscriptions</p>
              <p className="mt-3 text-[14px] leading-relaxed text-ink-2">{p.insight}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

import {useLayoutEffect} from 'react'
import {List,CalendarDays,ChartNoAxesCombined,PiggyBank,Settings2,ChevronRight,ChevronLeft,ArrowLeft,ArrowRight,Search,SlidersHorizontal,ArrowDownUp,Plus,X,Check,Download,ChevronDown,LockKeyhole,Upload,Ellipsis,Menu,Clock3,Eye,ShieldCheck,CalendarPlus,ArrowUpRight} from 'lucide-react'
const mainPages=['Subscriptions','Discover','Renewals','Spending','Savings']
const names=['Netflix','Headspace','Peloton','Adobe','Spotify','Amazon Prime','iCloud']
const titleFor=(s:{name:string})=>names.find(n=>brandKey(n)===brandKey(s.name))||s.name
const day=(s:string)=>new Date(s+'T12:00:00')
const long=(s:string)=>day(s).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})
const month=(s:string)=>day(s).toLocaleDateString('en-US',{month:'long',year:'numeric'})
const short=(s:string)=>day(s).toLocaleDateString('en-US',{month:'short'})
const addDays=(s:string,n:number)=>iso(new Date(Date.parse(s)+n*86400000))
const monthStart=(s:string)=>s.slice(0,8)+'01'
const stateLabel=(st:string)=>({active:'Active',keep:'Keeping',later:'Review later',pending:'Cancellation pending',excluded:'Excluded',cancelled:'Cancelled'}[st]||'Active')
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
// Size a growing amount from its final tabular digits so counting doesn't change the layout.
function AmountDigits({value,target}:{value:number,target:number}){
 const [whole,cents]=money(value).split('.')
 const width=Array.from(money(target)).reduce((w,c)=>w+(/[.,]/.test(c)?.3:.64),.16)
 return <span className="amountDigits" style={{fontSize:'min(1em, '+(100/width).toFixed(3)+'cqi)'}}>{whole}<span className="text-mute">.{cents}</span></span>
}
function Total({n,label,compact=false}:{n:number;label?:string;compact?:boolean}){
 const val=useCountUp(n)
 return <div className={'figure-xl total '+(compact?'compact':'')} aria-label={money(n)+' '+(label||'')}><AmountDigits value={val} target={n}/>{label&&<small>{label}</small>}</div>
}
function Nav({go,page,mode,leave,tab}:{go:Go;page:string;mode:string;leave:()=>void;tab:string}){
 const [sc,set]=useState(false),[show,S]=useState(false)
 useEffect(()=>{const fn=()=>set(scrollY>8);fn();window.addEventListener('scroll',fn);return()=>window.removeEventListener('scroll',fn)},[])
 const rail=useRef<HTMLElement>(null)
 useLayoutEffect(()=>{
 const nav=rail.current!
 function measure(){
 const cur=nav.querySelector<HTMLElement>('[aria-current]'),bar=nav.querySelector<HTMLElement>('.indicator')!
 if(!cur||!cur.offsetWidth){bar.style.opacity='0';return}
 const pad=parseFloat(getComputedStyle(cur).paddingLeft)
 bar.style.transform='translateX('+(cur.offsetLeft+pad)+'px)'
 bar.style.width=(cur.offsetWidth-2*pad)+'px'
 bar.style.opacity='1'
 }
 measure();const observer=new ResizeObserver(measure);observer.observe(nav)
 nav.querySelectorAll('button').forEach(button=>observer.observe(button))
 return()=>observer.disconnect()
 },[tab])
 useEffect(()=>{
  if(!show)return
  const close=(e:KeyboardEvent)=>{if(e.key==='Escape'){S(false);document.querySelector<HTMLButtonElement>('.narrowmenu')?.focus()}}
  const outside=(e:Event)=>{if(!(e.target as Element)?.closest('.top'))S(false)}
  document.addEventListener('keydown',close)
  document.addEventListener('pointerdown',outside)
  document.addEventListener('focusin',outside)
  return ()=>{document.removeEventListener('keydown',close);document.removeEventListener('pointerdown',outside);document.removeEventListener('focusin',outside)}
 },[show])
 const navigate=(t:string)=>{S(false);go(t)}
 return <><header className={'top '+(sc||show?'scrolled':'')}><div className="topinner">
 <button className="word" onClick={()=>navigate('Subscriptions')}><Orbit/>Found it</button>
 <nav ref={rail} aria-label="Main" className="desknav"><i className="indicator" aria-hidden/>{mainPages.map(t=><button data-label={t} key={t} aria-current={t===tab?'page':undefined} onClick={()=>navigate(t)}><span>{t}</span></button>)}</nav>
 <div className="rowActions">
 <button className="desklink" aria-current={page==='Research'?'page':undefined} onClick={()=>navigate('Research')}>Research</button>
 <Appearance/><button className="iconBtn" aria-label="Settings" data-tip="Settings" onClick={()=>navigate('Settings')}><Settings2/></button>
 <button className="btn-secondary exit" onClick={leave}>{mode==='sample'?'Exit sample':mode==='vault'?'Lock vault':'End session'}</button>
 <button className="iconBtn narrowmenu" onClick={()=>S(!show)} aria-label="Menu" aria-expanded={show}>{show?<X/>:<Menu/>}</button></div></div>
 {show&&<div className="mobileextra animate-fade"><Appearance mobile/><button className="publicLink" onClick={()=>navigate('Research')}>Research</button><button className="publicLink" onClick={()=>navigate('Changes')}>Statement changes</button></div>}</header>
 <nav className="bottomnav" aria-label="Mobile">{mainPages.map((t,i)=>{let Icon=[List,Compass,CalendarDays,ChartNoAxesCombined,PiggyBank][i];return <button key={t} aria-current={t===tab?'page':undefined} onClick={()=>navigate(t)}><Icon/>{t}</button>})}</nav></>
}
function MenuButton({icon,label,children}:{icon:ReactNode;label:string;children:ReactNode}){
 const el=useRef<HTMLDetailsElement>(null)
 useEffect(()=>{const click=(e:PointerEvent)=>{if(e.target instanceof Element&&!e.target.closest(".pickPanel")&&el.current&&!el.current.contains(e.target))el.current.open=false};const esc=(e:KeyboardEvent)=>{if(e.key==='Escape'&&el.current?.open){el.current.open=false;el.current.querySelector('summary')?.focus()}}
 window.addEventListener('pointerdown',click);window.addEventListener('keydown',esc);return()=>{window.removeEventListener('pointerdown',click);window.removeEventListener('keydown',esc)}},[])
 return <details className="popup" ref={el} onBlur={e=>{if(e.relatedTarget&&!(e.relatedTarget as Element).closest?.(".pickPanel")&&!e.currentTarget.contains(e.relatedTarget))e.currentTarget.open=false}} onToggle={e=>{
 const box=e.currentTarget,menu=box.querySelector<HTMLElement>('.choices')!
 if(!box.open)return
 const r=box.getBoundingClientRect(),bw=document.documentElement.clientWidth
 menu.style.right=Math.min(r.right-12-menu.offsetWidth,Math.max(0,r.right+12-bw))+'px'
 const above=r.top-88,below=innerHeight-r.bottom-(bw<900?90:15),up=below<menu.scrollHeight&&above>below
 menu.style.top=up?'auto':'calc(100% + 5px)';menu.style.bottom=up?'calc(100% + 5px)':'auto'
 menu.style.maxHeight=Math.max(115,Math.min(320,up?above:below))+'px'
 menu.style.transformOrigin=(r.left+r.width/2-menu.getBoundingClientRect().left)+'px '+(up?'bottom':'top')
 }}><summary aria-label={label} data-tip={label}>{icon}<span>{label}</span></summary><div className="choices animate-fade" onClick={e=>{if(!(e.target as Element).closest('.trigger,.pickPanel')&&(e.target as Element).closest('button')&&el.current){el.current.open=false;el.current.querySelector('summary')?.focus({preventScroll:true})}}}>{children}</div></details>
}
function Toolbar({subs,shown,go,sort,setSort,params,P}:{subs:Service[];shown:Service[];go:Go;sort:number;setSort:(i:number)=>void;params:ViewState['Subscriptions'];P:Controls<'Subscriptions'>['P']}){
 const {q,filter,cycle,cat,search}=params
 const searchButton=useRef<HTMLButtonElement>(null)
 const closeSearch=()=>{P({q:'',search:false});searchButton.current?.focus()}
 const filters=['All','Active','Kept','Review later','Pending','Cancelled','Excluded']
 return <><div className="ledgerHead"><h2 className="heading">All subscriptions <span className="num ml-1 text-mute">{subs.length}</span></h2>
 <div className="tools">
 <button ref={searchButton} aria-expanded={search} data-tip="Search" aria-label="Search subscriptions" className="iconBtn" onClick={()=>P({search:!search,q:''})}><Search/></button>
 <MenuButton icon={<SlidersHorizontal/>} label="Filter">
 <Choose label="Status" choices={filters} value={filter} set={i=>P({filter:i})}/>
 <Choose label="Frequency" choices={['All',...cycles]} value={cycle} set={i=>P({cycle:i})}/>
 <Choose label="Category" choices={['All',...[...new Set(subs.map(s=>s.category||'Uncategorised'))].sort()]} value={cat} set={i=>P({cat:i})}/>
 <button onClick={()=>P({filter:0,cycle:0,cat:0})}>Clear filters</button></MenuButton>
 <MenuButton label="Sort" icon={<ArrowDownUp/>}>{['Highest monthly cost','Next renewal','Service name','Lowest monthly cost'].map((t,i)=><button key={t} onClick={()=>setSort(i)}>{t}{sort===i&&<Check/>}</button>)}</MenuButton>
 <button className="new" onClick={()=>go('Add')}><Plus/>Add</button>
 </div></div>
 {search&&<div className="searchbar animate-fade"><Search/><input autoFocus value={q} placeholder="Try “AI tools over 20” or “due in 14 days”" aria-label="Find a subscription" onChange={e=>P({q:e.target.value})} onKeyDown={e=>{if(e.key==='Escape')closeSearch()}}/><button aria-label="Close search" onClick={closeSearch}><X/></button></div>}
 {!!(filter||cycle||cat)&&<div className="between fine pad">{shown.length} matching services<button className="link" onClick={()=>P({filter:0,cycle:0,cat:0})}>Clear filters</button></div>}
 {!shown.length&&<p className="pad fine">No matching services. Try another search or add a missing subscription.</p>}</>
}
function ServiceRow({s,sub,end,go,children}:{s:Service|Trial;sub:ReactNode;end:ReactNode;go:(page:string,item:Service|Trial)=>void;children?:ReactNode}){return <div className="serviceRow fullRow"><button className="identity opener" onClick={()=>go('Details',s)}><Brand s={s}/><span>{titleFor(s)}<small>{sub}</small></span></button><span className="num">{end}</span>{children||<button aria-label={'Open '+s.name} onClick={()=>go('Details',s)} className="iconBtn"><ChevronRight/></button>}</div>}
function renewals(all:Service[],asof:string,start:string,end:string){
 let out:{date:string;s:Service;amount:number;trial?:false}[]=[]
 for(const s of all){let anchor=s.manual?s.nextDate:s.anchor||(s.base||s.charges).at(-1)?.date
 if(!anchor)continue
 for(let i=s.manual?0:1;i<6000;i++){const date=next(anchor,s.cadence,i);if(date>=end)break;if(date>=start&&date>asof)out.push({date,s,amount:s.amount})}}
 return out.sort((a,b)=>a.date.localeCompare(b.date))
}
function exportICS(list:CalendarEntry[],lead=3){
 const stamp=new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z'
 const uid=(key:string)=>Array.from([1,17,101,503],seed=>{let hash=seed;for(const c of key)hash=Math.imul(hash^c.charCodeAt(0),16777619);return (hash>>>0).toString(16).padStart(8,'0')}).join('')
 const rows=list.flatMap(({date,s,trial})=>['BEGIN:VEVENT','UID:'+uid(JSON.stringify([trial?'trial':'renewal',s.id,date]))+'@foundit.local','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+date.replaceAll('-',''),'SUMMARY:'+s.name.replace(/[\\,;\r\n]/g,' ')+(trial?' trial deadline':' renewal'),'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Subscription reminder','TRIGGER:-P'+lead+'D','END:VALARM','END:VEVENT'])
 download(['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Found it//Renewals//EN',...rows,'END:VCALENDAR',''].join('\r\n'),'Renewals.ics','text/calendar')
}
function Renewals({all,asof,go,p,P,data}:Section<'all'|'asof'|'go'|'data'> & Controls<'Renewals'>){
 const {range,list,chosen,annualOnly}=p
 const ref=monthStart(asof),start=p.start||(all.some(s=>s.nextDate>asof&&s.nextDate.slice(0,7)===asof.slice(0,7))?ref:next(ref,'monthly'))
 const from=range?addDays(asof,1):start,end=range?addDays(from,range):next(start,'monthly')
 const events=renewals(all.filter(s=>!annualOnly||s.cadence==='yearly'),asof,from,end),filtered=events.filter(e=>!chosen||chosen===e.date)
 const move=(n:number)=>P({start:next(start,'monthly',n),dir:n,chosen:''})
 return <section className="page"><div className="between headrow"><div><p>Expected renewals</p><Total n={sum(events,'amount')} label={range?'in '+range+' days':'in '+month(start).split(' ')[0]}/><p>{countTitle(events.length,'payment')} · Estimated from your {long(asof)} statement</p></div>
 <button className="btn-outline" disabled={!events.length} onClick={()=>exportICS(events,data.lead??3)}><Download/> Export calendar</button></div>
 <Links go={go} items={[['Trials','Free trials',CalendarCheck],['Reminders','Reminders',Bell]]}/><div className="between controls"><div className="seg">{['Month','List'].map((x,i)=><button key={x} aria-pressed={i===0?!list:list} onClick={()=>P({list:!!i,range:0,chosen:''})}>{x}</button>)}</div>
 <div className="rowActions"><button className={'textBtn '+(annualOnly?'selected':'')} aria-pressed={annualOnly} onClick={()=>P({annualOnly:!annualOnly,chosen:''})}>{annualOnly&&<Check/>}Annual only</button>
 <MenuButton label="Date range" icon={<CalendarDays/>}>{[0,7,30,90].map(n=><button key={n} onClick={()=>P({range:n,list:!!n,chosen:''})}>{n?'Next '+n+' days':'Monthly calendar'}</button>)}<button onClick={()=>P({range:0,start:ref,chosen:''})}>Statement month</button><button onClick={()=>P({range:0,start:monthStart(iso(new Date())),chosen:''})}>Today</button></MenuButton></div></div>
 <div className={list?'':'calendarLayout'}>
 {!range&&<div><div className="between calendarTitle"><h2 className="heading">{month(start)}</h2><div className="rowActions"><MonthPicker min={ref} value={start} set={v=>P({start:v,chosen:""})}/><button aria-label="Previous month" className="iconBtn" disabled={start<=ref} onClick={()=>move(-1)}><ChevronLeft/></button><button aria-label="Next month" className="iconBtn" onClick={()=>move(1)}><ChevronRight/></button></div></div>
 {!list&&<div className="month" key={start} style={{animation:(p.dir===-1?'step-back':'step-next')+' .4s var(--ease-out) both'}}>
 {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(x=><small key={x}>{x}</small>)}
 {Array.from({length:(Date.parse(end)-Date.parse(start))/86400000},(_,i)=>{let d=addDays(start,i),on=events.filter(e=>e.date===d)
 return <button key={d} aria-label={long(d)+' '+on.map(e=>titleFor(e.s)).join(', ')} style={i===0?{gridColumnStart:day(d).getDay()+1}:undefined} disabled={!on.length} aria-pressed={chosen===d} className={iso(new Date())===d?'today':''} onClick={()=>{P({chosen:chosen===d?'':d});if(innerWidth<900&&d!==chosen)requestAnimationFrame(()=>document.querySelector('.dates')?.scrollIntoView({block:'nearest',behavior:reduced()?'instant':'smooth'}))}}><span>{i+1}</span><div>{on.slice(0,2).map(e=><Brand key={e.s.id} s={e.s}/>)}{on.length>1&&<small className="phone-count">+{on.length-1}</small>}{on.length>2&&<small className="large-count">+{on.length-2}</small>}</div></button>})}</div>}</div>}
 <aside className="dates"><div className="between calendarTitle"><h2 className="heading">{chosen?long(chosen):range?'Next '+range+' days':'Upcoming'}</h2>{chosen&&<button className="link" onClick={()=>P({chosen:''})}>Show all</button>}</div>
 {filtered.map(({s,date,amount})=><ServiceRow key={date+s.id} s={s} sub={fmtDate(date)+' · '+s.cadence} end={money(amount)} go={go}><button className="iconBtn" aria-label={'Export '+s.name} data-tip="Export event" onClick={()=>exportICS([{s,date}],data.lead??3)}><CalendarPlus/></button></ServiceRow>)}
 {!filtered.length&&<p className="fine pad">No expected charges in this period.</p>}</aside></div></section>
}
function Plot({bars,pick,selected,detail=false}:{bars:{v:number;label:string;short:string}[];pick:(i:number)=>void;selected:number;detail?:boolean}){
 const [hover,H]=useState<number|null>(null),i=hover??selected,peak=Math.max(...bars.map(b=>b.v),1)*1.17
 if(!bars.length)return <p className="fine">No recorded payments yet.</p>
 let coords=bars.map((b,k)=>[bars.length===1?400:Math.round(k*800/(bars.length-1)),Math.round(164-160*b.v/peak)])
 let path=coords.map(([x,y],k)=>k?(detail?'H'+x+' V'+y:'L'+x+' '+y):'M'+x+' '+y).join(' '),point=coords[i]||coords.at(-1)
 return <div className="plot" onMouseLeave={()=>H(null)}>
 <svg viewBox="0 0 800 165" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="purple" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#533afd" stopOpacity=".15"/><stop offset="1" stopColor="#533afd" stopOpacity=".01"/></linearGradient></defs>
 {[1,42,83,124,164].map(y=><path key={y} stroke="#e3e8ee" strokeDasharray={y===164?'':'4 5'} vectorEffect="non-scaling-stroke" d={'M0 '+y+'H800'}/>)}
 {/* Reveal the fill and the solid line together. The stroke stays complete at any aspect ratio. */}
 {bars.length>1&&<g className="plotReveal">
 <path d={path+' V164 H0Z'} fill="url(#purple)"/>
 <path d={path} fill="none" stroke="#533afd" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round"/>
 </g>}
 <path d={'M'+point[0]+' '+point[1]+'V164'} stroke="#533afd" strokeDasharray="3 3" vectorEffect="non-scaling-stroke"/></svg>
 {bars.map((b,k)=><button key={b.label+k} aria-label={b.label+' '+money(b.v)} aria-pressed={k===selected} style={{left:coords[k][0]/8+'%',width:'min(100%, '+(100/Math.max(1,bars.length-1))+'%)'}} onPointerEnter={e=>{if(e.pointerType==='mouse')H(k)}} onFocus={e=>{if(e.target.matches(':focus-visible'))H(k)}} onBlur={()=>H(null)} onKeyDown={e=>{if(e.key==='Escape')H(null)
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();const next=e.key==='ArrowRight'?e.currentTarget.nextElementSibling:e.currentTarget.previousElementSibling;if(next instanceof HTMLButtonElement)next.focus()}}} onClick={e=>{pick(k);H(e.detail===0?k:null)}}><i style={{top:coords[k][1]/1.65+'%'}} className={i===k?'dot':''}/><small>{bars.length>8?b.short.slice(0,1):b.short}</small></button>)}
 {hover!=null&&bars[hover]&&<span className="bubble" style={{left:point[0]/8+'%',transform:'translateX(-'+point[0]/8+'%)',top:point[1]/1.65+'%'}}>{bars[i].label} · {money(bars[i].v)}</span>}
 </div>
}

function Spending({subs,data,asof,go,p,P}:Section<'subs'|'data'|'asof'|'go'> & Controls<'Spending'>){
 const n=p.period||6
 const bars=Array.from({length:n+1},(_,i)=>{
 const d=next(monthStart(asof),'monthly',i-n),payments=subs.filter(s=>data.status[s.id]!=='excluded').flatMap(s=>s.charges.filter(t=>monthStart(t.date)===d).map(t=>({...t,s})))
 return {d,payments,label:month(d),short:short(d),v:sum(payments,'amount')}
 })
 const chosen=bars[n-p.index],prior=bars[p.compare===null?n-p.index-1:p.compare],delta=chosen.v-prior.v
 const rows=subs.map(s=>({...s,v:sum(chosen.payments.filter(t=>t.s===s),'amount')})).filter(s=>s.v>0).sort((a,b)=>b.v-a.v)
 const grouped=new Map<string,number>()
 for(let s of rows)grouped.set(s.category||'Uncategorised',(grouped.get(s.category||'Uncategorised')||0)+s.v)
 function report(){
 let lines=chosen.payments.map(t=>[t.date,'"'+t.s.name.replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"',t.amount,unit].join(','))
 download(['Date,Merchant,Amount,Currency',...lines].join('\r\n'),'Spending-'+chosen.d.slice(0,7)+'.csv','text/csv')
 }
 return <section className="page">
 <div className="between headrow"><div><p>Recorded spending · {chosen.label}</p><Total n={chosen.v}/><p>{prior.payments.length&&chosen.payments.length?Math.abs(delta)<.005?'Same as '+prior.label:money(Math.abs(delta))+(delta>0?' more':' less')+' than '+prior.label:'No comparable charges for this period'}</p></div>
 <div className="rowActions"><div className="seg">{[3,6,12].map(k=><button key={k} aria-pressed={n===k} onClick={()=>P({period:k,index:0,compare:null})}>{k}M</button>)}</div><button className="iconBtn" disabled={!rows.length} aria-label="Export spending" data-tip="Export spending" onClick={report}><Download/></button></div></div>
 <Links go={go} items={[['Budgets','Budgets',ChartPie],['Methods','Payment methods',Landmark]]}/><Plot key={n} bars={bars.slice(1)} selected={n-p.index-1} pick={i=>P({index:n-i-1,compare:null})}/>
 <div className="between chartFoot"><span className="fine">Matched charges through {long(asof)}. Gaps may reflect missing statements.</span><MenuButton label="Compare months" icon={<ArrowDownUp/>}>{bars.map((x,i)=>i!==n-p.index&&<button key={x.d} onClick={()=>P({compare:i})}>{x.label}{prior.d===x.d&&<Check/>}</button>)}</MenuButton></div>
 <div className="split"><div><div className="between ruled"><h2 className="heading">Where it went</h2><button className="link" onClick={()=>P({group:!p.group})}>{p.group?'By service':'By category'}</button></div>
 {!rows.length&&<p className="pad fine">No payments on file for {chosen.label}.</p>}
 {p.group?[...grouped].map(([c,v])=><div key={c} className="entry"><span>{c}</span>{money(v)}</div>):rows.map(s=><button key={s.id} className="breakdown" onClick={()=>go('Details',s)}><Brand s={s}/><div><div className="between">{titleFor(s)}<span>{money(s.v)}</span></div><div className="track"><i style={{width:s.v/chosen.v*100+'%'}}/></div></div></button>)}</div>
 <aside><div className="between ruled"><h2 className="heading">What changed</h2><button className="link" onClick={()=>go('Changes')}>View all</button></div><ChangeList data={data} go={go} subs={subs}/></aside></div></section>
}
function ChangeList({data,go,subs}:Section<'subs'|'data'|'go'>){
 const flags=subs.filter((s):s is Service & {changedOn:string;previousAmount:number}=>!!s.priceIncrease&&!!s.changedOn&&s.previousAmount!=null).sort((a,b)=>b.changedOn.localeCompare(a.changedOn))
 return <>{data.changes?.map((x,i)=><div className="entry" key={i}>{x}</div>)}{flags.map(s=><ServiceRow key={s.id} go={go} s={s} sub={long(s.changedOn)+' · Price increase'} end={'+'+money(s.amount-s.previousAmount)} />)}
 {!flags.length&&!data.changes?.length&&<p className="fine pad">No changes detected. Import another statement to compare.</p>}</>
}
function Savings({all,go,p,P,cancel}:Section<'all'|'go'> & Controls<'Savings'> & {cancel:Cancel}){
 const selected=all.filter(s=>p.ids.includes(s.id)),n=sum(selected,'monthly'),base=sum(all,'monthly'),left=useCountUp(base-n)
 const [compact,shrink]=useState(false)
 useEffect(()=>{const el=document.querySelector('.projection');if(!el)return
 const obs=new IntersectionObserver(([e])=>shrink(e.boundingClientRect.bottom<76),{rootMargin:'-76px 0px 0px 0px'})
 obs.observe(el);return()=>obs.disconnect()},[])
 const toggle=(s:Service)=>P({ids:p.ids.includes(s.id)?p.ids.filter(x=>x!==s.id):[...p.ids,s.id]})
 return <section className="page"><h1 className="display-hero">What could you <span className="text-mute">save?</span></h1>
 <p className="lead">Choose services to see how much you’d spend without them. Nothing changes until you act.</p>
 <Links go={go} items={[['Verification','Check cancellations',CalendarCheck]]}/><div className="split savings"><div><div className="between ruled"><h2 className="heading">{p.review?'Review your selection':'Subscriptions'} <span className="text-mute">{p.review?selected.length:all.length}</span></h2><button className="link" disabled={!selected.length&&!p.review} onClick={()=>P(p.review?{review:false}:{ids:[]})}>{p.review?'Edit selection':'Reset'}</button></div>
 {(p.review?selected:all).map(s=><div key={s.id} className="pick fullRow">{!p.review&&<button className="iconBtn selectPlan" aria-label={"Select "+s.name} aria-pressed={p.ids.includes(s.id)} onClick={()=>toggle(s)}><i className="tick">{p.ids.includes(s.id)&&<Check/>}</i></button>}
 <button className="pickMain opener" onClick={()=>go("Details",s)}><Brand s={s}/><span>{titleFor(s)}<small>{s.cadence==='monthly'?'Next '+fmtDate(s.nextDate):money(s.amount)+' / '+per[s.cadence]}</small></span><span className="num">{money(s.monthly)}<small> / mo</small></span></button>
 {p.review?<button className="btn-outline" onClick={()=>cancel(s.id)}>Review cancel</button>:<button className="iconBtn" aria-label={'Details for '+s.name} onClick={()=>go('Details',s)}><ChevronRight/></button>}</div>)}
 {!(p.review?selected:all).length&&<p className="pad">No active services here.</p>}</div>
 <div className={compact?"quickSave raised":"quickSave"} aria-live="polite"><span>{money(n*12)}<small> saved per year</small></span><button className="btn-primary" disabled={!selected.length&&!p.review} onClick={()=>P({review:!p.review})}>{p.review?'Edit selection':'Review ('+selected.length+')'}</button></div><aside className="panel projection"><p>Potential annual savings</p><Total compact n={n*12}/><p>{money(n)} per month</p>
 <div className="meter"><div className="between">Current monthly spend <span>{money(base)}</span></div><div className="track"><i style={{width:base?'100%':'0%'}}/></div></div>
 <div className="meter"><div className="between">Projected spend <span>{money(left)}</span></div><div className="track"><i style={{width:(base?100*(base-n)/base:0)+'%'}}/></div></div>
 <button className="btn-primary w-full" disabled={!selected.length&&!p.review} onClick={()=>P({review:!p.review})}>{p.review?'Edit selection':'Review selection ('+selected.length+')'}<ArrowRight/></button></aside></div></section>
}
function Detail({s,go,mark,cancel,status}:{s:Service;go:Go;mark:Mark;cancel:Cancel;status:string}){
 const [chosen,K]=useState(0),payments=(s.base||s.charges).slice(-12)
 const bars=payments.map(t=>({short:short(t.date),label:long(t.date),v:t.amount}))
 const active=working(status)&&!s.archived
 return <><div className={'between detailTitle'+(titleFor(s).length>18?' longTitle':'')}><div className="identity"><Brand s={s}/><h1 className="display-lg">{titleFor(s)}</h1></div><button className="btn-outline" onClick={()=>go('Edit',s)}>Edit subscription</button></div>
 <Links go={go} s={s} items={[['Timeline','Timeline',HistoryIcon],['Plan','Plan, sharing & payment',Users]]}/><div className="split detail"><section><Total n={s.amount} label={'/ '+per[s.cadence]}/><p>{money(s.monthly)} monthly · {money(s.monthly*12)} yearly</p>
 {bars.length>0&&<><Plot detail bars={bars} selected={bars.length-1-chosen} pick={k=>K(bars.length-1-k)}/><p className="fine">{bars[bars.length-1-chosen].label} · {money(bars[bars.length-1-chosen].v)}</p></>}
 {(s.steps?.length??0)>1&&<div className="pad"><PriceSteps s={s}/></div>}
 </section><aside className="panel"><h2 className="heading">Subscription details</h2>
 {s.archived&&<p className="fine">No recent payments. This plan is outside the current estimate.</p>}{active&&<button className="infoRow" onClick={()=>go('Renewals',s)}>Next renewal <span>{long(s.nextDate)} <ChevronRight/></span></button>}
 <div className="infoRow">Status <span>{stateLabel(status)}</span></div>
 <div className="infoRow">Billing <span style={{textTransform:'capitalize'}}>{s.cadence}</span></div>
 <div className="infoRow">Category <span>{s.category||'Uncategorised'}</span></div>
 {!!s.charges.length&&<><div className="infoRow">First payment <span>{long(s.charges[0].date)}</span></div><div className="infoRow">Total paid <span>{money(sum(s.charges,'amount'))}</span></div></>}
 {s.last&&<div className="infoRow">Last paid with<span>{pay(s.last)}</span></div>}{s.notes&&<p className="fine pad">{s.notes}</p>}
 <div className="extra">{active?<><button className="btn-primary" onClick={()=>cancel(s.id)}>Review cancel</button><button className="btn-ghost" onClick={()=>mark(s.id,'keep')}>Keep it</button><MenuButton icon={<Ellipsis/>} label="More"><button onClick={()=>mark(s.id,'later')}>Review later</button><button onClick={()=>mark(s.id,'excluded')}>Not a subscription</button></MenuButton></>:<button className="btn-secondary" onClick={()=>s.archived?go('Spending'):mark(s.id,'active')}>{s.archived?'View spending':'Restore subscription'}</button>}</div></aside></div>
 <section className="historyList"><h2 className="heading">Payment history</h2><p className="fine">{s.manual?'Manually added. No linked payments.':s.charges.length+' charges matched this merchant at roughly '+s.cadence+' intervals.'}</p>
 {[...s.charges].reverse().map((t,i)=><div className="payment" key={i}><span>{long(t.date)}</span><span>{t.description}</span><span>{money(t.amount)}</span></div>)}</section></>
}
function EditPage({s,save,asof}:EditProps){
 const [d,D]=useState<Draft>({name:s?.name||'',cost:s?.amount||0,cycle:s?cycles.indexOf(s.cadence):0,date:s?.nextDate})
 const cy=cycles[d.cycle],preview={name:d.name||'Service name',id:s?.id}
 return <div className="split equal"><div><h1 className="display-hero">{s?'Edit your':'Add a'}<br/><span className="text-mute">subscription.</span></h1><p className="lead">{s&&!s.manual?'Changes apply to the service. Your original payment records stay intact.':'Include a recurring payment missing from your statement.'}</p>
 <div className="draft"><div className="identity"><Brand s={preview}/><span>{preview.name}<small>{d.date?'Next payment '+long(d.date):cy}</small></span></div><Total compact n={Number(d.cost||0)*factor(cy)} label="/ month"/></div></div>
 <div className="panel formBlock"><Editor s={s} save={save} asof={asof} onDraft={x=>D(old=>({...old,...x}))}/></div></div>
}

const fresh=()=>({Discover:{filter:0},Subscriptions:{filter:0,cycle:0,cat:0,q:'',search:false,order:0,annual:false},Renewals:{start:'',range:0,list:false,chosen:'',annualOnly:false},Spending:{index:0,period:6,compare:null},Savings:{ids:[],review:false}})
const sampleRoute=location.hash.match(/^#sample\/([a-z]+)(?:\/(\d+)\/(csv|A|B))?$/)
const samplePage=[...mainPages,'Settings','Trials','Reminders','Scenarios','Research','History'].find(t=>sampleRoute?.[1]===t.toLowerCase())||'Subscriptions'
const demoStart=location.hash.startsWith('#sample')||(!location.hash&&location.protocol==='file:')
const route=(page:string,id='',parent='Subscriptions')=>({page,id,parent,seq:crypto.randomUUID()})
const hashPath=(r:{sample?:boolean;page:string},sample='')=>'#'+(r.sample?'sample/':'')+r.page.toLowerCase()+(r.sample&&sample?'/'+sample:'')
const heading:Record<string,string>={Settings:'Settings',Changes:'Statement changes',Mapping:'Check your statement',Compare:'Review your import',Save:'Save this session',Backup:'Backup and restore'}
export default function App(){
 const [mode,M]=useState(demoStart?'sample':location.hash==='#session'?'temporary':'locked')
 const [restoring,restoreDone]=useState(!!sampleRoute?.[2])
 const [data,Z]=useState<Data>(()=>demoStart?sampleData():EMPTY),[session,S]=useState<Session|null>(null),[vault,V]=useState<boolean|null>(null)
 const [routeNow,R]=useState(()=>({...route(demoStart?(samplePage):location.hash==='#session'?'Import':'Vault'),sample:demoStart})),[state,setState]=useState<ViewState>(fresh)
 const [file,F]=useState<FileDraft>(),[pending,D]=useState<Imported>(),[msg,T]=useState(''),[undo,U]=useState<Data|null>(),[error,E]=useState(''),[cancelId,C]=useState(''),[saving,W]=useState(false)
 const busy=useRef(false),timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),routes=useRef(new Map()),scrolls=useRef(new Map()),here=useRef(routeNow),depth=useRef(0)
 const sampleId=useRef(sampleRoute?.[2]?sampleRoute[2]+'/'+sampleRoute[3]:'')
 const {page,id,parent}=routeNow,locked=mode==='locked',ready=!locked&&!!(data.txns.length||data.manual?.length)
 const tab=mainPages.includes(page)?page:['Investigation','Drift','Refunds'].includes(page)?'Discover':parent
 const p=state.Subscriptions
 const P=<K extends keyof ViewState,>(name:K,delta:Partial<ViewState[K]>)=>setState(st=>({...st,[name]:{...st[name],...delta}}))
 const report=useMemo(()=>{const r=inspect(data);for(const t of r.services)if(data.meta?.[t.id]?.logo)t.logo=data.meta[t.id].logo;return r},[data])
 const subs=useMemo(()=>items(data,report).sort((a,b)=>p.order===1?a.nextDate.localeCompare(b.nextDate):p.order===2?a.name.localeCompare(b.name):p.order===3?a.monthly-b.monthly:b.monthly-a.monthly),[data,p.order])
 unit=data.currency||'USD'
 const s=subs.find(x=>x.id===id),cancel=subs.find(x=>x.id===cancelId),all=subs.filter(x=>!x.archived&&working(data.status[x.id])),asof=data.asof||data.txns.at(-1)?.date||iso(new Date())
 const notify=(t='',prev?:Data|null)=>{clearTimeout(timer.current);T(t);U(prev);timer.current=setTimeout(()=>{T('');U(null)},6500)}
 function setRoute(r:Route,replace=false){
 scrolls.current.set(here.current.seq,scrollY);here.current=r
 if(!replace)depth.current++
 routes.current.set(r.seq,{r,level:depth.current})
 try{history[replace?'replaceState':'pushState']({seq:r.seq},'',hashPath(r,sampleId.current))}catch{}
 R(r);E('');C('')
 }
 function go(dest:string,x?:{id:string;nextDate?:string}){
 if(busy.current)return
 if(dest==='Renewals'&&x?.nextDate)P('Renewals',{start:monthStart(x.nextDate),chosen:x.nextDate,list:false,range:0,annualOnly:false})
 if(page===dest&&!x){window.scrollTo({top:0,behavior:reduced()?'instant':'smooth'});return}
 setRoute({...route(dest,x?.id,tab),sample:mode==='sample'})
 }
 const back=()=>{if(depth.current>0)history.back();else setRoute({...route(ready?'Subscriptions':locked?'Vault':'Import'),sample:mode==='sample'},true)}
 useLayoutEffect(()=>{history.scrollRestoration='manual';setRoute(routeNow,true)
 const change=(e:PopStateEvent)=>{const prev=routes.current.get(e.state?.seq)
 if(!prev){history.replaceState({seq:here.current.seq},'',hashPath(here.current,sampleId.current));return}
 scrolls.current.set(here.current.seq,scrollY);depth.current=prev.level;here.current=prev.r;R(prev.r);C('');E('')}
 window.addEventListener('popstate',change)
 return()=>window.removeEventListener('popstate',change)},[])
 useLayoutEffect(()=>{document.title='Found it · '+page;window.scrollTo(0,scrolls.current.get(routeNow.seq)||0);if(page!=='Vault')document.querySelector('main')?.focus({preventScroll:true})},[routeNow.seq])
 function reset(page:string,sample=mode==='sample'){routes.current.clear();scrolls.current.clear();depth.current=0;setRoute({...route(page),sample},true)}
 function enter(d:Data,m:string,key:Session|null=null){
 // Earlier vaults stored USD transactions without an explicit currency or statement date.
 if(m==='vault'&&d.txns.length&&(!d.currency||!d.asof)){
 const txns=[...d.txns].sort((a,b)=>a.date.localeCompare(b.date))
 d={...d,txns,currency:d.currency||'USD',asof:d.asof||txns[txns.length-1].date}
 }
 sampleId.current=m==='sample'&&d.scenario!=null?(d.scenario+1)+'/'+d.stage:''
 S(key);M(m);Z(d);F(undefined);D(undefined);setState(fresh());notify();reset(m==='locked'?'Vault':d.txns.length||d.manual?.length?'Subscriptions':'Import',m==='sample')
 }
 const lock=async()=>{if(busy.current)return;if(mode==='temporary'&&ready&&!await ask('Leave this session? Unsaved information will be cleared.'))return;enter(EMPTY,'locked')}
 async function demo(){if(!locked&&ready&&!await ask('Leave your current view and open sample data? Unsaved changes will be lost.'))return;enter(sampleData(),'sample')}
 useEffect(()=>{let alive=true;const t=setTimeout(()=>{if(alive)V(v=>v??false)},800);hasVault().then(v=>{if(alive)V(v)}).catch(()=>V(false));return()=>{alive=false;clearTimeout(t);clearTimeout(timer.current)}},[])
 useEffect(()=>{if(!session)return;let last=Date.now();const check=()=>{if(Date.now()-last>(data.idle||15)*60000&&!busy.current){lock();return true}}
 const touch=()=>{if(!check())last=Date.now()};const iv=setInterval(check,3000)
 const events=['keydown','pointerdown','wheel','focus'];events.forEach(k=>window.addEventListener(k,touch))
 return()=>{clearInterval(iv);events.forEach(k=>window.removeEventListener(k,touch))}},[session,data.idle])
 async function update(d:Data,message='Updated',where='',undoable=true){
 if(busy.current)return;busy.current=true;W(true);E('')
 try{if(session)await session.save(d);if(d.sample&&d.scenario!=null)sampleId.current=(d.scenario+1)+'/'+d.stage;Z(d);C('');notify(message,undoable?data:null)
 if(where==='back')back();else if(where){setState(fresh());F(undefined);D(undefined);reset(where)}
 }catch(e){C('');if(e instanceof Conflict){if(session&&await ask('Another tab changed or removed this vault. Reload before saving again. Download your unsaved version as an encrypted backup?')){
 try{const r=await session.pack(d);download(JSON.stringify({version:1,salt:[...r.salt],iv:[...r.iv],data:[...new Uint8Array(r.data)]}),'Unsaved-Found-it.json')}catch{E('Backup failed. Keep this tab open.');return}}
 E('Vault changed. Reload to unlock the current version.');return}E('Could not save. Your previous information is unchanged. Check browser storage.')}
 finally{busy.current=false;W(false)}
 }
 const mark=(key:string,st:string,date=data.sample?asof:localDay())=>{const flags={...data.flags},cancelledAt={...data.cancelledAt};delete flags[key];if(st==='cancelled')cancelledAt[key]=date;else delete cancelledAt[key];update({...data,actions:{...data.actions,[key]:[...data.actions?.[key]||[],{st,date}]},flags,status:{...data.status,[key]:st},cancelledAt},st==='keep'?'Kept in your total':st==='cancelled'?'Marked as cancelled':'Subscription updated')}
 const cats=['All',...[...new Set(subs.map(s=>s.category||'Uncategorised'))].sort()]
 const shown=subs.filter(s=>(!p.filter||(p.filter===1?!s.archived&&working(data.status[s.id]):data.status[s.id]===['','','keep','later','pending','cancelled','excluded'][p.filter]))&&(!p.cycle||s.cadence===cycles[p.cycle-1])&&(!p.cat||(s.category||'Uncategorised')===cats[p.cat])&&matches(s,p.q,asof,data.status[s.id]))
 function edit(v:Edit){
 const d={...data,currency:unit}
 if(!s){
   const {amount,monthly,nextDate,cadence}=v
   if(amount==null||monthly==null||!nextDate||!cadence)return E('Complete the price and schedule first.')
   d.manual=[...data.manual||[],{...v,amount,monthly,nextDate,cadence,id:crypto.randomUUID(),manual:true,charges:[]}]
 }else if(s.manual)d.manual=(data.manual||[]).map(x=>x.id===s.id?{...x,...v}:x)
 else d.meta={...data.meta,[id]:{...data.meta?.[id],...v}}
 update(d,'Subscription saved',ready?'back':'Subscriptions')
 }
 async function savePassword(e:React.FormEvent<HTMLFormElement>){
 e.preventDefault();const f=new FormData(e.currentTarget),pass=String(f.get('pass'));if(pass!==f.get('repeat'))return E('Passphrases must match.')
 if(busy.current)return;busy.current=true
 try{
 if(session)await Session.unlock(String(f.get('old')))
 else if(await hasVault())return E('A vault already exists. Unlock it before saving.')
 const key=await Session.create(pass);await key.save(data,session||key);V(true);S(key);M('vault');reset('Subscriptions');notify('Vault saved')
 }catch(e){E(e instanceof Conflict?'Vault changed in another tab. Reload to continue.':'Check your passphrase and browser storage.')}finally{busy.current=false}
 }
 async function erase(){if(!await ask('Permanently erase this vault? You cannot undo this.'))return
 try{await session!.erase();V(false);enter(EMPTY,'locked')}catch{E('Could not erase the vault.')}}
 function compare(d:Imported){D(d);go('Compare')}
 function nextSample(){
 try{
 const tx=inspect(data).services.filter(t=>t.cadence==='monthly'&&!t.manual).flatMap(s=>[1,2].map(n=>({date:next(s.last.date,s.cadence,n),description:s.last.description,amount:s.name==='Spotify'?13.99:s.amount})))
 tx.push({date:'2025-08-19',description:'CITY MARKET',amount:58.29},{date:'2025-09-30',description:'UBER TRIP',amount:16.83})
 compare(merge(data,tx,'USD'))
 }catch(e){E(e instanceof Error?e.message:String(e))}
 }
 const previous=mode==='sample'&&!pending?.sample?EMPTY:data
 const dashboard=<Dashboard report={report} mode={mode} subs={subs} shownRows={shown} status={data.status} flags={data.flags||{}} open={go} onStatus={mark} onCancel={C} annual={p.annual} onAnnual={()=>P('Subscriptions',{annual:!p.annual})} order={p.order} onReimport={()=>go('Import')} reviewAll={p.all} showAll={()=>P('Subscriptions',{all:!p.all})} tools={<Toolbar subs={subs} shown={shown} go={go} sort={p.order} setSort={order=>P('Subscriptions',{order})} params={p} P={d=>P('Subscriptions',d)}/>}/>
 useEffect(()=>{if(restoring)scenario(Number(sampleRoute![2])-1,sampleRoute![3],true)},[])
 async function scenario(i:number,part='csv',reload=false){
 if(busy.current)return
 if(mode==='temporary'&&ready&&!await ask('Leave this temporary workspace? Unsaved changes will be cleared.'))return
 busy.current=true
 try{
 const f=(await import('./scenarios.json')).default[i]
 if(!f||!['csv','A','B'].includes(part))throw Error('Invalid scenario')
 const content=part==='A'?f.A:part==='B'&&!reload?f.B:f.csv
 if(!content)throw Error('Unavailable statement')
 const x=read(await unpack(content)),rows=convert(x.rows,x.map,x.dayFirst,x.positive,x.h)
 const d=merge(!reload&&part==='B'?data:EMPTY,rows,f.currency,'Primary',f.title+(part==='csv'?'':' · Part '+part))
 d.sample=true;d.scenario=i;d.stage=part
 if(i===7)d.trials=[{name:'Notion',date:'2026-12-12',deadline:'2026-12-11',amount:10,annual:false,id:'sample-trial'}]
 if(i===6){const row=d.txns.find(t=>t.description==='CANVA TEMPLATE BUNDLE');if(row)d.claims={[stamp(row)]:{amount:row.amount,due:addDays(row.date,14)}}}
 if(reload){Z(d);if(part==='B')notify('Full statement restored. Sample decisions reset.')}
 else if(part==='B'){D(d);setRoute({...route('Compare'),sample:true})}
 else enter(d,'sample')
 }catch(e){if(reload)enter(sampleData(),'sample');E('Unable to load that scenario. Please try again.')}finally{busy.current=false;restoreDone(false)}
 }
 if(restoring)return <main role="status">Opening sample…</main>
 const screen=()=>{
 if(page==='Research')return <Research/>
 if(locked&&page!=='Explore')return vault===null?null:<Unlock explore={()=>go('Explore')} exists={vault} onOpen={(key,d)=>{V(true);enter(d,'vault',key)}} onReset={async()=>{await wipeVault();V(false)}}/>
 switch(page){
 case 'Explore':return <section className="page"><h1 className="display-hero">Explore Found it.</h1><div className="extra pad"><button className="btn-primary" onClick={demo}>Try a sample statement</button><button className="btn-outline" onClick={()=>enter(EMPTY,'temporary')}>Continue without saving</button><button className="btn-ghost" onClick={back}>Back</button></div></section>
 case 'Import':return <><Import temporary={!session} onData={(text,filename)=>{F({...read(text),filename});go('Mapping')}} sample={mode==='sample'?(data.asof?.startsWith('2025-07')?nextSample:demo):demo} comparing={mode==='sample'&&data.asof?.startsWith('2025-07')}/><div className="extra narrow"><button className="link" onClick={()=>go('Scenarios')}>Explore scenarios</button><button className="link" onClick={()=>go('History')}>Import history</button><button className="link" onClick={()=>download(SAMPLE_CSV,'Found-it-sample.csv','text/csv')}>Download example CSV</button><button className="link" onClick={()=>go('Settings')}>Backup and restore</button><button className="link" onClick={()=>go('Add')}>Add manually</button>{ready&&<button onClick={back} className="link">Back</button>}</div></>
 case 'Subscriptions':return <>{mode==='sample'&&data.stage==='A'&&<div className="stage"><span>Mark Headspace cancelled, then load the next statement.</span><button className="btn-secondary" onClick={()=>data.scenario!=null&&scenario(data.scenario,'B')}>Load part B</button></div>}{dashboard}</>
 case 'Discover':return <Discover data={data} report={report} go={go} p={state.Discover} P={d=>P('Discover',d)} mode={mode}/>
 case 'Renewals':return <Renewals data={data} all={all} asof={asof} go={go} p={state.Renewals} P={d=>P('Renewals',d)}/>
 case 'Spending':return <Spending subs={subs} data={data} asof={asof} go={go} p={state.Spending} P={d=>P('Spending',d)}/>
 case 'Savings':return <Savings all={all} go={go} p={state.Savings} P={d=>P('Savings',d)} cancel={C}/>
 }
 return <section className="subpage"><button className="back" onClick={back}><ArrowLeft/> Back</button>
 {page==='Investigation'&&<Investigation f={report.findings.find(x=>x.id===id)} data={data} go={go} back={back} update={update}/>}
 {page==='Drift'&&<Drift report={report} data={data} go={go}/>}
 {page==='History'&&<Records report={report} data={data} go={go} update={update}/>}
 {page==='Refunds'&&<Refunds data={data} id={id} report={report} go={go} update={update}/>}
 {page==='Scenarios'&&<Lab start={scenario}/>}
 <ExtraPage {...{data,update,s,all,subs,asof,report,go,id,page}}/>{heading[page]&&<h1 className="display-lg pageHeading">{heading[page]}</h1>}
 {page==='Details'&&s&&<Detail s={s} go={go} mark={mark} cancel={C} status={data.status[id]}/>}
 {page==='Details'&&!s&&<p>This service is no longer in your list.</p>}
 {(page==='Add'||page==='Edit')&&<EditPage s={s} asof={asof} save={edit}/>}
 {page==='Mapping'&&file&&<Mapping file={file} base={mode==='sample'?EMPTY:data} apply={compare}/>}
 {page==='Compare'&&pending&&<Comparison base={previous} pending={pending} apply={()=>{if(mode==='sample'&&!pending.sample){enter(pending,'temporary');return}update(pending,'Statement imported','Subscriptions',!!data.txns.length)}}/>}
 {page==='Changes'&&<div className="split equal"><section><h2 className="heading ruled">Through {long(asof)}</h2><ChangeList subs={subs} go={go} data={data}/></section><div><p className="lead">Compare payments and prices with your next statement. Existing decisions carry over.</p><div className="extra pad"><button className="btn-primary" onClick={()=>go('Import')}>Import new statement</button>{mode==='sample'&&data.asof?.startsWith('2025-07')&&<button className="btn-outline" onClick={nextSample}>Compare two sample months</button>}</div></div></div>}
 {page==='Settings'&&<div className="split equal"><div className="formBlock">
 <Appearance full/><h2 className="heading">Privacy and storage</h2><button className="link" onClick={()=>go('History')}>Accounts and import history <ArrowRight/></button>
 <p>{session?'Your vault is encrypted on this device.':mode==='sample'?'Sample snapshot through '+long(asof)+'. Edits reset on reload or exit.':'Your session is temporary. Closing the tab clears unsaved payments.'} Found it never connects to your bank.</p>
 <div className="infoRow">Statement currency<span>{unit}</span></div>
 <p className="fine">Currency and date format are confirmed at import. Different currencies are kept separate.</p>
 {session&&<Choose label="Lock after inactivity" choices={['5 minutes','15 minutes','30 minutes','1 hour']} value={[5,15,30,60].indexOf(data.idle||15)} set={i=>update({...data,idle:[5,15,30,60][i]},'Lock timer updated','',false)}/>}
 {mode!=='sample'&&(session||!vault)&&<button className="btn-secondary" onClick={()=>go('Save')}>{session?'Change passphrase':'Create vault'}</button>}
 <div className="infoRow"><button className="link" onClick={lock}>{session?'Lock vault':mode==='sample'?'Exit sample':'End session'}</button>{session&&<button className="danger" onClick={erase}>Erase vault</button>}</div>
 </div><div className="panel formBlock"><h2 className="heading">Backup and restore</h2>{mode==='sample'?<><p>Exit the sample to create a private vault or restore an encrypted backup in a temporary session.</p><button className="btn-primary" onClick={lock}>Go to vault</button><button className="btn-ghost" onClick={()=>enter(EMPTY,'temporary')}>Use temporary session</button></>:<Backup session={session} data={data} restore={d=>update(d,'Backup restored','Subscriptions')}/>}</div></div>}
 {page==='Save'&&<form className="editor panel formBlock narrow" onSubmit={savePassword}><p>Use at least eight characters. Lost passphrases cannot be recovered.</p>{session&&<label>Current passphrase<input required type="password" name="old" className="input"/></label>}<label>New passphrase<input type="password" required minLength={8} className="input" name="pass"/></label><label>Confirm passphrase<input type="password" required name="repeat" className="input"/></label><button className="btn-primary">Save vault</button></form>}
 </section>}
 return <div className={'relative min-h-screen overflow-x-clip '+(ready?'workspace':'')}><Mesh/>
 {ready?<Nav go={go} page={page} tab={page!=='Research'&&mainPages.includes(tab)?tab:''} mode={mode} leave={lock}/>:<Header view={page==='Research'?'research':'home'} go={v=>go(v==='research'?'Research':locked?'Vault':'Import')} onLock={locked?undefined:lock}/>}
 <main key={routeNow.seq} tabIndex={-1} className="relative mx-auto max-w-[1080px] px-4 pb-24 sm:px-6">{screen()}</main>
 <footer className="relative border-t border-hairline px-6 py-10 text-center text-[13px] text-mute">{locked||session?'Found it runs entirely in your browser. Statements are encrypted on-device and never uploaded.':mode==='sample'?'Sample data · Changes reset on reload or exit.':'Temporary session · Nothing is saved.'}</footer>
 {cancel&&<CancelFlow sub={cancel} onClose={()=>C('')} today={data.sample?asof:localDay()} onDone={date=>mark(cancel.id,'cancelled',date)} onPending={()=>mark(cancel.id,'pending')}/>}
 {(msg||error||saving)&&<div className="feedback" role="status">{saving?'Saving…':error||msg}{error?<button onClick={()=>E('')}>Dismiss</button>:undo&&!saving&&<button onClick={()=>update(undo,'Change undone','',false)}>Undo</button>}</div>}
 </div>
}
function Comparison({base,pending,apply}:{base:Data;pending:Imported;apply:()=>void}){
 const n=(d:Data)=>sum(items(d).filter(s=>!s.archived&&working(d.status[s.id])),'monthly'),before=n(base),after=n(pending),delta=after-before,prev=unit
 const cash=(x:number)=>x.toLocaleString(pending.currency==='INR'?'en-IN':'en-US',{style:'currency',currency:pending.currency})
 return <div className="split equal"><section><p>{base.txns.length?'Change in monthly commitments':'Monthly commitments'}</p><div className="display-hero pad">{base.txns.length&&delta>0?'+':''}{cash(base.txns.length?delta:after)}</div>
 <p className="fine">{countTitle(pending.txns.length-base.txns.length,'new transaction')} · Through {long(pending.asof)}</p>
 <div className="infoRow">Previous monthly total<span>{cash(before)}</span></div><div className="infoRow">New monthly total<span>{cash(after)}</span></div>
 {pending.changes.map((x,i)=><p className="entry" key={i}>{x}</p>)}
 <button className="btn-primary padTop" onClick={apply}>{base.txns.length?'Merge statement':'Confirm import'}</button></section><aside><h2 className="heading ruled">Recurring services</h2>{items(pending).map(s=><div className="entry" key={s.id}><Brand s={s}/><span>{titleFor(s)}<small>{s.archived?'No recent charges':stateLabel(pending.status[s.id])}</small></span>{cash(s.amount)} / {per[s.cadence]}</div>)}{!items(pending).length&&<p className="pad">No recurring payments detected in this period.</p>}</aside></div>
}

import {Compass, Layers, ChartNoAxesColumn, FileText, CircleHelp, History as HistoryIcon, CircleCheck, RotateCcw, Wallet, ArrowDownLeft, CalendarClock} from 'lucide-react'
import {inspect,pay,stamp,monthIndex,monthStr} from './lib/ledger'
import {removeImport} from './lib/flow'
import {unpack,extract} from './lib/pdf'
import fixtures from './examples.json'
const levels=['Confirmed','Worth checking','Needs input']
const effect=(f:Finding)=>f.type==='Price history'?((f.delta>0?'+':f.delta<0?'−':'')+money(f.value)):f.value?money(f.value):''
const context=(f:Finding)=>f.type==='Refund'?(f.expected>f.received?'difference':'credited'):({'Possible duplicate':'second charges','Price history':'per month','Usage':'paid to date','Refund':'credited','After cancellation':'since cancellation','Credit':'credit'} as Record<string,string>)[f.type]||''
const countTitle=(n:number,word:string)=>n+' '+word+(n===1?'':'s')
function SymbolFor({f}:{f:Finding}){
 const Icon=({'Unknown':CircleHelp,Refund:RotateCcw,Overlap:Layers,Schedule:CalendarClock,Coverage:FileText,Credit:Wallet} as Record<string,LucideIcon>)[f.type]||Compass
 return "s" in f&&!f.s.ambiguous?<Brand s={f.s}/>:Object.hasOwn(brands,brandKey(f.name))?<Brand s={{name:f.name}}/>:<span className="discIcon"><Icon/></span>
}
function Verdict({f}:{f:Finding}){return <span className={'level l'+f.level}>{f.decision||levels[f.level]}</span>}
function FindingRow({f,go}:{f:Finding;go:Go}){
 return <button className="finding" onClick={()=>go('Investigation',f)}>
 <SymbolFor f={f}/><span className="reason"><small>{f.name} · {f.type}</small><strong>{f.title}</strong><span>{f.sub}</span></span>
 <span className="impact">{effect(f)}<small>{context(f)}</small></span><Verdict f={f}/><ChevronRight/></button>
}
function Discover({go,data,report,p,P,mode}:AnalysisProps & Controls<'Discover'> & {mode:string}){
 const open=report.findings.filter(f=>!f.decision),reviewed=report.findings.filter(f=>f.decision)
 const views=[open,...levels.map((l,i)=>open.filter(f=>f.level===i)),reviewed]
 const list=views[p.filter],price=report.findings.filter((f):f is PriceChange=>f.type==='Price history'&&!f.s.archived&&working(data.status[f.s.id]))
 const change=price.reduce((n,f)=>n+f.delta,0)
 const since=data.txns[0]?.date
 return <section className="page discovery"><div className="dHero">
 <div><p>Discover · {since&&data.asof?short(since)+' '+since.slice(0,4)+' to '+short(data.asof)+' '+data.asof.slice(0,4):'Manual entries'}</p>
 <h1 className="figure-xl">{open.length||'All clear'}<span>{open.length?' to review':''}</span></h1>
 <p className="dIntro">{open.length?countTitle(views[1].length,'confirmed finding')+' · '+views[2].length+' worth checking · '+views[3].length+' need input':'No open findings. Import another statement to check for changes.'}</p></div>
 <button className="driftLink" onClick={()=>go('Drift')}><span><ChartNoAxesColumn/>Price changes <ArrowRight/></span><strong>{change<0?'−':change>0?'+':''}{money(Math.abs(change))}<small> / month</small></strong><small>First recorded rates to latest</small></button></div>
 <div className="dTools"><div className="tabstrip" role="group" aria-label="Filter findings">{['All open',...levels,'Reviewed'].map((t,i)=><button key={t} aria-pressed={p.filter===i} onClick={e=>{P({filter:i});e.currentTarget.scrollIntoView({inline:'nearest',block:'nearest',behavior:reduced()?'instant':'smooth'})}}>{t} <span>{views[i].length}</span></button>)}</div>
 <div className="rowActions"><button className="link" onClick={()=>go('Review')}><ReceiptText/> Monthly review</button><button className="link" onClick={()=>go('History')}><HistoryIcon/> Import history</button></div></div>
 {list.map(f=><FindingRow key={f.key} f={f} go={go}/>)}
 {!list.length&&<p className="pad">Nothing in this view yet.</p>}
 <div className="dFoot"><button className="btn-outline" onClick={()=>go('Refunds')}><RotateCcw/> Track a refund</button><button className="link" onClick={()=>go('Import')}>Import statement</button>{mode==='sample'&&<button className="link" onClick={()=>go('Scenarios')}>Explore scenarios</button>}</div></section>
}
function Proof({rows}:{rows:Posting[]}){
 const [limit,L]=useState(8)
 return <section className="proof"><div className="between ruled"><h2 className="heading">Statement evidence</h2><small>{countTitle(rows.length,'row')}</small></div>
 {[...rows].reverse().slice(0,limit).map((r,i)=><div key={i} className="entry"><span><small>{long(r.date)} · {pay(r)}</small>{r.description}<small>{r.ref||'No reference'}{r.fx?' · '+r.original+' '+r.fx:''}</small></span><div className={r.amount<0?'credit':''}>{r.amount<0?'+':''}{money(Math.abs(r.amount))}</div></div>)}
 {rows.length>limit&&<button className="link pad" onClick={()=>L(limit+30)}>Show more payments</button>}</section>
}
function PriceSteps({s}:{s:Service}){
 const {base,steps,last}=s
 if(!base?.length||!steps?.length||!last)return null
 if(base.some(t=>t.fx))return <section><h2 className="heading ruled">Original and settled charges</h2>{base.map((t,i)=><div className="entry" key={i}><span>{long(t.date)}<small>{t.fx} {t.original?.toFixed(2)}</small></span>{money(t.amount)}</div>)}{last.fx&&last.original!=null&&base[0].original!=null&&base.every(t=>t.fx===last.fx&&t.original)&&<p>Original change · {last.fx} {(last.original-base[0].original).toFixed(2)}</p>}<p>Settlement change {money(last.amount-base[0].amount)}. This can include exchange movements.</p></section>
 const first=steps[0].v,now=steps[steps.length-1].v,delta=now-first,extra=base.reduce((n,t)=>n+t.amount-first,0)
 return <section><h2 className="heading ruled">All recorded rates</h2>
 {steps.map((z,i)=><div className="entry" key={z.date}><span>{long(z.date)}<small>{countTitle(z.count,'payment')}</small></span>{i>0&&<small>{z.v>steps[i-1].v?'+':'−'}{money(Math.abs(z.v-steps[i-1].v))}</small>}<strong>{money(z.v)}</strong></div>)}
 <p className="change">{Math.abs(delta/first*100).toFixed(1)}% {delta<0?'lower':'higher'} than the first rate. You paid {money(Math.abs(extra))} {extra<0?'less':'more'} across the recorded period. At the latest rate, the annual difference is {money(Math.abs(delta)*factor(s.cadence)*12)}.</p></section>
}
function Investigation({f,data,go,update,back}:Section<'data'|'go'|'update'> & {f?:Finding;back:()=>void}){
 if(!f)return <p>These payments are no longer in the statement.</p>
 const s="s" in f?f.s:undefined
 const decide=(answer:string)=>update({...data,...(f.type==='Possible duplicate'?{splits:{...data.splits,[f.s.id]:answer==='Separate plans'}}:{}),decisions:{...data.decisions,[f.key]:answer}},answer?'Updated review':'Reopened','back')
 const identify=(e:React.FormEvent<HTMLFormElement>)=>{e.preventDefault();const label=String(new FormData(e.currentTarget).get('merchant')||'').trim()
 if(label&&s)update({...data,aliases:{...data.aliases,[s.id]:label}},'Merchant identified','back')}
 const options=f.decision?['Reopen']:({'Possible duplicate':['Confirmed duplicate','Separate plans','Dismiss'],Usage:['Used this week','Used this month','Longer ago','Unsure'],Unknown:['Dismiss'],'After cancellation':['Authorised restart','Final charge','Reviewed'],Overlap:['Keep both','Reviewed'],Refund:['Reviewed']} as Record<string,string[]>)[f.type]||['Reviewed','Dismiss']
 return <><div className="investTop"><SymbolFor f={f}/>{f.name} · {f.type}<Verdict f={f}/></div>
 <div className="split investigate"><section><h1 className="display-hero">{f.title}</h1><p className="lead">{f.sub}</p>
 {f.type==='Possible duplicate'&&<div className="pairs"><h2 className="heading ruled">Matched payments</h2>{f.duos.slice().reverse().map(([a,b],i)=><div className="pair" key={i}>{[a,b].map((r,j)=><div key={j}><small>{long(r.date)}</small><strong>{money(r.amount)}</strong><small>{pay(r)}</small></div>)}</div>)}<p className="fine pad">One payment per pair is shown as a possible extra. Both appear in recorded spending.</p></div>}
 {f.type==='Price history'&&<PriceSteps s={f.s}/>}
 {f.gaps&&<div className="change">{f.gaps.map(m=>month(m+'-01')).join(', ')}</div>}
 {f.type==='Refund'&&<><div className="infoRow">{f.due?'Expected amount':'Original payment'}<span>{money(f.expected)}</span></div><div className="infoRow">Credits found<span>{money(f.received)}</span></div></>}
 {f.type==='Unknown'&&<form className="formBlock pad" onSubmit={identify}><label>Recognise this merchant?<input className="input" name="merchant" maxLength={60} required placeholder="Enter a service name"/></label><p className="fine">This name will apply to recurring payments with the same description pattern in this workspace.</p><button className="btn-primary">Identify merchant</button></form>}
 <Proof rows={f.rows}/></section>
 <aside className="panel formBlock decision">{effect(f)&&<div><small>{context(f)}</small><div className="display-lg num">{effect(f)}</div></div>}
 <h2 className="heading">{f.decision?'Review complete':'Your decision'}</h2>
 <p className="fine">{f.type==='Usage'?'When did you last use this service? Found it can only see your payments.':f.type==='Possible duplicate'?'Separate plans counts recurring billing paths independently. Reopen to combine them. Neither action cancels a plan.':'Your review stays on this device. It does not change the underlying transactions.'}</p>
 {f.type==='Refund'&&<button className="btn-outline" onClick={()=>go('Refunds',{id:stamp(f.rows[0])})}>Set refund terms</button>}
 {f.type==='Possible duplicate'&&!f.decision&&<p>Monthly estimate if separate · {money(items({...data,splits:{...data.splits,[f.s.id]:true}}).filter(x=>!x.archived&&working(data.status[x.id])).reduce((n,x)=>n+x.monthly,0))}</p>}
 {options.map((o,i)=><button key={o} className={i?'btn-outline':'btn-primary'} onClick={()=>decide(f.decision?'':o)}>{o}</button>)}
 {s&&!s.ambiguous&&<button className="link" onClick={()=>go('Details',s)}>View subscription <ChevronRight/></button>}
 {f.type==='Coverage'&&<button className="link" onClick={()=>go('History')}>Check import history</button>}
 <button className="link" onClick={back}>Back to previous page</button>
 </aside></div></>
}

function Drift({report,go,data}:AnalysisProps){
 const rates=report.findings.filter((f):f is PriceChange=>f.type==='Price history'&&!f.s.archived&&working(data.status[f.s.id]))
 const delta=rates.reduce((v,f)=>v+f.delta,0),extra=rates.reduce((v,f)=>v+f.s.base.reduce((sum,t)=>sum+t.amount-f.s.base[0].amount,0),0)
 return <><h1 className="display-hero">How prices <span className="text-mute">changed.</span></h1>
 <div className="split drift"><div><Total n={Math.abs(delta)} label={delta<0?'less each month':'more each month'}/>
 <p className="lead">Across {countTitle(rates.length,'active plan')} with rate changes. This compares the first and latest rate for each plan, using settled amounts, including exchange movements.</p></div>
 <div><div className="infoRow">Annual difference<span>{money(delta*12)}</span></div><div className="infoRow">Paid above initial rates, net<span>{money(extra)}</span></div><p className="fine pad">An estimate against original prices, including discounts. No action has been taken.</p></div></div>
 {rates.map(f=><FindingRow key={f.id} f={f} go={go}/>)}{!rates.length&&<p className="pad">No confirmed rate changes in your active plans.</p>}</>
}
function Records({data,report,go,update}:AnalysisProps & Section<'update'>){
 const remove=async (id:string)=>{if(await ask('Remove this statement and recalculate your subscriptions?')){const next=removeImport(data,id);update(next,'Import removed',next.txns.length||next.manual?.length?'':'Import')}}
 return <><div className="between wrap"><h1 className="display-hero">Import history</h1><button className="btn-primary" onClick={()=>go('Import')}>Import statement</button></div>
 <p className="lead">{data.txns.length.toLocaleString()} rows across {countTitle(report.covered.size,'account')} · {report.credits.length} credits</p>
 <div className="split drift"><div><h2 className="heading ruled">Statement coverage</h2>
 {[...report.covered.values()].map(({name,rows,ms,gaps})=>{
 let start=+rows[0].date.slice(0,4),end=+rows[rows.length-1].date.slice(0,4)
 return <div className="coverage" key={name}><h3>{name}</h3><p className="fine">{long(rows[0].date)} to {long(rows[rows.length-1].date)}</p>
 {Array.from({length:Math.min(50,end-start+1)},(_,i)=>start+i).map(year=><div key={year} className="yr"><small>{year}</small>{Array.from({length:12},(_,i)=>{let m=monthStr(year*12+i);return <span key={m} title={month(m+'-01')+(ms.has(m)?' · Activity':gaps.includes(m)?' · Missing':' · Outside range')} className={ms.has(m)?'present':gaps.includes(m)?'missing':''}>{short(m+'-01')[0]}</span>})}</div>)}
 <p className="fine">{gaps.length?'No rows in '+gaps.map(m=>month(m+'-01')).join(', '):'Activity in every month between the first and last row.'}</p></div>})}
 <p className="fine pad">Coloured months contain at least one transaction. Partial statements can still leave gaps.</p>
 <h2 className="heading ruled">Payment methods</h2>{[...new Set<string>(data.txns.map(pay))].map(v=><p key={v} className="infoRow">{v}</p>)}</div>
 <section><h2 className="heading ruled">Imported files</h2>{[...(data.imports||[])].reverse().map(b=><div className="coverage" key={b.id}><h3>{b.file}</h3><p className="fine">{b.source} · {long(b.date.slice(0,10))}</p><p>{b.count.toLocaleString()} rows added · {b.skipped} repeats ignored</p><button className="danger" onClick={()=>remove(b.id)}>Remove statement</button></div>)}
 {data.txns.some(t=>!t.batch)&&<p className="fine pad">Earlier transactions have no recorded import file.</p>}</section></div></>
}
function Refunds({data,id,report,go,update}:AnalysisProps & Section<'update'|'id'>){
 const [q,Q]=useState(''),[key,K]=useState(id)
 const rows=useMemo(()=>data.txns.filter(t=>t.amount>0).slice().reverse(),[data])
 const row=rows.find(r=>stamp(r)===key),claim=data.claims?.[key]
 const save=(e:React.FormEvent<HTMLFormElement>)=>{e.preventDefault();const form=new FormData(e.currentTarget);update({...data,claims:{...data.claims,[key]:{amount:Number(form.get('cost')),due:String(form.get('due'))}}},'Refund added to Discover');K('');Q('')}
 return <><h1 className="display-hero">Track a refund</h1><p className="lead">Select the original payment. Enter the terms the merchant promised so Found it can check your credits.</p>
 <div className="split drift"><section>
 {row?<form className="formBlock" onSubmit={save}><button type="button" className="link" onClick={()=>K('')}>Choose another payment</button><h2 className="heading">{row.description}</h2><p className="fine">{long(row.date)} · {money(row.amount)} · {row.ref}</p><label>Expected refund ({unit})<input name="cost" className="input" type="number" required min=".01" step=".01" max={row.amount} defaultValue={claim?.amount||row.amount}/></label><DateField label="Promised by" key={key} name="due" min={row.date} initial={claim?.due}/><button className="btn-primary">Save refund</button>{claim&&<button className="btn-ghost" type="button" onClick={()=>{let claims={...data.claims};delete claims[key];update({...data,claims},'Tracking stopped');K('')}}>Stop tracking</button>}</form>:<>
 <label>Search posted payments<input className="input" value={q} placeholder="Merchant or transaction reference" onChange={e=>Q(e.target.value)}/></label>
 {rows.filter(r=>(r.description+' '+r.ref).toLowerCase().includes(q.toLowerCase())).slice(0,12).map((t,i)=><button className="entry" key={i} onClick={()=>K(stamp(t))}><span>{t.description}<small>{long(t.date)} · {t.ref||t.source}</small></span>{money(t.amount)}</button>)}</>}
 </section><div><h2 className="heading ruled">Credit matches</h2>{!report.refunds.length&&<p className="pad fine">No matching refund credits or tracked payments yet.</p>}{report.refunds.map(f=><button className="entry" key={f.id} onClick={()=>go('Investigation',f)}><span>{f.name}<small>{f.title}</small></span>{effect(f)}<ChevronRight/></button>)}</div></div></>
}
function Lab({start}:{start:(i:number,part?:string)=>void}){
 return <><h1 className="display-hero">Explore a <span className="text-mute">statement.</span></h1><p className="lead">Each scenario opens a fresh sample on this device. Your private vault stays separate. Case 07 includes a promised Canva refund. Case 08 includes a sample Notion reminder.</p>
 <div className="lab">{fixtures.map((c,i)=><button key={i} className="entry" onClick={()=>start(i)}><em>{String(i+1).padStart(2,'0')}</em><span>{c.title}<small>{c.currency} · {c.count.toLocaleString()} transactions</small></span><ArrowRight/></button>)}</div>
 <div className="pad"><h2 className="heading">Test a cancellation</h2><p className="fine pad">Open the first statement. Mark Headspace cancelled, then import the second part in the same sample.</p>
 <div className="extra">{[5,11].map(i=><button className="btn-outline" key={i} onClick={()=>start(i,'A')}>Case {i+1} · Part A</button>)}</div></div></>
}

import {processFile} from './lib/importer'
import { Bell, Users, CalendarCheck, Landmark, ReceiptText, SlidersVertical, ChartPie, GitCompare, Store } from 'lucide-react'
function Links({go,s=undefined,items}: {go:Go;s?:Service;items:[string,string,LucideIcon][]}){return <div className="nextLinks">{items.map(([key,label,Icon])=><button key={key} className="link" onClick={()=>go(key,s)}><Icon/>{label}<ChevronRight/></button>)}</div>}
function matches(s:Service,q:string,asof:string,st:string){
 let t=q.trim().toLowerCase(),full=[s.name,s.category,...s.charges.map(t=>t.description)].join(' ').toLowerCase()
 if(!t||full.includes(t))return true
 let annual=/per year|a year|annually/.test(t),amount=s.monthly*(annual?12:1)
 let re=/(over|above|more than|under|below|less than|at least|at most|[<>])\s*(?:₹|\$|€|£|inr|usd|rs\.?)?\s*([\d,.]+)/,m=t.match(re)
 if(m){let v=+m[2].replaceAll(',','');if(!(/^(over|above|more than|>)$/.test(m[1])?amount>v:/^(under|below|less than|<)$/.test(m[1])?amount<v:m[1]==='at least'?amount>=v:amount<=v))return false;t=t.replace(re,'')}
 let due=t.match(/(?:renewing|due|renewals?) (?:in |within )?(?:the )?(?:next )?(\d+) days?/)
 if(due){if(s.archived||!working(st)||s.nextDate<asof||s.nextDate>addDays(asof,+due[1]))return false;t=t.replace(due[0],'')}
 if(/\b(cancelled|canceled)\b/.test(t)){if(st!=='cancelled')return false;t=t.replace(/\bcancell?ed\b/,'')}
 if(/\bactive\b/.test(t)){if(!working(st)||s.archived)return false;t=t.replace(/\bactive\b/,'')}
 if(/\bstreaming\b/.test(t))t=t.replace('streaming','entertainment')
 t=t.replace(/(?:per |a )?(?:month|year)\b|annually|\b(show|find|my|me|all|subscriptions?|services?|plans?|costing|that|cost|tools?|are|and|with|for)\b/g,' ')
 return t.split(/\s+/).every(w=>!w||full.includes(w)||s.cadence===w)
}
const opt=(d:Data,s:Service):Partial<PlanOptions>=>d.options?.[s.id]||{}
const railOf=(d:Data,s:Service)=>opt(d,s).method|| (s.charges.length?pay(s.charges[s.charges.length-1]):'Unassigned')
function ExtraPage({page,data,update,s,all,subs,asof,report,go,id}:PageProps){
 let p={data,update,s,all,subs,asof,report,go,id}
 switch(page){
 case 'Trials':return <Trials {...p} asof={p.data.sample?p.asof:localDay()}/>
 case 'Trial':return <Trial {...p} asof={p.data.sample?p.asof:localDay()}/>
 case 'Reminders':return <Reminders {...p}/>
 case 'Review':return <ReviewMonth {...p}/>
 case 'Budgets':return <Budgets {...p}/>
 case 'Methods':return <Methods {...p}/>
 case 'Verification':return <Verification {...p}/>
 case 'Timeline':return s?<Timeline {...p} s={s}/>:null
 case 'Plan':return s?<Plan {...p} s={s}/>:null
 }
 return null
}
function PageTitle({kicker,title,tail,children}:{kicker:string;title:string;tail:string;children?:ReactNode}){
 return <div className="newHead"><div><p>{kicker}</p><h1 className="display-hero">{title} <span className="text-mute">{tail}</span></h1></div>{children}</div>
}
function Trial({data,id,update,asof}:Section<'data'|'id'|'update'|'asof'>){
 const items=data.trials||[],old=items.find(t=>t.id===id)
 const [paid,setPaid]=useState(old?.date||addDays(asof,14))
 const [cycle,setCycle]=useState(old?.annual?1:0),[name,N]=useState(old?.name||'')
 return <><PageTitle kicker="Renewals" title={old?'Edit your':'Track a'} tail="free trial."/>
 <div className="split equal newArea"><form className="editor formBlock" onSubmit={e=>{e.preventDefault();let f=Object.fromEntries(new FormData(e.currentTarget)),t={id:old?.id||crypto.randomUUID(),name:name.trim(),date:String(f.date),amount:+f.cost,annual:!!cycle,deadline:String(f.deadline||f.date)};update({...data,trials:[...items.filter(x=>x.id!==id),t]},'Trial saved','back')}}>
 <label>Service<Suggest maxLength={64} pattern=".*[^ ].*" required initial={name} onValue={N}/></label>
 <DateField label="First paid date" name="date" value={paid} onValue={setPaid}/>
 <DateField label="Cancel by (optional)" name="deadline" required={false} max={paid} initial={old?.deadline}/>
 <div className="fields"><label>First charge ({unit})<input className="input" type="number" required min=".01" max="9999999" step=".01" name="cost" defaultValue={old?.amount}/></label><Choose label="Billing" value={cycle} set={setCycle} choices={['Monthly','Yearly']}/></div>
 <button className="btn-primary">Save trial</button>{old&&<button type="button" className="link" onClick={()=>update({...data,trials:items.filter(t=>t.id!==id)},'Trial removed','back')}>Remove trial</button>}
 </form><aside className="panel"><div className="identity"><Brand s={{name:name||'Trial'}}/><h2 className="heading">{name||'Trial details'}</h2></div><p className="fine pad">Use the dates from your confirmation email. A statement can show a first payment, but it cannot tell us when a free trial began.</p><p className="fine pad">A trial stays outside your spending total until you add a plan or import its payments.</p></aside></div></>
}
function Trials({data,asof,go,update}:Section<'data'|'asof'|'go'|'update'>){
 let list=[...data.trials||[]].sort((a,b)=>a.deadline.localeCompare(b.deadline))
 return <><PageTitle kicker={'Renewals · '+long(asof)} title="Free" tail="trials."><button className="btn-primary" onClick={()=>go('Trial')}><Plus/> Add trial</button></PageTitle>
 <p className="lead">Check the cancellation deadline before a free period ends.</p>
 <Links go={go} items={[['Reminders','Calendar reminders',Bell]]}/>
 {list.length===0&&<p className="ruled pad">No trials tracked yet. Add the first paid date and the amount you expect.</p>}
 {list.map(t=><ServiceRow key={t.id} s={t} go={(_,x)=>go('Trial',x)} sub={(t.deadline<asof?'Deadline passed · ':'Cancel by ')+long(t.deadline)+' · First bill '+long(t.date)} end={money(t.amount)+(t.annual?' / yr':' / mo')}><button className="iconBtn" aria-label={'Export '+t.name} onClick={()=>exportICS([{date:t.deadline,s:t,trial:true}],data.lead??3)}><CalendarPlus/></button></ServiceRow>)}</>
}
function Reminders({all,asof,data,update,go}:Section<'all'|'asof'|'data'|'update'|'go'>){
 if(!data.sample&&asof<localDay())asof=localDay()
 const [days,D]=useState(data.lead??3)
 let events=[...renewals(all,asof,asof,next(asof,'yearly')),...(data.trials||[]).filter(t=>t.deadline>=asof).map(s=>({s,date:s.deadline,trial:true}))].sort((a,b)=>a.date.localeCompare(b.date))
 return <><PageTitle kicker="Renewals" title="A little" tail="notice."/>
 <div className="split equal newArea"><section><h2 className="heading ruled">Upcoming alerts</h2>{!events.length&&<p className="fine pad">No upcoming events.</p>}{events.slice(0,12).map(({s,date,trial})=><ServiceRow key={s.id+date} s={s} go={trial?(_,x)=>go('Trial',x):go} sub={(trial?'Cancel by ':'Renews ')+long(date)} end={fmtDate(addDays(date,-days))}/>)}</section>
 <aside className="panel formBlock"><h2 className="heading">Calendar reminders</h2><label>Days before the deadline<input className="input" type="number" min="0" max="30" value={days} onChange={e=>D(Math.min(30,Math.max(0,Math.floor(+e.target.value))))}/></label>
 <button className="btn-primary" disabled={!events.length} onClick={()=>{exportICS(events,days);update({...data,lead:days},'Reminder preference saved')}}>Export {events.length} events</button>
 <p className="fine">Import the .ics file into your calendar to receive alerts. It includes a year of expected renewals and upcoming trial deadlines. Dates are based on {long(asof)}. Calendar files are snapshots and contain service names.</p></aside></div></>
}

function Budgets({data,update,all}:Section<'data'|'update'|'all'>){
 const [limits,L]=useState(data.limits||{}),cats=['All subscriptions',...new Set([...all.map(s=>s.category||'Uncategorised'),...Object.keys(limits).filter(x=>x!=='All subscriptions')])]
 return <><PageTitle kicker="Spending" title="Monthly" tail="budgets."/><p className="lead">Compare active plans with your monthly limits. Annual charges are spread over twelve months.</p>
 <form className="newArea" onSubmit={e=>{e.preventDefault();update({...data,limits:Object.fromEntries(Object.entries(limits).filter(([k,v])=>Number(v)>0))},'Budgets saved')}}>
 {cats.map((c,i)=>{
 let value=sum(i?all.filter(s=>(s.category||'Uncategorised')===c):all,'monthly'),v=Number(limits[c]||0)
 return <div className="budgetLine" key={c}><div><div className="between"><h2>{c}</h2><span>{money(value)}</span></div><div className="track"><i style={{width:(v?Math.min(100,value/v*100):0)+'%',background:value>v&&v?'#ab431b':undefined}}/></div></div>
 <label className="fine">Limit ({unit})<input type="number" min=".01" step=".01" max="999999999" aria-label={c+' monthly limit'} placeholder="No limit" className="input" value={limits[c]||''} onChange={e=>L({...limits,[c]:e.target.value})}/></label>
 <span className="fine">{v?money(Math.abs(v-value))+(value>v?' over':' left'):''}</span></div>})}
 <button className="btn-primary padTop">Save budgets</button></form></>
}
function Methods({data,all,go}:Section<'data'|'all'|'go'>){
 let rails=[...new Set<string>(all.map(s=>railOf(data,s)))]
 return <><PageTitle kicker="Spending" title="Payment" tail="methods."/><p className="lead">Grouped by the latest payment method or your own label. Open a service to edit its payment details.</p>
 <div className="newArea">{rails.map(r=>{let list=all.filter(s=>railOf(data,s)===r)
 return <section className="accountGroup" key={r}><div className="between ruled"><h2 className="heading">{r}</h2><span>{money(sum(list,'monthly'))} / mo</span></div>{list.map(s=><ServiceRow key={s.id} go={go} s={s} end={money(s.monthly)} sub={s.cadence}/>)}</section>})}{!rails.length&&<p>No active plans to group.</p>}</div></>
}
function Plan({s,data,update,asof}:Section<'data'|'update'|'asof'> & {s:Service}){
 const o=opt(data,s),[v,V]=useState({method:o.method||'',annual:o.annual??(s.cadence==='yearly'?s.amount:''),monthly:o.monthly??(s.cadence==='monthly'?s.amount:''),payer:o.payer||'',expected:o.expected||'',received:o.received||'',logo:o.logo||''})
 const field=(k:keyof PlanOptions,label:string,num=true,placeholder='')=><label>{label}<input className="input" aria-describedby={k==='method'?'payment-hint':undefined} type={num?'number':'text'} value={v[k]} maxLength={48} min={0} step=".01" max={k==='expected'?s.amount:99999999} placeholder={placeholder} onChange={e=>V({...v,[k]:e.target.value})}/></label>
 const [logoError,LE]=useState('')
 async function addLogo(e:React.ChangeEvent<HTMLInputElement>){
  let f=e.target.files?.[0];if(!f)return
  try{if(f.size>1000000||f.type!=='image/png')throw Error()
  let img=await createImageBitmap(f);if(!img.width||!img.height||img.width*img.height>4000000)throw Error()
  const c=document.createElement('canvas'),ratio=Math.min(1,192/Math.max(img.width,img.height))
  c.width=Math.max(1,Math.round(img.width*ratio));c.height=Math.max(1,Math.round(img.height*ratio));c.getContext('2d')!.drawImage(img,0,0,c.width,c.height);img.close()
  V(old=>({...old,logo:c.toDataURL()}));LE('')
  }catch{LE('Choose a valid PNG smaller than 1 MB and 4 megapixels.')}
 }
 const diff=12*Number(v.monthly)-Number(v.annual)
 return <><PageTitle kicker={s.name} title="Plan" tail="details."/>
 <div className="split equal newArea"><form className="editor formBlock" onSubmit={e=>{e.preventDefault();update({...data,recentLogos:brands[v.logo]?[v.logo,...(data.recentLogos||[]).filter(k=>k!==v.logo)].slice(0,5):data.recentLogos,options:{...data.options,[s.id]:v},meta:{...data.meta,[s.id]:{...data.meta?.[s.id],logo:v.logo}}},'Plan details saved','back')}}>
 {field('method','Payment label',false,s.charges.length?pay(s.charges[s.charges.length-1]):'e.g. Personal card')}<p id="payment-hint" className="fine fieldHint">Use a nickname. Leave out account and card numbers.</p>
 <LogoPicker name={s.name} value={v.logo} recent={data.recentLogos} set={logo=>V({...v,logo})}/>
 <label className="link pngLink">Use a logo from this device<input className="sr-only" type="file" accept="image/png" onChange={addLogo}/></label>{logoError&&<p role="alert">{logoError}</p>}<h2 className="heading">Compare prices</h2><div className="fields">{field('monthly','Monthly price')}{field('annual','Annual price')}</div>
 <h2 className="heading">Shared subscription</h2>{field('payer','Shared with',false,'Name or group')}<div className="fields">{field('expected','Their share per bill')}{field('received','Received this bill')}</div>
 <button className="btn-primary">Save details</button></form>
 <aside className="panel formBlock planSummary"><div className="identity"><Brand s={{...s,logo:v.logo}}/><h2 className="heading">{s.name}</h2></div><p className="fine">Your contribution per {per[s.cadence]}</p><Total n={Math.max(0,s.amount-Number(v.received))} compact/>
 <p>{money(Math.max(0,+v.expected-Number(v.received)))} outstanding</p><p className="fine">These amounts apply to the current bill. Your bank total still reflects the full charge.</p>
 <h2 className="heading">Plan comparison</h2>{v.monthly&&v.annual?<><p>{money(Number(v.monthly)*12)} billed monthly over a year</p><p>{money(+v.annual)} paid annually</p><p>{diff===0?'Both plans cost the same.':(diff>0?'Annual':'Monthly')+' billing saves '+money(Math.abs(diff))+' a year.'}</p></>:<p className="fine">Enter both prices in {unit} to compare a full year.</p>}</aside></div></>
}
function Timeline({s,data,report}:Section<'data'|'report'> & {s:Service}){
 let events=s.charges.map(t=>({date:t.date,title:'Payment',sub:pay(t)+' · '+(t.ref||t.description),amount:money(t.amount)}))
 for(let x of s.steps?.slice(1)||[])events.push({date:x.date,title:'Price changed',sub:'First payment at the new rate',amount:x.row.fx?x.row.fx+' '+x.v:money(x.v)})
 for(let f of report.refunds)if(s.charges.includes(f.rows[0]))for(let t of f.rows.slice(1))events.push({date:t.date,title:'Refund',sub:t.description,amount:'+'+money(-t.amount)})
 for(let e of data.actions?.[s.id]||[])events.push({date:e.date,title:stateLabel(e.st),sub:'Your decision',amount:''})
 if(data.cancelledAt?.[s.id]&&!data.actions?.[s.id]?.length)events.push({date:data.cancelledAt[s.id],title:'Marked cancelled',sub:'Your decision',amount:''})
 return <><PageTitle kicker="Subscription timeline" title={s.name} tail="history."/><p className="lead">{s.charges.length} recorded payments · {money(sum(s.charges,'amount'))} charged</p>
 <div className="newArea">{events.sort((a,b)=>b.date.localeCompare(a.date)).map((x,i)=><div className="historyLine" key={i}><time>{long(x.date)}</time><div>{x.title}<p className="fine">{x.sub}</p></div><span>{x.amount}</span></div>)}{!events.length&&<p>Import matching payments to start this history.</p>}</div></>
}
function ReviewMonth({data,subs,asof,go,report}:AnalysisProps & Section<'asof'|'subs'>){
 let months=[...new Set<string>(data.txns.map(t=>monthStart(t.date)))].sort().reverse(),[date,D]=useState(months[0]||monthStart(asof)),before=next(date,'monthly',-1)
 let complete=months.includes(before)
 const spend=(s:Service,m:string)=>sum(s.charges.filter(t=>monthStart(t.date)===m),'amount')
 let rows=subs.filter(s=>data.status[s.id]!=='excluded').map(s=>({...s,now:spend(s,date),then:spend(s,before)})).filter(s=>s.now||s.then).sort((a,b)=>Math.abs(b.now-b.then)-Math.abs(a.now-a.then))
 let delta=sum(rows,'now')-sum(rows,'then')
 return <><PageTitle kicker="Discover" title="Monthly" tail="review."><MonthPicker available={months} value={date} set={D}/></PageTitle>
 <div className="split equal newArea"><section><p>Subscription charges in {month(date)}</p><Total n={sum(rows,'now')}/><p>{complete?Math.abs(delta)<.005?'Same as last month':money(Math.abs(delta))+(delta>0?' more':' less')+' than '+month(before):'No statement for the preceding month.'}</p><p className="fine pad">Posted debits before refunds. Partial months can affect this comparison.</p></section>
 <section><h2 className="heading ruled">What changed</h2>{rows.filter(s=>!complete||s.now!==s.then).map(s=><ServiceRow s={s} key={s.id} go={go} sub={!complete?'Recorded charge':!s.now?'No payment this month':!s.then?'No payment last month':'Previously '+money(s.then)} end={money(s.now)}/>)}{!rows.some(s=>s.now!==s.then)&&<p className="fine pad">No changes to show.</p>}</section></div>
 <h2 className="heading ruled pad">Findings from this month</h2><p className="fine noFindings">No open findings for this month.</p>{report.findings.filter(f=>(f.type==='Price history'?f.s.steps.slice(1).some(t=>monthStart(t.date)===date):f.rows.some(t=>monthStart(t.date)===date))&&!f.decision&&f.type!=='Usage').map(f=><FindingRow key={f.key} f={f} go={go}/>)}</>
}

function verification(s:Service,d:Data){
 const start=d.cancelledAt?.[s.id],base=s.base||s.charges
 let rec={...s,amountSaved:0,detail:'Waiting for statement coverage',state:'Awaiting verification'}
 if(!start||!base.length)return rec
 const last=base.filter(t=>t.date<=start).at(-1)
 if(!last)return rec
 const posted=s.charges.filter(t=>t.date>start)
 if(posted.length)return {...rec,state:'Charged again',detail:posted.length+(posted.length===1?' later payment · ':' later payments · ')+money(sum(posted,'amount'))}
 const tx=d.txns.filter(t=>t.source===last.source),end=tx.at(-1)?.date
 if(!end)return rec
 let missed=0,due=next(last.date,s.cadence)
 for(let k=1;k<1000;k++){
 due=next(last.date,s.cadence,k)
 if(due<=start)continue
 if(addDays(due,5)>end)break
 const window=tx.filter(t=>t.date>=addDays(due,-5)&&t.date<=addDays(due,5))
 if(!window.some(t=>t.date<=due)||!window.some(t=>t.date>=due)||window.some(t=>Math.abs(t.amount-last.amount)<.005))break
 missed++
 }
 return missed?{...rec,state:'Verified',detail:missed+' expected '+(missed===1?'payment':'payments')+' absent · '+pay(last),amountSaved:missed*last.amount}:{...rec,detail:'Check the period around '+long(due)}
}
function Verification({data,subs,go,asof}:Section<'data'|'subs'|'go'|'asof'>){
 let list=subs.filter(s=>data.status[s.id]==='cancelled').map(s=>verification(s,data))
 let waiting=subs.filter(s=>data.status[s.id]==='pending').map(s=>({...s,amountSaved:0,detail:'Pending cancellation',state:'Planned'}))
 return <><PageTitle kicker="Savings" title="After" tail="cancellation."/>
 <div className="split equal newArea"><div><p>Estimated avoided charges through {long(asof)}</p><Total n={sum(list,'amountSaved')}/><p className="fine">Uses the last billed rate. We check for account activity on both sides of a due date within five days. A matching amount or missing coverage keeps it unverified. This cannot confirm your provider closed the account.</p></div>
 <section><h2 className="heading ruled">Cancellation checks</h2>{[...list,...waiting].map(s=><ServiceRow key={s.id} s={s} go={go} sub={s.amountSaved?'Verified · '+s.detail:s.detail||'Pending cancellation'} end={s.amountSaved?money(s.amountSaved):s.state||'Planned'}/>)}
 {!list.length&&!waiting.length&&<p className="fine pad">Mark a subscription pending or cancelled to track it here. Import the next statement to check for new payments.</p>}
 <button className="link padTop" onClick={()=>go('Import')}>Import next statement <ArrowRight/></button></section></div></>
}
function ScanReview({scan,onData,close}:{scan:ScanDraft;onData:ReadStatement;close:()=>void}){
 const [focus,Focus]=useState(-1),[csv,C]=useState(scan.csv),[err,E]=useState(''),[companion,Companion]=useState<{n:number;issues:{i:number;x:import('./lib/detect').Txn;y?:import('./lib/detect').Txn}[];body:string;total:number;name:string}|null>(null)
 const firstPage=scan.scans.find(page=>page.pg===1&&page.rows.length>0)
 const [opening,setOpening]=useState(firstPage?.opening?.toFixed(2))
 const parseRows=(text:string)=>{const f=read(text);return convert(f.rows,f.map,f.dayFirst,f.positive,f.h)}
 async function compareFile(e:React.ChangeEvent<HTMLInputElement>){
 let f=e.target.files?.[0];e.target.value='';if(!f)return
 try{
 if(f.size>16000000)throw Error('Choose a file under 16 MB.')
 const body=await f.text(),a=parseRows(csv),b=parseRows(body)
 if(!b.length||b.length!==read(body).rows.length)throw Error('Check the column headings in your CSV.')
 const same=(x:Posting,y?:Posting)=>y&&x.date===y.date&&x.amount===y.amount&&(x.balance==null||y.balance==null||x.balance===y.balance)
 let n=a.filter((x,i)=>same(x,b[i])).length
 if(n<Math.max(a.length,b.length)*.7)throw Error('These files do not appear to cover the same rows in the same order. Please check the CSV.')
 const issues=a.flatMap((x,i)=>same(x,b[i])?[]:[{i,x,y:b[i]}])
 Companion({n,issues,body,total:b.length,name:f.name});E('')
 }catch(e){E(e instanceof Error?e.message:String(e));Companion(null)}
 }
 return <div className="formBlock scanPage"><h1 className="display-lg">Review scanned pages</h1><p>{countTitle(scan.scans.length,'page')} needed text recognition. The draft may omit rows, misread numbers or lose credit signs. Compare every page with the original before importing.</p>
 {scan.scans.some(x=>!x.rows.length)&&<p role="alert">No rows recognised on {scan.scans.filter(x=>!x.rows.length).map(x=>'page '+x.pg).join(', ')}. Compare these pages with the original before continuing.</p>}
 {scan.scans.some(x=>x.review>0)&&<p className="fine">Check dates, amounts and balances in the draft. Correct blank or conflicting amounts before continuing.</p>}
 <p className="fine">{countTitle(scan.csv.split('\n').length-1,'draft row')}. Amounts are reconstructed from running balances where possible. Dates, merchant names and references may contain recognition errors.</p>
 <section className="panel formBlock"><h2 className="heading">Check against a CSV</h2><p className="fine">If you have the same statement as a CSV, compare dates, signed amounts and available balances in posting order.</p>
 <FileButton label="Matching CSV" accept=".csv" onChange={compareFile}/>
 {companion&&<><p>{companion.n} of {companion.total} rows match on date, amount and available balance.</p>{companion.issues.slice(0,5).map(({i,x,y})=><button className="link mismatch" key={i} onClick={()=>{Focus(i+1);document.getElementById('draft')?.scrollIntoView({block:'start'})}}>Check row {i+1} · PDF {x.date} / {-x.amount} · CSV {y?y.date+' / '+(-y.amount):'missing'} <ArrowRight/></button>)}<button className="btn-secondary" onClick={()=>onData(companion.body,companion.name)}>Use the CSV instead</button></>}
 </section>
 <details><summary>View recognised text</summary>{scan.scans.map(x=><details key={x.pg}><summary>Page {x.pg} · {countTitle(x.rows.length,'draft row')}</summary><pre className="ocrText">{x.raw}</pre></details>)}</details>
 <ScanTable csv={csv} set={v=>{C(v);Companion(null);E('')}} focus={focus} setFocus={Focus}/><details><summary>Advanced CSV editor</summary><label>Editable CSV draft, including text pages<textarea className="input" rows={10} style={{height:260,whiteSpace:'pre',overflow:'auto',fontSize:13}} value={csv} onChange={e=>{C(e.target.value);Companion(null);E('')}}/></label></details>
 <form className="formBlock" onSubmit={e=>{e.preventDefault();try{let x=read(csv),rows=convert(x.rows,x.map,x.dayFirst,x.positive,x.h)
 if(!rows.length||rows.length!==x.rows.length)throw Error('Fill in each date, description and signed amount. Debits must be negative.')
 const mismatch=findBalanceMismatch(rows,opening===undefined?undefined:Number(opening))
 if(mismatch)throw Error('Check the balance and amount near '+mismatch.date+' · '+mismatch.description)
 onData(csv,scan.name)}catch(e){E(e instanceof Error?e.message:String(e))}}}>
 {opening!==undefined&&<label>Opening balance on page 1<input className="input" type="number" step="0.01" required value={opening} onChange={e=>{setOpening(e.target.value);E('')}}/></label>}
 <label><input type="checkbox" required/> I compared the rows and amounts with the original statement.</label>
 {err&&<p role="alert">{err}</p>}<div className="extra"><button className="btn-primary">Review mapping</button><button type="button" className="link" onClick={close}>Choose another file</button></div></form></div>
}

function ScanTable({csv,set,focus,setFocus}:{csv:string;set:(s:string)=>void;focus:number;setFocus:(n:number)=>void}){
 const lines=useMemo(()=>csv.split('\n'),[csv]),n=lines.length-1
 let page=Math.max(0,Math.min(Math.floor((Math.abs(focus)-1)/10),Math.ceil(n/10)-1)),first=page*10+1
 let fields=['Date','Merchant','Signed amount','Balance','Reference','Currency','Payment method','Original amount','Original currency','FX rate']
 function rowChange(i:number,k:number,v:string){let r=splitRow(lines[i]),a=lines.slice();r[k]=v.replace(/[\r\n]/g,' ');a[i]=r.map(x=>'"'+x.replaceAll('"','""')+'"').join(',');set(a.join('\n'))}
 function jump(i:number){setFocus(Math.max(1,Math.min(i,n)))}
 return <section id="draft" className="draft">
 <div className="between wrap"><h2 className="heading">Statement draft</h2>
 <div className="rowActions"><button className="iconBtn" aria-label="Previous rows" disabled={first===1} onClick={()=>jump(first-10)}><ChevronLeft/></button><span>{first} to {Math.min(first+9,n)} of {n}</span><button className="iconBtn" aria-label="Next rows" disabled={first+10>n} onClick={()=>jump(first+10)}><ChevronRight/></button></div></div>
 <p className="fine">Open a row to edit it. Use negative amounts for debits and positive amounts for credits.</p>
 {lines.slice(first,first+10).map((l,j)=>{let i=first+j,r=splitRow(l)
 return <div className="draftRow" key={i}><button aria-expanded={focus===i} className="draftSummary" onClick={()=>setFocus(focus===i?-i:i)}>
 <small>{i}</small><time>{r[0]}</time><span>{r[1]||'Missing description'}</span><strong>{r[2]||'Check amount'}</strong><ChevronDown/></button>
 {focus===i&&<div className="draftFields">{fields.map((f,k)=><label key={k}>{f}<input className="input" value={r[k]||''} onChange={e=>rowChange(i,k,e.target.value)}/></label>)}</div>}</div>})}
 </section>
}
