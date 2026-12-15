import React,{useState,useEffect,useLayoutEffect,useRef,useId,useMemo} from 'react'
import {createPortal} from 'react-dom'
import {ChevronDown,ChevronLeft,ChevronRight,Check,X,CalendarDays,Sun,Moon,Search,Upload} from 'lucide-react'
import catalog from './catalog.json'
import {useAppearance, setAppearance, toggleAppearance} from './appearance'
export const brands:Record<string,{name:string;cat:string;tone:string;src:string}>=catalog
const all=Object.keys(brands).sort((a,b)=>brands[a].name.localeCompare(brands[b].name))
const clean=(s='')=>s.normalize('NFKC').toLowerCase().replace(/\+/g,' plus ').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const lookup=new Map<string,string>()
for(let k of all){lookup.set(clean(k),k);lookup.set(clean(brands[k].name),k)}
const aliases:Record<string,string>={
 'open ai':'openai','openai api':'openai','api openai':'openai','chat gpt':'chatgpt','openai chatgpt':'chatgpt','anthropic claude':'claude','apple icloud':'icloud','icloud storage':'icloud','apple com bill':'apple','prime video':'prime-video','amazon prime video':'prime-video','prime membership':'amazon-prime','adobe cc':'adobe','adobe creative cloud':'adobe','jio fiber':'jiofiber','reliance jio':'jio','google google one':'google-one','google youtube premium':'youtube-premium','yt premium':'youtube-premium','youtube music premium':'youtube-music','spotify usa':'spotify','google youtube':'youtube','swiggy one':'swiggy','zomato gold':'zomato','airtel xstream':'airtel','office 365':'microsoft-365','msft 365':'microsoft-365','microsoft office 365':'microsoft-365','twitter':'x','github copilot':'github-copilot','figma professional':'figma','disney plus':'disney+','jio fibre':'jiofiber','netflix com':'netflix','apple tv plus':'apple-tv','google gemini':'gemini','claude ai':'claude','google cloud platform':'google-cloud','playstation network':'playstation','uber one':'uber','adobe photoshop':'adobe-photoshop'
}
for(let [a,k] of Object.entries(aliases))if(brands[k])lookup.set(a,k)
export function brandKey(name=''){
 let str=clean(name).replace(/^(?:upi|pos|debit card|mandate|ecs|autopay|recurring|card payment|ach) /,'')
 const gateway=str.match(/^(?:razorpay|paypal|stripe|payu|billdesk|rpz|rzp) (.+)$/)
 if(gateway)str=gateway[1]
 for(let i=0;i<6;i++){
 const hit=lookup.get(str)
 if(hit)return hit
 let next=str.replace(/ (?:autopay|subscription|subscr|annual|monthly|yearly|membership|premium|plus|pro|team|business|individual|payment|usa|india|in|renewal|[a-z]?\d{5,}|[a-z]{2,4}\d{6,})$/,'')
 if(next===str)break
 str=next
 }
 return ''
}
const indexed=all.map(k=>[k,clean(brands[k].name+' '+k+' '+Object.keys(aliases).filter(x=>aliases[x]===k).join(' '))])
const search=(q:string,cat='')=>{let exact=brandKey(q),words=clean(q).split(' ');return indexed.filter(([k,v])=>(!cat||brands[k].cat===cat)&&words.every(w=>v.includes(w))).map(([k])=>k).sort((a,b)=>Number(b===exact)-Number(a===exact))}
export function Brand({s}:{s:{name:string;logo?:string}}){
 let name=(s.name||'').trim(),key=s.logo||brandKey(name),record=brands[key]
 let uploaded=key.startsWith?.('data:image/png;base64,')
 if(uploaded||record)return <img className={'merchant '+(uploaded?'plate':record.tone)} alt="" src={uploaded?key:record.src}/>
 const words=clean(name).split(' ').filter(Boolean),t=words.length>1?words[0][0]+words.at(-1)![0]:Array.from(words[0]||name||'?').slice(0,2).join('')
 const seed=Array.from(String(clean(name)||name)).reduce((v,c)=>(Math.imul(v,31)+(c.codePointAt(0)??0))>>>0,7)
 return <span aria-label={name} role="img" className="merchant monogram" style={{'--hue':seed%360} as React.CSSProperties}><span>{t.toUpperCase()}</span></span>
}

export function Appearance({full=false,mobile=false}){
 const mode = useAppearance()
 const modes = ['Light','Dark'] as const
 const Icon = mode === 'Dark' ? Moon : Sun
 if(!full)return <button type="button" aria-label={'Appearance: '+mode+'. Change theme'} data-tip={'Appearance · '+mode} className={mobile?'modeMobile publicLink':'modeQuick iconBtn'} onClick={toggleAppearance}><Icon size={17}/>{mobile&&'Appearance · '+mode}</button>
 return <div className="appearance"><h2 className="heading">Appearance</h2>
 <div className="swatches">{modes.map(m=><button key={m} type="button" aria-pressed={m===mode} onClick={()=>setAppearance(m)}><i className={'swatch '+m}><b/><b/><b/></i>{m}</button>)}</div>
 </div>
}

// Styled top-layer panels avoid clipping inside scrollable filters and sheets.
type PickerProps={anchor:React.RefObject<HTMLButtonElement|null>;close:()=>void;label:string}
function Panel({anchor,close,label,wide=false,children}:PickerProps & {wide?:boolean;children:React.ReactNode}){
 const box=useRef<HTMLDialogElement>(null)
 useLayoutEffect(()=>{
 let node=box.current!,trigger=anchor.current
 node.showModal()
 function place(){
 if(!trigger||!trigger.isConnected)return
 let a=trigger.getBoundingClientRect(),w=Math.min(innerWidth-32,Math.max(a.width,wide?360:216)),below=innerHeight-a.bottom-16,above=a.top-16
 let up=below<Math.min(320,node.scrollHeight)&&above>below
 let height=Math.min(innerHeight-32,Math.max(180,up?above:below))
 Object.assign(node.style,{width:w+'px',left:Math.min(innerWidth-16-w,Math.max(16,a.left))+'px',maxHeight:height+'px',top:up?'auto':Math.min(innerHeight-height-16,a.bottom+8)+'px',bottom:up?innerHeight-a.top+8+'px':'auto',transformOrigin:up?'bottom':'top'})
 }
 place()
 const el=node.querySelector<HTMLElement>('[data-initial]')||node.querySelector<HTMLElement>('[aria-selected=true], [aria-pressed=true]:enabled,button:enabled')
 el?.focus({preventScroll:true});node.querySelector('[aria-selected=true]')?.scrollIntoView({block:'nearest'})
 let obs=new ResizeObserver(place);obs.observe(node);window.addEventListener('resize',place)
 return()=>{obs.disconnect();window.removeEventListener('resize',place);node.close();if(trigger?.isConnected)trigger.focus({preventScroll:true})}
 },[])
 return createPortal(<dialog className={'pickPanel '+(wide?'widePanel':'')} ref={box} aria-label={label} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{e.stopPropagation();if(e.target===box.current){let r=box.current!.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}}} onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();close()}}}><div className="pickTitle">{label}<button type="button" aria-label="Close" onClick={close}><X size={18}/></button></div>{children}</dialog>,document.body)
}
type OptionProps<K extends string|number>={
 items:{id:K;label:string;sub?:string}[]
 selected:K
 choose:(key:K)=>void
 brand?:boolean
}
function Options<K extends string|number>({items,selected,choose,brand=false}:OptionProps<K>){
 const ref=useRef<HTMLDivElement>(null),letters=useRef(''),stamp=useRef(0)
 function key(e:React.KeyboardEvent<HTMLDivElement>){
 if(!(e.target instanceof HTMLElement))return
 let i=Number(e.target.dataset.index??-1),j=i
 if(e.key==='ArrowDown')j=Math.min(items.length-1,i+1)
 else if(e.key==='ArrowUp')j=Math.max(i-1,0)
 else if(e.key==='Home')j=0
 else if(e.key==='End')j=items.length-1
 else if(e.key.length===1&&e.key!==' '&&!e.ctrlKey&&!e.metaKey){
 letters.current=(Date.now()-stamp.current<700?letters.current:'')+e.key.toLowerCase();stamp.current=Date.now();j=items.findIndex(x=>x.label.toLowerCase().startsWith(letters.current))
 }else return
 e.preventDefault();(ref.current?.children[j] as HTMLElement)?.focus()
 }
 let active=Math.max(0,items.findIndex(x=>x.id===selected))
 return <div ref={ref} className="optionList" role="listbox" aria-label={brand?'Merchant logos':'Options'} onKeyDown={key}>{items.map(({id,label,sub},i)=><button key={id} data-index={i} type="button" tabIndex={active===i?0:-1} role="option" aria-selected={id===selected} onClick={()=>choose(id)}>{brand&&typeof id==="string"&&id&&<Brand s={{name:label,logo:id}}/>}<span>{label}{sub&&<small>{sub}</small>}</span>{id===selected&&<Check size={16}/>}</button>)}</div>
}
export function Choose({label,choices,value,set}:{label:string;choices:string[];value:number;set:(index:number)=>void}){
 let [open,O]=useState(false),anchor=useRef<HTMLButtonElement>(null),id=useId()
 return <div className="control"><span id={id}>{label}</span><button ref={anchor} className="input trigger" aria-labelledby={id+' '+id+'v'} type="button" aria-expanded={open} aria-haspopup="dialog" onKeyDown={e=>{if(e.key==='ArrowDown'){e.preventDefault();e.currentTarget.click()}}} onClick={()=>O(true)}><span id={id+'v'}>{choices[value]??'Choose'}</span><ChevronDown size={16}/></button>
 <input type="hidden" name={label} value={value??''}/>
 {open&&<Panel label={label} anchor={anchor} close={()=>O(false)}><Options items={choices.map((label:string,id:number)=>({id,label}))} selected={value} choose={(i:number)=>{set(i);O(false)}}/></Panel>}</div>
}
export function LogoPicker({name,value,set,recent=[]}:{name:string;value:string;set:(key:string)=>void;recent?:string[]}){
 const [open,O]=useState(false),[q,Q]=useState(''),[cat,C]=useState(''),anchor=useRef<HTMLButtonElement>(null)
 const suggested=brandKey(name),custom=value?.startsWith('data:')
 let ids=useMemo(()=>open?search(q,cat):[],[q,cat,open])
 let picks=[...new Set([suggested,...recent].filter(k=>brands[k]))].slice(0,5)
 let items=[...!q&&!cat?[{id:'',label:'Match automatically'},...custom?[{id:value,label:'Uploaded logo'}]:[]]:[],...[...new Set([...(!q&&!cat?picks:[]),...ids])].map(id=>({id,label:brands[id].name,sub:!q&&!cat&&picks.includes(id)?id===suggested?'Suggested':'Recently used':brands[id].cat}))]
 return <div className="control"><span>Brand logo</span><button type="button" aria-label="Brand logo" aria-expanded={open} aria-haspopup="dialog" onKeyDown={e=>{if(e.key==='ArrowDown'){e.preventDefault();e.currentTarget.click()}}} className="input trigger" ref={anchor} onClick={()=>{O(true);Q('');C('')}}><Brand s={{name,logo:value}}/><span>{custom?'Uploaded logo':brands[value]?.name||'Match automatically'}</span><ChevronDown size={16}/></button>
 {open&&<Panel wide label="Choose a merchant" anchor={anchor} close={()=>O(false)}>
 <div className="searchLogo"><Search size={16}/><input data-initial aria-label="Search brands" placeholder="Search merchants" value={q} onChange={e=>Q(e.target.value)} onKeyDown={e=>{if(e.key==='ArrowDown'||e.key==='Enter'){e.preventDefault();e.currentTarget.closest('dialog')?.querySelector<HTMLElement>('[role=option]')?.focus()}}}/></div>
 <div className="categoryRail">{['',...new Set(all.map(k=>brands[k].cat))].map(c=><button key={c} type="button" aria-pressed={cat===c} onClick={()=>C(c)}>{c||'All'}</button>)}</div>
 {items.length?<Options key={cat+q} brand items={items} selected={value} choose={(k:string)=>{set(k);O(false)}}/>:<p className="fine pad">No match. Try another name or upload a PNG in Plan details.</p>}</Panel>}</div>
}

export function Suggest({sources,initial='',onValue,...props}:React.InputHTMLAttributes<HTMLInputElement> & {
 sources?:string[];initial?:string;onValue?:(value:string)=>void
}){
 let [term,T]=useState(initial),[show,S]=useState(false),[pos,P]=useState(-1),id=useId(),el=useRef<HTMLInputElement>(null)
 const results=useMemo(()=>!show?[]:sources?sources.filter((s:string)=>s.toLowerCase().includes(term.toLowerCase())).slice(0,8):term.trim()?search(term).slice(0,10):[],[show,term,sources])
 function pick(i:number){let k=results[i];if(k===undefined)return
 const input=el.current!;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,sources?k:brands[k].name);input.dispatchEvent(new Event('input',{bubbles:true}));S(false);P(-1)}
 const expanded=show&&results.length>0
 return <span className="suggest"><input {...props} ref={el} className="input" autoComplete="off" role="combobox" aria-autocomplete="list" aria-controls={expanded?id:undefined} aria-activedescendant={expanded&&pos>=0?id+pos:undefined} aria-expanded={expanded}
 value={term} onChange={e=>{T(e.target.value);onValue?.(e.target.value);P(-1);S(true)}} onFocus={()=>S(true)} onBlur={()=>S(false)} onKeyDown={e=>{
 if(e.key==='Escape'){S(false);P(-1);return}
 if(e.key==='Enter'&&expanded&&pos>=0){e.preventDefault();pick(pos)}
 if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();S(true);let j=Math.max(0,Math.min(results.length-1,pos+(e.key==='ArrowDown'?1:-1)));P(j);document.getElementById(id+j)?.scrollIntoView({block:'nearest'})}
 }}/>
 {expanded&&<span className="suggestions" id={id} role="listbox">{results.map((k:string,i:number)=><span key={k} id={id+i} role="option" aria-selected={pos===i} onPointerDown={e=>e.preventDefault()} onClick={e=>{e.preventDefault();pick(i)}}>{!sources&&<Brand s={{name:brands[k].name,logo:k}}/>}{sources?k:brands[k].name}</span>)}</span>}</span>
}
const ym=(d:Date)=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')
const dateOf=(s:string)=>new Date(s.slice(0,7)+'-01T12:00:00')
const months=Array.from({length:12},(_,i)=>new Date(2020,i).toLocaleString('en-US',{month:'short'}))
const pretty=(v:string)=>dateOf(v).toLocaleDateString('en-US',{month:'long',year:'numeric'})
function Calendar({anchor,label,close,choose,val,min='',max='',available,days}:PickerProps & {
 choose:(date:string)=>void;val:string;min?:string;max?:string;available?:string[];days?:boolean
}){
 let today=ym(new Date()),start=val||((min&&today<min)?min:(max&&today>max)?max:today)
 const [cursor,C]=useState(start.slice(0,7)),[years,Y]=useState(!days)
 let base=dateOf(cursor),y=base.getFullYear(),m=base.getMonth(),lo=available?.at(-1)?.slice(0,7)||min.slice(0,7)||'0001-01',hi=available?.[0]?.slice(0,7)||max.slice(0,7)||'9999-12'
 function move(n:number){C(ym(new Date(y,m+(years?12:1)*n,1)))}
 function arrows(e:React.KeyboardEvent<HTMLDivElement>){
 if(!(e.target instanceof HTMLButtonElement))return
 let n=years?3:7,delta=({ArrowLeft:-1,ArrowRight:1,ArrowUp:-n,ArrowDown:n} as Record<string,number>)[e.key];if(!delta)return
 e.preventDefault();let b=e.currentTarget.querySelectorAll('button'),i=Array.from(b).indexOf(e.target)+delta
 while(b[i]?.disabled)i+=delta;b[i]?.focus()
 }
 return <Panel label={label} anchor={anchor} close={close} wide>
 <div className="calendarBar"><button type="button" aria-label={years?'Previous year':'Previous month'} disabled={years?y<=+lo.slice(0,4):cursor<=lo} onClick={()=>move(-1)}><ChevronLeft/></button>
 {years?<strong aria-live="polite">{y}</strong>:<button type="button" onClick={()=>Y(true)}>{pretty(cursor)}<ChevronDown size={14}/></button>}
 <button type="button" aria-label={years?'Next year':'Next month'} disabled={years?y>=+hi.slice(0,4):cursor>=hi} onClick={()=>move(1)}><ChevronRight/></button></div>
 {years?<div className="monthGrid" onKeyDown={arrows}>{months.map((name,i)=>{
 let stamp=ym(new Date(y,i,1))
 return <button type="button" key={stamp} disabled={stamp<lo||stamp>hi||(available&&!available.includes(stamp+'-01'))} aria-label={pretty(stamp)} aria-pressed={stamp===val?.slice(0,7)} onClick={()=>{if(days){C(stamp);Y(false)}else choose(stamp+'-01')}}>{name}</button>
 })}</div>:<div className="dayGrid" onKeyDown={arrows}>{'SMTWTFS'.split('').map((n,i)=><span key={i}>{n}</span>)}{Array.from({length:new Date(y,m+1,0).getDate()},(_,i)=>{
 const stamp=cursor+'-'+String(i+1).padStart(2,'0')
 return <button key={stamp} type="button" style={i===0?{gridColumnStart:base.getDay()+1}:undefined} aria-label={stamp} aria-pressed={stamp===val} disabled={stamp<min||!!max&&stamp>max} onClick={()=>choose(stamp)}>{i+1}</button>
 })}</div>}
 {available&&available.length>0&&<button type="button" className="calendarFoot" onClick={()=>choose(available[0])}>Latest available · {pretty(available[0])}</button>}
 {days&&<button type="button" className="calendarFoot" onClick={()=>choose('')}>Clear date</button>}
 </Panel>
}
export function DateField({name,label,value,onValue,initial,min='',max='',required=true}:{
 name:string;label:string;value?:string;onValue?:(date:string)=>void;initial?:string;min?:string;max?:string;required?:boolean
}){
 let [v,V]=useState(initial||''),[open,O]=useState(false),[error,E]=useState(false),anchor=useRef<HTMLButtonElement>(null),input=useRef<HTMLInputElement>(null),val=value??v
 const bad=!!val&&((!!min&&val<min)||(!!max&&val>max))
 useLayoutEffect(()=>{input.current?.setCustomValidity(bad?'Choose a date within the allowed period.':'')},[bad])
 const choose=(s:string)=>{V(s);E(false);onValue?.(s);O(false)
 const field=input.current!;field.value=s;field.dispatchEvent(new Event('input',{bubbles:true}))}
 return <div className="control"><span>{label}</span><button type="button" aria-label={label+(val?', '+val:'')} ref={anchor} className="input trigger" aria-haspopup="dialog" onKeyDown={e=>{if(e.key==='ArrowDown'){e.preventDefault();e.currentTarget.click()}}} aria-expanded={open} onClick={()=>O(true)}><span>{val?new Date(val+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):'Choose date'}</span><CalendarDays size={16}/></button>
 <input ref={input} type="text" tabIndex={-1} autoComplete="off" className="dateValue" name={name} aria-label={label+' value'} value={val} onChange={()=>{}} required={required} onInvalid={e=>{e.preventDefault();E(true);anchor.current?.focus()}}/>
 {(bad||error)&&<small role="alert">{bad?'Choose a date within the allowed period.':'Choose a date.'}</small>}
 {open&&<Calendar days {...{anchor,label,choose,val,min,max}} close={()=>O(false)}/>}</div>
}
export function MonthPicker({available,value,set,min}:{value:string;set:(date:string)=>void;available?:string[];min?:string}){
 const [open,O]=useState(false),anchor=useRef<HTMLButtonElement>(null),label=available?'Review month':'Jump to month',i=available?.indexOf(value)??-1
 return <div className={available?'reviewPicker':'jumpPicker'}>
 {available&&<button type="button" className="iconBtn" disabled={i===available.length-1} onClick={()=>set(available[i+1])} aria-label="Previous available month"><ChevronLeft/></button>}
 <button ref={anchor} type="button" aria-label={label} aria-haspopup="dialog" onKeyDown={e=>{if(e.key==='ArrowDown'){e.preventDefault();e.currentTarget.click()}}} aria-expanded={open} className={available?'input trigger':'iconBtn'} onClick={()=>O(true)}>{available?<><span>{pretty(value)}</span><ChevronDown size={16}/></>:<CalendarDays size={17}/>}</button>
 {available&&<button type="button" className="iconBtn" disabled={i<=0} onClick={()=>set(available[i-1])} aria-label="Next available month"><ChevronRight/></button>}
 {open&&<Calendar {...{anchor,label,available,min}} val={value} choose={(s:string)=>{set(s);O(false)}} close={()=>O(false)}/>}</div>
}
export function FileButton({label,accept,onChange}:{label:string;accept:string;onChange:React.ChangeEventHandler<HTMLInputElement>}){
 const [file,F]=useState('')
 return <label className="fileControl">{label}<span className="input trigger"><Upload size={16}/><span>{file||'Choose file'}</span></span><input aria-label={label} className="sr-only" type="file" accept={accept} onChange={e=>{F(e.target.files?.[0]?.name||'');onChange(e)}}/></label>
}
export function ask(message:string):Promise<boolean>{
 return new Promise(resolve=>{
 const dlg=document.createElement('dialog');dlg.className='askBox'
 const title=document.createElement('h2');title.className='heading';title.textContent=message;dlg.setAttribute('aria-label',message)
 const cancel=document.createElement('button'),ok=document.createElement('button'),buttons=document.createElement('div')
 cancel.textContent='Cancel';cancel.className='btn-outline';ok.className='btn-primary'
 ok.textContent=/erase/i.test(message)?'Erase vault':message.startsWith('Replace')?'Restore backup':message.startsWith('Remove')?'Remove statement':'Continue'
 function finish(result:boolean){dlg.close();dlg.remove();resolve(result)}
 cancel.onclick=()=>finish(false);ok.onclick=()=>finish(true);dlg.oncancel=e=>{e.preventDefault();finish(false)}
 buttons.append(cancel,ok);dlg.append(title,buttons);document.body.append(dlg);dlg.showModal();cancel.focus()
 })
}
