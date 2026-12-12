import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Session, hasVault, wipeVault } from './lib/vault';
import { detect, parseCSV, type Sub, type Txn } from './lib/detect';
import { SAMPLE_CSV } from './lib/sample';
import { NOTE, interviews, journey } from './lib/research';

import {working,factor,cycles,currencies,iso,next,items,read,convert,merge} from './lib/flow'
import brands from './brands.json'
type Data=any
type Status=string
type View='home'|'research'
const EMPTY={txns:[],status:{}}
const orders=['monthly cost','renewal date','name']
let unit='USD'
const money=(n:number)=>n.toLocaleString(unit==='INR'?'en-IN':'en-US',{style:'currency',currency:unit})
const fmtDate=(s:string)=>new Date(s+'T00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'})
const per={weekly:'wk',monthly:'mo',quarterly:'qtr',yearly:'yr'}
const stagger=(i:number)=>({'--i':i}) as CSSProperties
const ask=(m:string)=>window.confirm(m)
const sum=(arr:any[],key='monthly')=>arr.reduce((n,x)=>n+x[key],0)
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
function Brand({s}:any){
 const key=({'ADOBE':'adobe','NETFLIX':'netflix','PELOTON MEMBERSHIP':'peloton','SPOTIFY USA':'spotify','HEADSPACE':'headspace','AMAZON PRIME':'amazon-prime','ICLOUD STORAGE':'icloud'} as any)[s.id]||brandKey(s.name)
 return Object.hasOwn(brands,key)?<img className="merchant" alt="" src={brands[key]}/>:<Mono name={s.name} i={0}/>
}
function sampleData(){return {...merge(EMPTY,parseCSV(SAMPLE_CSV),'USD'),sample:true}}
function Choose({label,choices,value,set}:any){return <label>{label}<select className="input" name={label} value={value} onChange={e=>set(+e.target.value)}>{choices.map((x,i)=><option value={i} key={i}>{x}</option>)}</select></label>}
function Mapping({file,base,apply}:any){
 const [map,M]=useState(file.map),[day,D]=useState(+file.dayFirst),[pos,P]=useState(+file.positive),[cur,C]=useState(base.currency?currencies.indexOf(base.currency):file.inr?1:0)
 const rows=useMemo(()=>convert(file.rows,map,!!day,!!pos),[map,day,pos])
 const result=useMemo(()=>{try{return merge(base,rows,currencies[cur])}catch(e){return String(e.message)}},[base,rows,cur])
 const pairs=useMemo(()=>typeof result==='string'?[]:(result.manual||[]).flatMap(m=>{const hits=detect(result.txns).filter(s=>s.name.toLowerCase().split(' ')[0]===m.name.toLowerCase().split(' ')[0]&&Math.abs(s.amount-m.amount)<0.01&&s.cadence===m.cadence);return hits.length===1?[{m,s:hits[0]}]:[]}),[result])
 const [links,L]=useState<string[]>([])
 function submit(){let d={...result,manual:[...result.manual||[]],meta:{...result.meta},status:{...result.status}}
 for(const {m,s} of pairs)if(links.includes(m.id)){d.manual=d.manual.filter(x=>x.id!==m.id);d.meta[s.id]={name:m.name,category:m.category,notes:m.notes};if(!d.status[s.id]&&d.status[m.id])d.status[s.id]=d.status[m.id]}
 apply(d)}
 return <div className="split equal"><div className="formBlock"><h2 className="heading">Match your columns</h2><div className="fields">{['Date','Merchant','Amount or debit','Credit'].map((x,i)=><Choose key={x} label={x} choices={i===3?[...file.h,'None']:file.h} value={map[i]} set={n=>M(map.map((v,j)=>i===j?n:v))}/>)}
 <Choose label="Date order" choices={['Month first','Day first']} value={day} set={D}/><Choose label="Currency" choices={currencies} value={cur} set={C}/></div>
 <Choose label="Expenses" choices={['Negative amounts','Positive amounts']} value={pos} set={P}/>
 </div><div className="formBlock"><h2 className="heading">Statement preview</h2><p className="fine">{rows.length} expenses · {file.rows.length-rows.length} credits or invalid rows skipped. ISO dates are automatic.</p>
 {rows.slice(0,5).map((r,i)=><div className="entry" key={i}><span>{r.description}<small>{r.date}</small></span>{r.amount.toFixed(2)}</div>)}
 {typeof result==='string'?<p role="alert">{result}</p>:<><p>{result.txns.length-base.txns.length} new expenses · {rows.length-result.txns.length+base.txns.length} already imported</p>
 {result.changes.map((s,i)=><small key={i}>{s}</small>)}{pairs.map(({m,s})=><button key={m.id} className="entry" aria-pressed={links.includes(m.id)} onClick={()=>L(links.includes(m.id)?links.filter(x=>x!==m.id):[...links,m.id])}><i>{links.includes(m.id)?'✓':''}</i><span>Link {m.name} to {s.name}<small>Combine the manual entry and matching charge so it counts once.</small></span></button>)}<button className="btn-primary" onClick={submit}>Review statement</button></>}</div>
 </div>
}
function Editor({s,save,asof,onDraft}:any){
 const [cycle,c]=useState(s?cycles.indexOf(s.cadence):0)
 return <form className="editor" onInput={e=>onDraft(Object.fromEntries(new FormData(e.currentTarget)))} onSubmit={e=>{e.preventDefault();let f=Object.fromEntries(new FormData(e.currentTarget)),name=String(f.name).trim()
 if(!name)return
 const cadence=cycles[cycle],amount=+f.cost
 save({name,category:f.category||'Uncategorised',notes:f.notes,...(!s||s.manual?{amount,cadence,nextDate:f.date,monthly:amount*factor(cadence)}:{})})}}>
 <label>Service<input required className="input" name="name" list="services" autoComplete="off" maxLength={64} pattern=".*[^ ].*" defaultValue={s?.name}/></label>
 {(!s||s.manual)&&<><div className="fields"><label>Cost ({unit})<input type="number" name="cost" required min=".01" max="99999999" step=".01" defaultValue={s?.amount} className="input"/></label><Choose label="Frequency" choices={cycles} value={cycle} set={i=>{c(i);onDraft({cycle:i})}}/></div><label>Next payment<input name="date" type="date" min={asof} required defaultValue={s?.nextDate} className="input"/></label></>}
 <label>Category<input name="category" className="input" maxLength={32} defaultValue={s?.category}/></label><label>Notes<input name="notes" className="input" maxLength={240} defaultValue={s?.notes}/></label><button className="btn-primary">Save subscription</button></form>
}
function Backup({session,data,restore}:any){
 const [error,E]=useState(''),[file,F]=useState<File>(),[pass,P]=useState('')
 return <><p>Statements stay in this browser. There is no passphrase recovery. Keep your encrypted backup and passphrase separately.</p>
 {session&&<button className="btn-secondary" onClick={async()=>{try{const r=await session.pack(data);download(JSON.stringify({version:1,salt:[...r.salt],iv:[...r.iv],data:[...new Uint8Array(r.data)]}),'Found-it-backup.json')}catch{E('Unable to create backup.')}}}>Download encrypted backup</button>}
 <label>Restore an encrypted backup<input type="file" accept=".json" className="input" onChange={e=>F(e.target.files?.[0])}/></label>
 {file&&<><label>Backup passphrase<input className="input" type="password" value={pass} onChange={e=>P(e.target.value)}/></label><button className="btn-primary" onClick={async()=>{try{
 if(file.size>40000000)throw Error()
 let v=JSON.parse(await file.text());if(v.version!==1||!Array.isArray(v.data))throw Error()
 let r=await Session.decode<Data>(pass,{salt:Uint8Array.from(v.salt),iv:Uint8Array.from(v.iv),data:Uint8Array.from(v.data).buffer})
 if(!Array.isArray(r.data.txns)||!r.data.status||r.data.currency&&!currencies.includes(r.data.currency))throw Error()
 items(r.data)
 if(ask('Replace this session with the backup? '+(session?'Your vault will be updated.':'This copy stays in memory.')))restore(r.data)
 }catch{E('Check your backup and passphrase. Nothing was replaced.')}}}>Restore backup</button></>}
 {error&&<p role="alert">{error}</p>}</>
}
/* Signature gradient mesh: a skewed band of blurred blobs behind the hero, fading into white canvas. */
function Mesh() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-40 h-[560px] origin-top-left -skew-y-6 overflow-hidden sm:h-[640px]">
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
  const nav = (v: View) => { go(v); setOpen(false); };
  const link = (v: View, label: string) => (
    <button onClick={() => nav(v)} className={`btn-ghost w-full justify-start md:w-auto ${view === v ? '!text-ink font-normal' : ''}`}>{label}</button>
  );
  return (
    <header className={`sticky top-0 z-20 transition-[background-color,box-shadow,backdrop-filter] duration-300 ${scrolled || open ? 'bg-white/85 shadow-1 backdrop-blur-md' : ''}`}>
      <div className="mx-auto flex max-w-[1080px] items-center justify-between px-4 py-3 sm:px-6 md:py-4">
        <button onClick={() => nav('home')} className="flex items-center gap-2 text-[20px] font-normal tracking-[-0.4px] text-ink">
          <span className="relative size-5 rounded-full bg-primary"><span className="absolute inset-[5px] rounded-full bg-white" /></span>Found it
        </button>
        <nav className="hidden items-center gap-1 md:flex">
          {link('home', 'Subscriptions')}{link('research', 'Research')}
          {onLock && <button className="btn-secondary ml-2" onClick={onLock}>Lock vault</button>}
        </nav>
        <button className="btn-ghost -mr-2 md:hidden" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span className="relative block h-3 w-5">
            <span className={`absolute left-0 top-0 h-px w-5 bg-ink transition-transform duration-300 ${open ? 'translate-y-1.5 rotate-45' : ''}`} />
            <span className={`absolute bottom-0 left-0 h-px w-5 bg-ink transition-transform duration-300 ${open ? '-translate-y-1.5 -rotate-45' : ''}`} />
          </span>
        </button>
      </div>
      <div className={`grid overflow-hidden transition-[grid-template-rows] duration-300 ease-out md:hidden ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
        <div className="min-h-0">
          <div className="flex flex-col gap-1 border-t border-hairline px-4 py-3">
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

function Unlock({ exists, onOpen, onReset }: { exists: boolean; onOpen: (s: Session, d: Data) => void; onReset: () => void }) {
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
        <h1 className="display-hero animate-rise">Every recurring charge, found.{' '}
          <span className="text-mute">Without your data leaving this browser.</span></h1>
        <p className="mt-6 max-w-md animate-rise text-[17px] leading-relaxed text-ink-2" style={stagger(1)}>
          Import a bank statement and see every subscription, every quiet price increase, and the ones you forgot about. All on one screen.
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
        {exists && <button type="button" className="mt-4 w-full text-[13px] text-primary hover:text-primary-deep" onClick={() => ask('Erase all local data?') && onReset()}>Forgot it? Erase and start over</button>}
      </form>
    </section>
  );
}

function Import({ onData, sample, temporary, comparing }: any) {
  const [err, setErr] = useState(''); const [drag, setDrag] = useState(false); const [busy, setBusy] = useState(false);
  const load = (text: string) => {
    setBusy(true);
    // Brief pause lets the "scanning" state register; parsing itself is instant.
    setTimeout(() => {
      try { onData(text); setBusy(false); }
      catch (e) { setErr((e as Error).message); setBusy(false); }
    }, 600);
  };
  const file = (f?: File) => { if (!f) return; setErr(''); if(f.size>5000000||!f.name.toLowerCase().endsWith('.csv'))return setErr('Choose a CSV under 5 MB.'); f.text().then(load).catch(()=>setErr('Unable to read that file.')) };
  return (
    <section className="mx-auto max-w-3xl pt-12 md:pt-24">
      <h1 className="display-hero animate-rise">Bring in a statement. <span className="text-mute">We’ll find the rest.</span></h1>
      <p className="mt-4 animate-rise text-[16px] text-ink-2" style={stagger(2)}>Export a CSV from your bank. Three months or more gives the best results.</p>
      <label onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); file(e.dataTransfer.files[0]); }}
        style={stagger(3)}
        className={`mt-8 flex animate-rise cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed bg-canvas px-6 py-14 text-center shadow-1 transition-all duration-300 focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2 sm:py-20 ${drag ? 'scale-[1.01] border-primary bg-subdued/20 shadow-2' : 'border-hairline-input hover:border-primary hover:shadow-2'}`}>
        <input type="file" accept=".csv,text/csv" className="sr-only" aria-label="Choose a CSV statement" aria-describedby="csv-requirements" onChange={(e) => {file(e.target.files?.[0]); e.target.value=""}} />
        <span className={`grid size-12 place-items-center rounded-full bg-subdued/50 text-primary transition-transform duration-300 ${drag ? '-translate-y-1 scale-110' : ''}`}>
          {busy ? <span className="size-5 animate-spin rounded-full border-2 border-primary/30 border-t-primary" /> :
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M10 13V3m0 0L6 7m4-4l4 4M3 13v3a1 1 0 001 1h12a1 1 0 001-1v-3" /></svg>}
        </span>
        <span className="heading mt-4">{busy ? 'Scanning for patterns…' : drag ? 'Drop to import' : 'Drop a CSV, or click to choose'}</span>
        <span id="csv-requirements" className="mt-2 text-[13px] text-mute">Needs Date, Description and Amount (or Debit/Credit) columns.</span>
      </label>
      {err && <p key={err} className="mt-4 animate-rise text-[13px] text-ruby">{err}</p>}
      <div className="mt-6 flex animate-rise flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-4" style={stagger(4)}>
        <button className="btn-primary w-full sm:w-auto" disabled={busy} onClick={sample}>{comparing?'Compare two sample months':'Try a sample statement'}</button>
        <span className="text-[13px] text-mute">{comparing?'Review August and September before merging.':temporary?'Temporary session. Nothing saved.':'Parsed in your browser. Stored encrypted.'}</span>
      </div>
    </section>
  );
}

const TINTS = ['bg-subdued/60 text-primary-deep', 'bg-cream text-lemon', 'bg-ruby/10 text-ruby', 'bg-soft text-ink-2 ring-1 ring-hairline', 'bg-magenta/15 text-[#a3289b]'];
const Mono = ({ name, i }: { name: string; i: number }) => (
  <span className={`grid size-9 shrink-0 place-items-center rounded-full text-[14px] font-normal ${TINTS[i % TINTS.length]}`}>{name[0]}</span>
);

function Dashboard({ subs, status, onStatus, onCancel, onReimport, open, flags, annual, onAnnual, order, tools, shownRows, reviewAll, showAll }: any) {
  const active = subs.filter((s) => working(status[s.id]));
  const total = active.reduce((a, s) => a + s.monthly, 0);
  const saved = subs.filter((s) => status[s.id] === 'cancelled').reduce((a, s) => a + s.monthly, 0);
  const attention = active.filter((s) => (status[s.id]??'active')==='active' && (s.priceIncrease || s.likelyUnused || flags[s.id]));
  const shown = useCountUp(total*(annual?12:1));
  const [whole, cents] = money(shown).split('.');

  if (!subs.length) return (
    <section className="pt-24"><h1 className="display-hero animate-rise">No recurring charges found. <span className="text-mute">Try three months or more.</span></h1>
      <button className="btn-primary mt-8" onClick={onReimport}>Import another file</button>{tools}</section>
  );
  return (
    <section className="pt-12 md:pt-24">
      {/* Focal point: the one number that matters */}
      <div className="grid gap-10 lg:grid-cols-[1fr_auto] lg:items-end">
        <div className="animate-rise">
          <p className="text-[15px] text-ink-2">You spend on subscriptions</p>
          <p className="figure-xl mt-3 text-ink amount">{whole}<span className="text-mute">.{cents}</span><button onClick={onAnnual} aria-label="Switch monthly and annual totals" title="Switch monthly and annual totals" className="ml-2 align-baseline text-[20px] tracking-[-0.3px] text-mute md:text-[24px]">/ {annual?"year":"month"}</button></p>
          <p className="mt-5 text-[15px] text-ink-2">
            <span className="num text-ink">{money(total * (annual?1:12))}</span> a {annual?"month":"year"} across {active.length} services
            {saved > 0 && <span key={saved} className="ml-3 inline-flex animate-rise items-center gap-1.5 text-primary"><span className="size-1.5 rounded-full bg-primary" />estimated savings <span className="num">{money(saved * 12)}</span>/yr</span>}
          </p>
        </div>
        <button className="btn-ghost animate-rise self-start text-[14px] text-mute lg:self-end" style={stagger(1)} onClick={onReimport}>Import new statement</button>
      </div>

      {/* Secondary: things that need a decision */}
      {attention.length > 0 && (
        <div className="mt-16 animate-rise md:mt-20" style={stagger(2)}>
          <div className="between"><h2 className="heading">Worth a look <span className="num ml-1 text-mute">{attention.length}</span></h2>{attention.length>3&&<button className="link" onClick={showAll}>{reviewAll?"Show fewer":"Review all"}</button>}</div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(reviewAll?attention:attention.slice(0,3)).map((s, i) => (
              <div key={s.id} style={stagger(i + 3)} className="group flex animate-rise flex-col rounded-xl bg-canvas p-5 shadow-1 ring-1 ring-hairline transition-[box-shadow,transform] duration-300 hover:-translate-y-0.5 hover:shadow-2">
                <button className="flex items-center gap-3 clickname" onClick={()=>open("Details",s)}>
                  <Brand s={s}/>
                  <div className="min-w-0 flex-1"><p className="truncate font-normal">{titleFor(s)}</p>
                    <p className="num text-[13px] text-mute">{money(s.amount)} / {per[s.cadence]}</p></div>
                </button>
                <p className="mt-4 flex-1 text-[14px] leading-relaxed text-ink-2">
                  {flags[s.id] || (s.priceIncrease
                    ? <>Went up from <span className="num">{money(s.previousAmount!)}</span> to <span className="num text-ink">{money(s.amount)}</span>. That’s <span className="num text-ink">{money((s.amount - s.previousAmount!) * 12 * factor(s.cadence))}</span> more a year.</>
                    : <>{s.charges.length} identical charges and no other activity at this merchant. It might be forgotten.</>)}
                </p>
                <div className="mt-5 flex gap-2">
                  <button className="btn-primary !min-h-9 text-[14px]" onClick={() => onCancel(s.id)}>Review cancel</button>
                  <button className="btn-ghost !min-h-9 text-[14px]" onClick={() => onStatus(s.id, 'keep')}>Keep it</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tertiary: the complete ledger */}
      <div className="mt-16 animate-rise md:mt-20" style={stagger(4)}>
        {tools}<ul>{shownRows.map((s, i) => { const st = status[s.id] ?? 'active'; const off = !working(st); return (
            <li key={s.id} style={stagger(Math.min(i,8) + 5)}
              className="service grid animate-rise grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-3 border-b border-hairline py-4 transition-colors duration-200 sm:-mx-3 sm:grid-cols-[auto_1fr_auto_auto] sm:gap-x-4 sm:rounded-lg sm:border-transparent sm:px-3 sm:hover:bg-soft">
              <button aria-label={"Details for "+s.name} onClick={()=>open("Details",s)} className={`transition-[opacity,filter] duration-300 ${off ? 'opacity-40 grayscale' : ''}`}><Brand s={s}/></button>
              <div className={`min-w-0 transition-opacity duration-300 ${off ? 'opacity-50' : ''}`}>
                <button onClick={()=>open("Details",s)} className="truncate font-normal clickname">{titleFor(s)}</button>
                <p className="truncate text-[13px] text-mute">
                  {off ? (st==='excluded'?'Excluded':'Cancelled') : st==='later'?'Review later':st==='pending'?'Cancellation pending':st === 'keep' ? <>Keeping · next <span className="num">{fmtDate(s.nextDate)}</span></> : <><span className="capitalize">{s.cadence}</span> · next <span className="num">{fmtDate(s.nextDate)}</span></>}
                  {s.priceIncrease && !off && <span className="text-ruby"> · price up</span>}
                </p>
              </div>
              <p className={`num text-right text-[15px] transition-colors duration-300 sm:order-last sm:w-28 ${off ? 'text-mute line-through' : 'text-ink'}`}>{money(s.amount)}<span className="text-[12px] text-mute"> /{per[s.cadence]}</span></p>
              <div className="col-span-3 flex gap-2 pl-12 sm:col-span-1 sm:pl-0">
                {off ? <button className="btn-outline flex-1 sm:flex-none" onClick={() => onStatus(s.id, 'active')}>Undo</button> : <>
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

function CancelFlow({sub,onClose,onDone,onPending}:any) {
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [leaving, setLeaving] = useState(false);
  const close = (after = onClose) => { if (leaving) return; setLeaving(true); setTimeout(after, 200); };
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
    { t: 'Check what you’ll lose', b: <>You’ve paid <span className="num font-normal">{money(sub.charges.reduce((a, c) => a + c.amount, 0))}</span> to {sub.name} over {sub.charges.length} charges. Cancelling saves <span className="num font-normal">{money(sub.monthly * 12)}</span> a year. Download anything you want to keep first.</> },
    { t: 'Cancel with the provider', b: <>Sign in to {sub.name}, open Account or Billing, and choose cancel. Decline retention offers unless you want them. Use the app or website shown on your receipt. If billed through an app store, cancel in its subscription settings.</> },
    { t: 'Confirm and watch', b: <>Save the confirmation email. Your next expected charge was around <span className="num font-normal">{fmtDate(sub.nextDate)}</span>. Check your statement after that date.</> },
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
        <div className="mt-6 grid grid-cols-2 gap-2 sm:flex sm:justify-between">
          <button className="btn-ghost" onClick={step ? () => move(-1) : () => close()}>{step ? 'Back' : 'Not now'}</button>
          {step < 2 ? <button className="btn-primary" onClick={() => move(1)}>Continue</button>
            : <><button className="btn-outline" onClick={()=>close(onPending)}>Pending</button><button className="btn-primary" onClick={() => close(onDone)}>Mark as cancelled</button></>}
        </div>
      </div>
    </div>
  );
}

function Research() {
  const W = 600, H = 160, pts = journey.map((j, i) => [40 + (i * (W - 80)) / (journey.length - 1), H - 24 - (j.feel - 1) * ((H - 48) / 4)]);
  const path = pts.map(([x, y], i) => (i ? `L${x},${y}` : `M${x},${y}`)).join(' ');
  const peak = journey.findIndex((j) => j.key);
  return (
    <section className="pt-12 md:pt-24">
      <div className="max-w-3xl">
        <h1 className="display-hero animate-rise">Eight people, one moment. <span className="text-mute">The relief of “found it.”</span></h1>
        <p className="mt-6 animate-rise text-[13px] text-mute" style={stagger(1)}>{NOTE}</p>
      </div>

      <div className="relative mt-16 animate-rise overflow-hidden rounded-2xl bg-navy p-6 text-white shadow-2 sm:p-10 md:mt-20" style={stagger(2)}>
        <div aria-hidden className="blob-c absolute -right-32 -top-32 size-96 rounded-full bg-primary opacity-40 blur-3xl" />
        <div className="relative flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="heading !text-white">Emotional journey</h2>
          <span className="text-[13px] text-subdued">How participants felt, stage by stage</span>
        </div>
        <div className="relative -mx-6 mt-8 overflow-x-auto px-6 sm:mx-0 sm:px-0">
          <div className="min-w-[600px]">
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible">
              {[0, 1, 2, 3, 4].map((k) => <line key={k} x1="0" x2={W} y1={24 + k * ((H - 48) / 4)} y2={24 + k * ((H - 48) / 4)} stroke="white" strokeOpacity="0.06" />)}
              <path d={path} fill="none" stroke="#665efd" strokeWidth="2" pathLength={1} strokeDasharray="1" style={{ animation: 'draw 1.6s var(--ease-out) 0.3s both' }} />
              {pts.map(([x, y], i) => (
                <g key={i} style={{ animation: `fade 0.4s ease ${0.4 + i * 0.2}s both` }}>
                  {i === peak && <circle cx={x} cy={y} r="16" fill="#533afd" opacity="0.35" />}
                  <circle cx={x} cy={y} r={i === peak ? 6 : 4} fill={i === peak ? '#fff' : '#1c1e54'} stroke={i === peak ? '#fff' : '#665efd'} strokeWidth="2" />
                </g>
              ))}
            </svg>
            <ol className="mt-4 grid grid-cols-6 gap-3">
              {journey.map((j, i) => (
                <li key={j.stage} className="animate-rise" style={stagger(i + 3)}>
                  <p className={`text-[14px] font-normal ${j.key ? 'text-white' : 'text-subdued'}`}>{j.stage}</p>
                  <p className={`mt-1 text-[12px] leading-snug ${j.key ? 'text-white/80' : 'text-subdued/60'}`}>{j.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>

      <div className="mt-16 md:mt-24">
        <h2 className="heading">What we heard</h2>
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
const mainPages=['Subscriptions','Renewals','Spending','Savings']
const names=['Netflix','Headspace','Peloton','Adobe','Spotify','Amazon Prime','iCloud']
function brandKey(name:string){return name.toLowerCase().replace(/ membership$| storage$| usa$| creative cloud$/,'').replaceAll(' ','-')}
const titleFor=(s:any)=>names.find(n=>brandKey(n)===brandKey(s.name))||s.name
const day=(s:string)=>new Date(s+'T12:00:00')
const long=(s:string)=>day(s).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})
const month=(s:string)=>day(s).toLocaleDateString('en-US',{month:'long',year:'numeric'})
const short=(s:string)=>day(s).toLocaleDateString('en-US',{month:'short'})
const addDays=(s:string,n:number)=>iso(new Date(Date.parse(s)+n*86400000))
const monthStart=(s:string)=>s.slice(0,8)+'01'
const stateLabel=(st:string)=>({active:'Active',keep:'Keeping',later:'Review later',pending:'Cancellation pending',excluded:'Excluded',cancelled:'Cancelled'}[st]||'Active')
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
function Total({n,label,compact=false}:any){
 const val=useCountUp(n),[a,b]=money(val).split('.')
 return <div className={'figure-xl total '+(compact?'compact':'')} aria-label={money(n)+' '+(label||'')}>{a}<span className="text-mute">.{b}</span>{label&&<small>{label}</small>}</div>
}
function Nav({go,page,mode,leave,tab}:any){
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
 return()=>observer.disconnect()
 },[tab])
 const navigate=t=>{S(false);go(t)}
 return <><header className={'top '+(sc||show?'scrolled':'')}><div className="topinner">
 <button className="word" onClick={()=>navigate('Subscriptions')}><i/>Found it</button>
 <nav ref={rail} aria-label="Main" className="desknav"><i className="indicator" aria-hidden/>{mainPages.map(t=><button key={t} aria-current={t===tab?'page':undefined} onClick={()=>navigate(t)}>{t}</button>)}</nav>
 <div className="rowActions">
 <button className="desklink" onClick={()=>navigate('Research')}>Research</button>
 <button className="iconBtn" aria-label="Settings" title="Settings" onClick={()=>navigate('Settings')}><Settings2/></button>
 <button className="btn-secondary exit" onClick={leave}>{mode==='sample'?'Exit sample':mode==='vault'?'Lock vault':'End session'}</button>
 <button className="iconBtn narrowmenu" onClick={()=>S(!show)} aria-label="Menu" aria-expanded={show}>{show?<X/>:<Menu/>}</button></div></div>
 {show&&<div className="mobileextra animate-fade"><button className="btn-ghost" onClick={()=>navigate('Research')}>Research</button><button className="btn-ghost" onClick={()=>navigate('Changes')}>Statement changes</button></div>}</header>
 <nav className="bottomnav" aria-label="Mobile">{mainPages.map((t,i)=>{let Icon=[List,CalendarDays,ChartNoAxesCombined,PiggyBank][i];return <button key={t} aria-current={t===tab?'page':undefined} onClick={()=>navigate(t)}><Icon/>{t}</button>})}</nav></>
}
function MenuButton({icon,label,children}:any){
 const el=useRef<HTMLDetailsElement>(null)
 useEffect(()=>{const click=e=>{if(el.current&&!el.current.contains(e.target))el.current.open=false};const esc=e=>{if(e.key==='Escape'&&el.current?.open){el.current.open=false;el.current.querySelector('summary')?.focus()}}
 window.addEventListener('pointerdown',click);window.addEventListener('keydown',esc);return()=>{window.removeEventListener('pointerdown',click);window.removeEventListener('keydown',esc)}},[])
 return <details className="popup" ref={el} onToggle={e=>{
 const box=e.currentTarget,menu=box.querySelector<HTMLElement>('.choices')!
 if(!box.open)return
 const r=box.getBoundingClientRect(),bw=document.documentElement.clientWidth
 menu.style.right=Math.min(r.right-12-menu.offsetWidth,Math.max(0,r.right+12-bw))+'px'
 const above=r.top-88,below=innerHeight-r.bottom-(bw<900?90:15),up=below<menu.scrollHeight&&above>below
 menu.style.top=up?'auto':'calc(100% + 5px)';menu.style.bottom=up?'calc(100% + 5px)':'auto'
 menu.style.maxHeight=Math.max(115,Math.min(320,up?above:below))+'px'
 }}><summary aria-label={label} title={label}>{icon}<span>{label}</span></summary><div className="choices animate-fade" onClick={e=>{if((e.target as Element).closest('button'))el.current!.open=false}}>{children}</div></details>
}
function Toolbar({subs,shown,go,sort,setSort,params,P}:any){
 const {q,filter,cycle,cat,search}=params
 const filters=['All','Active','Kept','Review later','Pending','Cancelled','Excluded']
 return <><div className="ledgerHead"><h2 className="heading">All subscriptions <span className="num ml-1 text-mute">{subs.length}</span></h2>
 <div className="tools">
 <button title="Search" aria-label="Search subscriptions" className="iconBtn" onClick={()=>P({search:!search,q:''})}><Search/></button>
 <MenuButton icon={<SlidersHorizontal/>} label="Filter">
 <Choose label="Status" choices={filters} value={filter} set={i=>P({filter:i})}/>
 <Choose label="Frequency" choices={['All',...cycles]} value={cycle} set={i=>P({cycle:i})}/>
 <Choose label="Category" choices={['All',...[...new Set(subs.map(s=>s.category||'Uncategorised'))].sort()]} value={cat} set={i=>P({cat:i})}/>
 <button onClick={()=>P({filter:0,cycle:0,cat:0})}>Clear filters</button></MenuButton>
 <MenuButton label="Sort" icon={<ArrowDownUp/>}>{['Highest monthly cost','Next renewal','Service name','Lowest monthly cost'].map((t,i)=><button key={t} onClick={()=>setSort(i)}>{t}{sort===i&&<Check/>}</button>)}</MenuButton>
 <button className="new" onClick={()=>go('Add')}><Plus/>Add</button>
 </div></div>
 {search&&<div className="searchbar animate-fade"><Search/><input autoFocus value={q} placeholder="Search services or transaction descriptions" aria-label="Find a subscription" onChange={e=>P({q:e.target.value})} onKeyDown={e=>{if(e.key==='Escape')P({q:'',search:false})}}/><button aria-label="Close search" onClick={()=>P({q:'',search:false})}><X/></button></div>}
 {!!(filter||cycle||cat)&&<div className="between fine pad">{shown.length} matching services<button className="link" onClick={()=>P({filter:0,cycle:0,cat:0})}>Clear filters</button></div>}
 {!shown.length&&<p className="pad fine">No matching services. Try another search or add a missing subscription.</p>}</>
}
function ServiceRow({s,sub,end,go,children}:any){return <div className="serviceRow"><button className="identity" onClick={()=>go('Details',s)}><Brand s={s}/><span>{titleFor(s)}<small>{sub}</small></span></button><span className="num">{end}</span>{children||<button aria-label={'Open '+s.name} onClick={()=>go('Details',s)} className="iconBtn"><ChevronRight/></button>}</div>}
function renewals(all:any[],asof:string,start:string,end:string){
 let out:any[]=[]
 for(const s of all){let anchor=s.manual||s.sample?s.nextDate:s.charges.at(-1).date
 for(let i=s.manual||s.sample?0:1;i<6000;i++){const date=next(anchor,s.cadence,i);if(date>=end)break;if(date>=start&&date>asof)out.push({date,s,amount:s.amount})}}
 return out.sort((a,b)=>a.date.localeCompare(b.date))
}
function exportICS(list:any[]){
 const stamp=new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z'
 const rows=list.flatMap(({date,s})=>['BEGIN:VEVENT','UID:'+crypto.randomUUID()+'@foundit.local','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+date.replaceAll('-',''),'SUMMARY:'+s.name.replace(/[\\,;\r\n]/g,' ')+' renewal','END:VEVENT'])
 download(['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Found it//Renewals//EN',...rows,'END:VCALENDAR',''].join('\r\n'),'Renewals.ics','text/calendar')
}
function Renewals({all,asof,go,p,P}:any){
 const {range,list,chosen,annualOnly}=p
 const ref=monthStart(asof),start=p.start||(all.some(s=>s.nextDate>asof&&s.nextDate.slice(0,7)===asof.slice(0,7))?ref:next(ref,'monthly'))
 const from=range?addDays(asof,1):start,end=range?addDays(from,range):next(start,'monthly')
 const events=renewals(all.filter(s=>!annualOnly||s.cadence==='yearly'),asof,from,end),filtered=events.filter(e=>!chosen||chosen===e.date)
 const move=(n:number)=>P({start:next(start,'monthly',n),dir:n,chosen:''})
 return <section className="page"><div className="between headrow"><div><p>Expected renewals</p><Total n={sum(events,'amount')} label={range?'in '+range+' days':'in '+month(start).split(' ')[0]}/><p>{events.length} payments · Estimated from your {long(asof)} statement</p></div>
 <button className="btn-outline" disabled={!events.length} onClick={()=>exportICS(events)}><Download/> Export calendar</button></div>
 <div className="between controls"><div className="seg">{['Month','List'].map((x,i)=><button key={x} aria-pressed={i===0?!list:list} onClick={()=>P({list:!!i,range:0,chosen:''})}>{x}</button>)}</div>
 <div className="rowActions"><button className={'textBtn '+(annualOnly?'selected':'')} aria-pressed={annualOnly} onClick={()=>P({annualOnly:!annualOnly,chosen:''})}>{annualOnly&&<Check/>}Annual only</button>
 <MenuButton label="Date range" icon={<CalendarDays/>}>{[0,7,30,90].map(n=><button key={n} onClick={()=>P({range:n,list:!!n,chosen:''})}>{n?'Next '+n+' days':'Monthly calendar'}</button>)}<button onClick={()=>P({range:0,start:ref,chosen:''})}>Statement month</button><button onClick={()=>P({range:0,start:monthStart(iso(new Date())),chosen:''})}>Today</button></MenuButton></div></div>
 <div className={list?'':'calendarLayout'}>
 {!range&&<div><div className="between calendarTitle"><h2 className="heading">{month(start)}</h2><div className="rowActions"><input aria-label="Jump to month" type="month" min={ref.slice(0,7)} value={start.slice(0,7)} onChange={e=>{if(e.target.value&&e.target.validity.valid)P({start:e.target.value+'-01',chosen:''})}}/><button aria-label="Previous month" className="iconBtn" disabled={start<=ref} onClick={()=>move(-1)}><ChevronLeft/></button><button aria-label="Next month" className="iconBtn" onClick={()=>move(1)}><ChevronRight/></button></div></div>
 {!list&&<div className="month" key={start} style={{animation:(p.dir===-1?'step-back':'step-next')+' .4s var(--ease-out) both'}}>
 {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(x=><small key={x}>{x}</small>)}
 {Array.from({length:(Date.parse(end)-Date.parse(start))/86400000},(_,i)=>{let d=addDays(start,i),on=events.filter(e=>e.date===d)
 return <button key={d} aria-label={long(d)+' '+on.map(e=>titleFor(e.s)).join(', ')} style={i===0?{gridColumnStart:day(d).getDay()+1}:undefined} disabled={!on.length} aria-pressed={chosen===d} className={iso(new Date())===d?'today':''} onClick={()=>{P({chosen:chosen===d?'':d});if(innerWidth<900&&d!==chosen)requestAnimationFrame(()=>document.querySelector('.dates')?.scrollIntoView({block:'nearest',behavior:reduced()?'instant':'smooth'}))}}><span>{i+1}</span><div>{on.slice(0,2).map(e=><Brand key={e.s.id} s={e.s}/>)}{on.length>1&&<small className="phone-count">+{on.length-1}</small>}{on.length>2&&<small className="large-count">+{on.length-2}</small>}</div></button>})}</div>}</div>}
 <aside className="dates"><div className="between calendarTitle"><h2 className="heading">{chosen?long(chosen):range?'Next '+range+' days':'Upcoming'}</h2>{chosen&&<button className="link" onClick={()=>P({chosen:''})}>Show all</button>}</div>
 {filtered.map(({s,date,amount})=><ServiceRow key={date+s.id} s={s} sub={fmtDate(date)+' · '+s.cadence} end={money(amount)} go={go}><button className="iconBtn" aria-label={'Export '+s.name} title="Export event" onClick={()=>exportICS([{s,date}])}><CalendarPlus/></button></ServiceRow>)}
 {!filtered.length&&<p className="fine pad">No expected charges in this period.</p>}</aside></div></section>
}
function Plot({bars,pick,selected,detail=false}:any){
 const [hover,H]=useState<number|null>(null),i=hover??selected,peak=Math.max(...bars.map(b=>b.v),1)*1.17
 if(!bars.length)return <p className="fine">No recorded payments yet.</p>
 let coords=bars.map((b,k)=>[Math.round(k*800/Math.max(1,bars.length-1)),Math.round(164-160*b.v/peak)])
 let path=coords.map(([x,y],k)=>k?(detail?'H'+x+' V'+y:'L'+x+' '+y):'M'+x+' '+y).join(' '),point=coords[i]||coords.at(-1)
 return <div className="plot" onMouseLeave={()=>H(null)}>
 <svg viewBox="0 0 800 165" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="purple" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#533afd" stopOpacity=".15"/><stop offset="1" stopColor="#533afd" stopOpacity=".01"/></linearGradient></defs>
 {[1,42,83,124,164].map(y=><path key={y} stroke="#e3e8ee" strokeDasharray={y===164?'':'4 5'} d={'M0 '+y+'H800'}/>)}
 <path className="animate-fade" d={path+' V164 H0Z'} fill="url(#purple)"/>
 <path d={path} pathLength="1" fill="none" stroke="#533afd" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeDasharray="1" style={{animation:'draw 1.2s var(--ease-out) both'}}/>
 <path d={'M'+point[0]+' '+point[1]+'V164'} stroke="#533afd" strokeDasharray="3 3"/></svg>
 {bars.map((b,k)=><button key={b.label+k} aria-label={b.label+' '+money(b.v)} aria-pressed={k===selected} style={{left:coords[k][0]/8+'%',width:(96/bars.length)+'%'}} onMouseEnter={()=>H(k)} onFocus={()=>H(k)} onBlur={()=>H(null)} onClick={()=>{pick(k);H(null)}}><i style={{top:coords[k][1]/1.65+'%'}} className={i===k?'dot':''}/><small>{bars.length>8?b.short.slice(0,1):b.short}</small></button>)}
 {hover!=null&&bars[hover]&&<span className="bubble" style={{left:'clamp(80px,'+point[0]/8+'%,calc(100% - 80px))',top:point[1]/1.65+'%'}}>{bars[i].label} · {money(bars[i].v)}</span>}
 </div>
}

function Spending({subs,data,asof,go,p,P}:any){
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
 <div className="rowActions"><div className="seg">{[3,6,12].map(k=><button key={k} aria-pressed={n===k} onClick={()=>P({period:k,index:0,compare:null})}>{k}M</button>)}</div><button className="iconBtn" disabled={!rows.length} aria-label="Export spending" title="Export spending" onClick={report}><Download/></button></div></div>
 <Plot key={n} bars={bars.slice(1)} selected={n-p.index-1} pick={i=>P({index:n-i-1,compare:null})}/>
 <div className="between chartFoot"><span className="fine">Matched charges through {long(asof)}. Gaps may reflect missing statements.</span><MenuButton label="Compare months" icon={<ArrowDownUp/>}>{bars.map((x,i)=>i!==n-p.index&&<button key={x.d} onClick={()=>P({compare:i})}>{x.label}{prior.d===x.d&&<Check/>}</button>)}</MenuButton></div>
 <div className="split"><div><div className="between ruled"><h2 className="heading">Where it went</h2><button className="link" onClick={()=>P({group:!p.group})}>{p.group?'By service':'By category'}</button></div>
 {!rows.length&&<p className="pad fine">No payments on file for {chosen.label}.</p>}
 {p.group?[...grouped].map(([c,v])=><div key={c} className="entry"><span>{c}</span>{money(v)}</div>):rows.map(s=><button key={s.id} className="breakdown" onClick={()=>go('Details',s)}><Brand s={s}/><div><div className="between">{titleFor(s)}<span>{money(s.v)}</span></div><div className="track"><i style={{width:s.v/chosen.v*100+'%'}}/></div></div></button>)}</div>
 <aside><div className="between ruled"><h2 className="heading">What changed</h2><button className="link" onClick={()=>go('Changes')}>View all</button></div><ChangeList data={data} go={go} subs={subs}/></aside></div></section>
}
function ChangeList({data,go,subs}:any){
 const flags=subs.filter(s=>s.priceIncrease).sort((a,b)=>b.changedOn.localeCompare(a.changedOn))
 return <>{data.changes?.map((x,i)=><div className="entry" key={i}>{x}</div>)}{flags.map(s=><ServiceRow key={s.id} go={go} s={s} sub={long(s.changedOn)+' · Price increase'} end={'+'+money(s.amount-s.previousAmount)} />)}
 {!flags.length&&!data.changes?.length&&<p className="fine pad">No changes detected. Import another statement to compare.</p>}</>
}
function Savings({all,go,p,P,cancel}:any){
 const selected=all.filter(s=>p.ids.includes(s.id)),n=sum(selected),base=sum(all),left=useCountUp(base-n)
 const [compact,shrink]=useState(false)
 useEffect(()=>{const el=document.querySelector('.projection');if(!el)return
 const obs=new IntersectionObserver(([e])=>shrink(e.boundingClientRect.bottom<76),{rootMargin:'-76px 0px 0px 0px'})
 obs.observe(el);return()=>obs.disconnect()},[])
 const toggle=s=>P({ids:p.ids.includes(s.id)?p.ids.filter(x=>x!==s.id):[...p.ids,s.id]})
 return <section className="page"><h1 className="display-hero">What could you <span className="text-mute">save?</span></h1>
 <p className="lead">Choose services to see how much you’d spend without them. Nothing changes until you act.</p>
 <div className="split savings"><div><div className="between ruled"><h2 className="heading">{p.review?'Review your selection':'Subscriptions'} <span className="text-mute">{p.review?selected.length:all.length}</span></h2><button className="link" disabled={!selected.length&&!p.review} onClick={()=>P(p.review?{review:false}:{ids:[]})}>{p.review?'Edit selection':'Reset'}</button></div>
 {(p.review?selected:all).map(s=><div key={s.id} className="pick">
 <button className="pickMain" aria-pressed={p.ids.includes(s.id)} onClick={()=>p.review?go('Details',s):toggle(s)}>
 {!p.review&&<i className="tick">{p.ids.includes(s.id)&&<Check/>}</i>}<Brand s={s}/><span>{titleFor(s)}<small>{s.cadence==='monthly'?'Next '+fmtDate(s.nextDate):money(s.amount)+' / '+per[s.cadence]}</small></span><span className="num">{money(s.monthly)}<small> / mo</small></span></button>
 {p.review?<button className="btn-outline" onClick={()=>cancel(s.id)}>Review cancel</button>:<button className="iconBtn" aria-label={'Details for '+s.name} onClick={()=>go('Details',s)}><ChevronRight/></button>}</div>)}
 {!(p.review?selected:all).length&&<p className="pad">No active services here.</p>}</div>
 <div className={compact?"quickSave raised":"quickSave"} aria-live="polite"><span>{money(n*12)}<small> saved per year</small></span><button className="btn-primary" disabled={!selected.length&&!p.review} onClick={()=>P({review:!p.review})}>{p.review?'Edit selection':'Review ('+selected.length+')'}</button></div><aside className="panel projection"><p>Potential annual savings</p><Total compact n={n*12}/><p>{money(n)} per month</p>
 <div className="meter"><div className="between">Current monthly spend <span>{money(base)}</span></div><div className="track"><i style={{width:base?'100%':'0%'}}/></div></div>
 <div className="meter"><div className="between">Projected spend <span>{money(left)}</span></div><div className="track"><i style={{width:(base?100*(base-n)/base:0)+'%'}}/></div></div>
 <button className="btn-primary w-full" disabled={!selected.length&&!p.review} onClick={()=>P({review:!p.review})}>{p.review?'Edit selection':'Review selection ('+selected.length+')'}<ArrowRight/></button></aside></div></section>
}
function Detail({s,go,mark,cancel,status}:any){
 const [chosen,K]=useState(0),payments=s.charges.slice(-12)
 const bars=payments.map(t=>({short:short(t.date),label:long(t.date),v:t.amount}))
 const active=working(status)
 return <><div className="between detailTitle"><div className="identity"><Brand s={s}/><h1 className="display-lg">{titleFor(s)}</h1></div><button className="btn-outline" onClick={()=>go('Edit',s)}>Edit subscription</button></div>
 <div className="split detail"><section><Total n={s.amount} label={'/ '+per[s.cadence]}/><p>{money(s.monthly)} monthly · {money(s.monthly*12)} yearly</p>
 {bars.length>0&&<><Plot detail bars={bars} selected={bars.length-1-chosen} pick={k=>K(bars.length-1-k)}/><p className="fine">{bars.at(-1-chosen).label} · {money(bars.at(-1-chosen).v)}</p></>}
 {s.priceIncrease&&<p className="change"><ArrowUpRight/>From {money(s.previousAmount)} to {money(s.amount)} on {long(s.changedOn)}. That adds {money((s.amount-s.previousAmount)*12*factor(s.cadence))} per year.</p>}
 </section><aside className="panel"><h2 className="heading">Subscription details</h2>
 {active&&<button className="infoRow" onClick={()=>go('Renewals',s)}>Next renewal <span>{long(s.nextDate)} <ChevronRight/></span></button>}
 <div className="infoRow">Status <span>{stateLabel(status)}</span></div>
 <div className="infoRow">Billing <span style={{textTransform:'capitalize'}}>{s.cadence}</span></div>
 <div className="infoRow">Category <span>{s.category||'Uncategorised'}</span></div>
 {!!s.charges.length&&<><div className="infoRow">First payment <span>{long(s.charges[0].date)}</span></div><div className="infoRow">Total paid <span>{money(sum(s.charges,'amount'))}</span></div></>}
 {s.notes&&<p className="fine pad">{s.notes}</p>}
 <div className="extra">{active?<><button className="btn-primary" onClick={()=>cancel(s.id)}>Review cancel</button><button className="btn-ghost" onClick={()=>mark(s.id,'keep')}>Keep it</button><MenuButton icon={<Ellipsis/>} label="More"><button onClick={()=>mark(s.id,'later')}>Review later</button><button onClick={()=>mark(s.id,'excluded')}>Not a subscription</button></MenuButton></>:<button className="btn-secondary" onClick={()=>mark(s.id,'active')}>Restore subscription</button>}</div></aside></div>
 <section className="historyList"><h2 className="heading">Payment history</h2><p className="fine">{s.manual?'Manually added. No linked payments.':s.charges.length+' charges matched this merchant at roughly '+s.cadence+' intervals.'}</p>
 {[...s.charges].reverse().map((t,i)=><div className="payment" key={i}><span>{long(t.date)}</span><span>{t.description}</span><span>{money(t.amount)}</span></div>)}</section></>
}
function EditPage({s,save,asof}:any){
 const [d,D]=useState<any>({name:s?.name||'',cost:s?.amount||0,cycle:s?cycles.indexOf(s.cadence):0,date:s?.nextDate})
 const cy=cycles[d.cycle],preview={name:d.name||'Service name',id:s?.id}
 return <div className="split equal"><div><h1 className="display-hero">{s?'Edit your':'Add a'}<br/><span className="text-mute">subscription.</span></h1><p className="lead">{s&&!s.manual?'Changes apply to the service. Your original payment records stay intact.':'Include a recurring payment missing from your statement.'}</p>
 <div className="draft"><div className="identity"><Brand s={preview}/><span>{preview.name}<small>{d.date?'Next payment '+long(d.date):cy}</small></span></div><Total compact n={Number(d.cost||0)*factor(cy)} label="/ month"/></div></div>
 <div className="panel formBlock"><datalist id="services">{names.map(n=><option value={n} key={n}/>)}</datalist><Editor s={s} save={save} asof={asof} onDraft={x=>D(old=>({...old,...x}))}/></div></div>
}

const fresh=()=>({Subscriptions:{filter:0,cycle:0,cat:0,q:'',search:false,order:0,annual:false},Renewals:{start:'',range:0,list:false,chosen:'',annualOnly:false},Spending:{index:0,period:6,compare:null},Savings:{ids:[],review:false}})
const demoStart=location.hash.startsWith('#sample')||(!location.hash&&location.protocol==='file:')
const route=(page:string,id='',parent='Subscriptions')=>({page,id,parent,seq:crypto.randomUUID()})
const hashPath=r=>'#'+(r.sample?'sample/':'')+r.page.toLowerCase()
const heading={Settings:'Settings',Changes:'Statement changes',Mapping:'Check your statement',Compare:'Review your import',Save:'Save this session',Backup:'Backup and restore'}
export default function App(){
 const [mode,M]=useState(demoStart?'sample':location.hash==='#session'?'temporary':'locked')
 const [data,Z]=useState<any>(()=>demoStart?sampleData():EMPTY),[session,S]=useState<Session|null>(null),[vault,V]=useState<boolean|null>(null)
 const [routeNow,R]=useState(()=>({...route(demoStart?(mainPages.find(t=>location.hash==='#sample/'+t.toLowerCase())||'Subscriptions'):'Vault'),sample:demoStart})),[state,setState]=useState<any>(fresh)
 const [file,F]=useState<any>(),[pending,D]=useState<any>(),[msg,T]=useState(''),[undo,U]=useState<any>(),[error,E]=useState(''),[cancelId,C]=useState(''),[saving,W]=useState(false)
 const busy=useRef(false),timer=useRef<any>(),routes=useRef(new Map()),scrolls=useRef(new Map()),here=useRef(routeNow),depth=useRef(0)
 const {page,id,parent}=routeNow,locked=mode==='locked',ready=!locked&&!!(data.txns.length||data.manual?.length)
 const tab=mainPages.includes(page)?page:parent
 const p=state.Subscriptions
 const P=(name,delta)=>setState(st=>({...st,[name]:{...st[name],...delta}}))
 const subs=useMemo(()=>items(data).sort((a,b)=>p.order===1?a.nextDate.localeCompare(b.nextDate):p.order===2?a.name.localeCompare(b.name):p.order===3?a.monthly-b.monthly:b.monthly-a.monthly),[data,p.order])
 unit=data.currency||'USD'
 const s=subs.find(x=>x.id===id),cancel=subs.find(x=>x.id===cancelId),all=subs.filter(x=>working(data.status[x.id])),asof=data.asof||data.txns.at(-1)?.date||iso(new Date())
 const notify=(t='',prev?:any)=>{clearTimeout(timer.current);T(t);U(prev);timer.current=setTimeout(()=>{T('');U(null)},6500)}
 function setRoute(r:any,replace=false){
 scrolls.current.set(here.current.seq,scrollY);here.current=r
 if(!replace)depth.current++
 routes.current.set(r.seq,{r,level:depth.current})
 try{history[replace?'replaceState':'pushState']({seq:r.seq},'',hashPath(r))}catch{}
 R(r);E('');C('')
 }
 function go(dest:string,x?:any){
 if(busy.current)return
 if(dest==='Renewals'&&x)P('Renewals',{start:monthStart(x.nextDate),chosen:x.nextDate,list:false,range:0,annualOnly:false})
 if(page===dest&&!x){window.scrollTo({top:0,behavior:reduced()?'instant':'smooth'});return}
 setRoute({...route(dest,x?.id,tab),sample:mode==='sample'})
 }
 const back=()=>{if(depth.current>0)history.back();else setRoute(route(ready?'Subscriptions':locked?'Vault':'Import'),true)}
 useLayoutEffect(()=>{history.scrollRestoration='manual';setRoute(routeNow,true)
 const change=(e:PopStateEvent)=>{const prev=routes.current.get(e.state?.seq)
 if(!prev){history.replaceState({seq:here.current.seq},'',hashPath(here.current));return}
 scrolls.current.set(here.current.seq,scrollY);depth.current=prev.level;here.current=prev.r;R(prev.r);C('');E('')}
 window.addEventListener('popstate',change)
 return()=>window.removeEventListener('popstate',change)},[])
 useLayoutEffect(()=>{document.title='Found it · '+page;window.scrollTo(0,scrolls.current.get(routeNow.seq)||0);if(page!=='Vault')document.querySelector('main')?.focus({preventScroll:true})},[routeNow.seq])
 function reset(page:string,sample=mode==='sample'){routes.current.clear();scrolls.current.clear();depth.current=0;setRoute({...route(page),sample},true)}
 function enter(d:any,m:string,key:Session|null=null){
 // Earlier vaults stored USD transactions without an explicit currency or statement date.
 if(m==='vault'&&d.txns.length&&(!d.currency||!d.asof)){
 const txns=[...d.txns].sort((a,b)=>a.date.localeCompare(b.date))
 d={...d,txns,currency:d.currency||'USD',asof:d.asof||txns.at(-1).date}
 }
 S(key);M(m);Z(d);F(undefined);D(undefined);setState(fresh());notify();reset(m==='locked'?'Vault':d.txns.length||d.manual?.length?'Subscriptions':'Import',m==='sample')
 }
 const lock=()=>{if(busy.current)return;if(mode==='temporary'&&ready&&!ask('Leave this session? Unsaved information will be cleared.'))return;enter(EMPTY,'locked')}
 function demo(){if(!locked&&ready&&!ask('Leave your current view and open sample data? Unsaved changes will be lost.'))return;enter(sampleData(),'sample')}
 useEffect(()=>{let alive=true;const t=setTimeout(()=>{if(alive)V(v=>v??false)},800);hasVault().then(v=>{if(alive)V(v)}).catch(()=>V(false));return()=>{alive=false;clearTimeout(t);clearTimeout(timer.current)}},[])
 useEffect(()=>{if(!session)return;let last=Date.now();const check=()=>{if(Date.now()-last>(data.idle||15)*60000&&!busy.current){lock();return true}}
 const touch=()=>{if(!check())last=Date.now()};const iv=setInterval(check,3000)
 const events=['keydown','pointerdown','wheel','focus'];events.forEach(k=>window.addEventListener(k,touch))
 return()=>{clearInterval(iv);events.forEach(k=>window.removeEventListener(k,touch))}},[session,data.idle])
 async function update(d:any,message='Updated',where='',undoable=true){
 if(busy.current)return;busy.current=true;W(true);E('')
 try{if(session)await session.save(d);Z(d);C('');notify(message,undoable?data:null)
 if(where==='back')back();else if(where){setState(fresh());F(undefined);D(undefined);reset(where)}
 }catch{C('');E('Could not save. Your previous information is unchanged. Check browser storage.')}
 finally{busy.current=false;W(false)}
 }
 const mark=(key,st)=>{const flags={...data.flags};delete flags[key];update({...data,flags,status:{...data.status,[key]:st},cancelledAt:{...data.cancelledAt,...(st==='cancelled'?{[key]:asof}:{})}},st==='keep'?'Kept in your total':st==='cancelled'?'Marked as cancelled':'Subscription updated')}
 const cats=['All',...[...new Set(subs.map(s=>s.category||'Uncategorised'))].sort()]
 const shown=subs.filter(s=>(!p.filter||(p.filter===1?working(data.status[s.id]):data.status[s.id]===['','','keep','later','pending','cancelled','excluded'][p.filter]))&&(!p.cycle||s.cadence===cycles[p.cycle-1])&&(!p.cat||(s.category||'Uncategorised')===cats[p.cat])&&[s.name,s.category,...s.charges.map(t=>t.description)].join(' ').toLowerCase().includes(p.q.trim().toLowerCase()))
 function edit(v){
 const d={...data,currency:unit};if(!s)d.manual=[...data.manual||[],{...v,id:crypto.randomUUID(),manual:true,charges:[]}];else if(s.manual)d.manual=data.manual.map(x=>x.id===s.id?{...x,...v}:x);else d.meta={...data.meta,[id]:v}
 update(d,'Subscription saved',ready?'back':'Subscriptions')
 }
 async function savePassword(e){
 e.preventDefault();const f=new FormData(e.currentTarget),pass=String(f.get('pass'));if(pass!==f.get('repeat'))return E('Passphrases must match.')
 if(busy.current)return;busy.current=true
 try{
 if(session)await Session.unlock(String(f.get('old')))
 else if(await hasVault())return E('A vault already exists. Unlock it before saving.')
 const key=await Session.create(pass);await key.save(data);V(true);S(key);M('vault');reset('Subscriptions');notify('Vault saved')
 }catch{E('Check your passphrase and browser storage.')}finally{busy.current=false}
 }
 async function erase(){if(!ask('Permanently erase this vault? You cannot undo this.'))return
 try{await wipeVault();V(false);enter(EMPTY,'locked')}catch{E('Could not erase the vault.')}}
 function compare(d){D(d);go('Compare')}
 function nextSample(){try{const tx=data.txns.filter(t=>t.date.startsWith('2025-07')&&!/WHOLE FOODS|SHELL OIL|UBER/i.test(t.description)).flatMap(t=>['08','09'].map(m=>({...t,date:t.date.replace('07-',m+'-'),amount:/SPOTIFY/i.test(t.description)?13.99:t.amount})));compare(merge(data,tx,'USD'))}catch(e){E(e.message)}}
 const previous=mode==='sample'&&!pending?.sample?EMPTY:data
 const dashboard=<Dashboard subs={subs} shownRows={shown} status={data.status} flags={data.flags||{}} open={go} onStatus={mark} onCancel={C} annual={p.annual} onAnnual={()=>P('Subscriptions',{annual:!p.annual})} order={p.order} onReimport={()=>go('Import')} reviewAll={p.all} showAll={()=>P('Subscriptions',{all:!p.all})} tools={<Toolbar subs={subs} shown={shown} go={go} sort={p.order} setSort={order=>P('Subscriptions',{order})} params={p} P={d=>P('Subscriptions',d)}/>}/>
 const screen=()=>{
 if(page==='Research')return <>{locked&&<div className="extra pad"><button className="btn-secondary" onClick={demo}>Explore sample</button><button className="link" onClick={()=>enter(EMPTY,'temporary')}>Use temporary session</button></div>}<Research/></>
 if(locked&&page!=='Explore')return vault===null?null:<Unlock exists={vault} onOpen={(key,d)=>{V(true);enter(d,'vault',key)}} onReset={async()=>{await wipeVault();V(false)}}/>
 switch(page){
 case 'Explore':return <section className="page"><h1 className="display-hero">Explore Found it.</h1><div className="extra pad"><button className="btn-primary" onClick={demo}>Try a sample statement</button><button className="btn-outline" onClick={()=>enter(EMPTY,'temporary')}>Continue without saving</button><button className="btn-ghost" onClick={back}>Back</button></div></section>
 case 'Import':return <><Import temporary={!session} onData={text=>{F(read(text));go('Mapping')}} sample={mode==='sample'?(data.asof.startsWith('2025-07')?nextSample:demo):demo} comparing={mode==='sample'&&data.asof.startsWith('2025-07')}/><div className="extra narrow"><button className="link" onClick={()=>download(SAMPLE_CSV,'Found-it-sample.csv','text/csv')}>Download example CSV</button><button className="link" onClick={()=>go('Settings')}>Backup and restore</button><button className="link" onClick={()=>go('Add')}>Add manually</button>{ready&&<button onClick={back} className="link">Back</button>}</div></>
 case 'Subscriptions':return dashboard
 case 'Renewals':return <Renewals all={all} asof={asof} go={go} p={state.Renewals} P={d=>P(page,d)}/>
 case 'Spending':return <Spending subs={subs} data={data} asof={asof} go={go} p={state.Spending} P={d=>P(page,d)}/>
 case 'Savings':return <Savings all={all} go={go} p={state.Savings} P={d=>P(page,d)} cancel={C}/>
 }
 return <section className="subpage"><button className="back" onClick={back}><ArrowLeft/> Back</button>
 {heading[page]&&<h1 className="display-lg pageHeading">{heading[page]}</h1>}
 {page==='Details'&&s&&<Detail s={s} go={go} mark={mark} cancel={C} status={data.status[id]}/>}
 {page==='Details'&&!s&&<p>This service is no longer in your list.</p>}
 {(page==='Add'||page==='Edit')&&<EditPage s={s} asof={asof} save={edit}/>}
 {page==='Mapping'&&file&&<Mapping file={file} base={mode==='sample'?EMPTY:data} apply={compare}/>}
 {page==='Compare'&&pending&&<Comparison base={previous} pending={pending} apply={()=>{if(mode==='sample'&&!pending.sample){enter(pending,'temporary');return}update(pending,'Statement imported','Subscriptions',!!data.txns.length)}}/>}
 {page==='Changes'&&<div className="split equal"><section><h2 className="heading ruled">Through {long(asof)}</h2><ChangeList subs={subs} go={go} data={data}/></section><div><p className="lead">Compare payments and prices with your next statement. Existing decisions carry over.</p><div className="extra pad"><button className="btn-primary" onClick={()=>go('Import')}>Import new statement</button>{mode==='sample'&&data.asof.startsWith('2025-07')&&<button className="btn-outline" onClick={nextSample}>Compare two sample months</button>}</div></div></div>}
 {page==='Settings'&&<div className="split equal"><div className="formBlock">
 <h2 className="heading">Privacy and storage</h2>
 <p>{session?'Your vault is encrypted on this device.':mode==='sample'?'This is a sample. Changes disappear when you exit.':'Your session is temporary. Closing the tab clears unsaved payments.'} Found it never connects to your bank.</p>
 <div className="infoRow">Statement currency<span>{unit}</span></div>
 <p className="fine">Currency and date format are confirmed at import. Different currencies are kept separate.</p>
 {session&&<Choose label="Lock after inactivity" choices={['5 minutes','15 minutes','30 minutes','1 hour']} value={[5,15,30,60].indexOf(data.idle||15)} set={i=>update({...data,idle:[5,15,30,60][i]},'Lock timer updated','',false)}/>}
 {mode!=='sample'&&(session||!vault)&&<button className="btn-secondary" onClick={()=>go('Save')}>{session?'Change passphrase':'Create vault'}</button>}
 <div className="infoRow"><button className="link" onClick={lock}>{session?'Lock vault':mode==='sample'?'Exit sample':'End session'}</button>{session&&<button className="danger" onClick={erase}>Erase vault</button>}</div>
 </div><div className="panel formBlock"><h2 className="heading">Backup and restore</h2>{mode==='sample'?<><p>Exit the sample to create a private vault or restore an encrypted backup in a temporary session.</p><button className="btn-primary" onClick={lock}>Go to vault</button><button className="btn-ghost" onClick={()=>enter(EMPTY,'temporary')}>Use temporary session</button></>:<Backup session={session} data={data} restore={d=>update(d,'Backup restored','Subscriptions')}/>}</div></div>}
 {page==='Save'&&<form className="editor panel formBlock narrow" onSubmit={savePassword}><p>Use at least eight characters. Lost passphrases cannot be recovered.</p>{session&&<label>Current passphrase<input required type="password" name="old" className="input"/></label>}<label>New passphrase<input type="password" required minLength={8} className="input" name="pass"/></label><label>Confirm passphrase<input type="password" required name="repeat" className="input"/></label><button className="btn-primary">Save vault</button></form>}
 </section>}
 return <div className={'relative min-h-screen overflow-x-clip '+(ready?'workspace':'')}><Mesh/>
 {ready?<Nav go={go} page={page} tab={mainPages.includes(tab)?tab:''} mode={mode} leave={lock}/>:<Header view={page==='Research'?'research':'home'} go={v=>go(v==='research'?'Research':locked?'Vault':'Import')} onLock={locked?undefined:lock}/>}
 <main key={routeNow.seq} tabIndex={-1} className="relative mx-auto max-w-[1080px] px-4 pb-24 sm:px-6">{screen()}</main>
 <footer className="relative border-t border-hairline px-6 py-10 text-center text-[13px] text-mute">{locked||session?'Found it runs entirely in your browser. Statements are encrypted on-device and never uploaded.':mode==='sample'?'Sample data · Changes disappear when you exit.':'Temporary session · Nothing is saved.'}</footer>
 {cancel&&<CancelFlow sub={cancel} onClose={()=>C('')} onDone={()=>mark(cancel.id,'cancelled')} onPending={()=>mark(cancel.id,'pending')}/>}
 {(msg||error||saving)&&<div className="feedback" role="status">{saving?'Saving…':error||msg}{error?<button onClick={()=>E('')}>Dismiss</button>:undo&&!saving&&<button onClick={()=>update(undo,'Change undone','',false)}>Undo</button>}</div>}
 </div>
}
function Comparison({base,pending,apply}:any){
 const n=d=>sum(items(d).filter(s=>working(d.status[s.id]))),before=n(base),after=n(pending),delta=after-before,prev=unit
 const cash=x=>x.toLocaleString(pending.currency==='INR'?'en-IN':'en-US',{style:'currency',currency:pending.currency})
 return <div className="split equal"><section><p>{base.txns.length?'Change in monthly commitments':'Monthly commitments'}</p><div className="display-hero pad">{base.txns.length&&delta>0?'+':''}{cash(base.txns.length?delta:after)}</div>
 <p className="fine">{pending.txns.length-base.txns.length} new expenses · Through {long(pending.asof)}</p>
 <div className="infoRow">Previous monthly total<span>{cash(before)}</span></div><div className="infoRow">New monthly total<span>{cash(after)}</span></div>
 {pending.changes.map((x,i)=><p className="entry" key={i}>{x}</p>)}
 <button className="btn-primary padTop" onClick={apply}>{base.txns.length?'Merge statement':'Confirm import'}</button></section><aside><h2 className="heading ruled">Recurring services</h2>{items(pending).map(s=><div className="entry" key={s.id}><Brand s={s}/><span>{titleFor(s)}<small>{stateLabel(pending.status[s.id])}</small></span>{cash(s.amount)} / {per[s.cadence]}</div>)}{!items(pending).length&&<p className="pad">No recurring payments detected in this period.</p>}</aside></div>
}
