import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Session, hasVault, wipeVault } from './lib/vault';
import { detect, parseCSV, type Sub, type Txn } from './lib/detect';
import { SAMPLE_CSV } from './lib/sample';
import { NOTE, interviews, journey } from './lib/research';

type Status = 'active' | 'keep' | 'cancelled';
type Data = { txns: Txn[]; status: Record<string, Status>; importedAt?: string };
type View = 'home' | 'research';
const EMPTY: Data = { txns: [], status: {} };
const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const fmtDate = (s: string) => new Date(s + 'T00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const per = { weekly: 'wk', monthly: 'mo', quarterly: 'qtr', yearly: 'yr' } as const;
const stagger = (i: number) => ({ '--i': i }) as CSSProperties;
const ask = (m: string) => window.confirm(m);

export default function App() {
  const [vault, setVault] = useState<boolean | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [data, setData] = useState<Data>(EMPTY);
  const [view, setView] = useState<View>('home');
  const [cancelId, setCancelId] = useState<string | null>(null);

  useEffect(() => { hasVault().then(setVault); }, []);
  const update = (d: Data) => { setData(d); session?.save(d); };
  const subs = useMemo(() => detect(data.txns), [data.txns]);
  const go = (v: View) => { setView(v); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const lock = session ? () => { setSession(null); setData(EMPTY); go('home'); } : undefined;

  // Key changes re-mount the screen so its entrance animation replays.
  const screen = view !== 'home' ? view : !session ? 'lock' : data.txns.length ? 'dash' : 'import';
  const cancelSub = subs.find((x) => x.id === cancelId);

  return (
    <div className="relative min-h-screen overflow-x-clip">
      <Mesh />
      <Header view={view} go={go} onLock={lock} />
      <main key={screen} className="relative mx-auto max-w-[1080px] px-4 pb-24 sm:px-6">
        {screen === 'research' ? <Research /> : vault === null ? null : screen === 'lock' ? (
          <Unlock exists={vault} onOpen={(s, d) => { setSession(s); setData(d); setVault(true); }} onReset={async () => { await wipeVault(); setVault(false); }} />
        ) : screen === 'import' ? (
          <Import onData={(txns) => update({ txns, status: {}, importedAt: new Date().toISOString() })} />
        ) : (
          <Dashboard subs={subs} status={data.status} onCancel={setCancelId}
            onStatus={(id, s) => update({ ...data, status: { ...data.status, [id]: s } })}
            onReimport={() => update(EMPTY)} />
        )}
      </main>
      <footer className="relative border-t border-hairline px-6 py-10 text-center text-[13px] text-mute">
        Found it runs entirely in your browser. Statements are encrypted on-device and never uploaded.
      </footer>
      {cancelSub && (
        <CancelFlow sub={cancelSub} onClose={() => setCancelId(null)}
          onDone={() => { update({ ...data, status: { ...data.status, [cancelSub.id]: 'cancelled' } }); setCancelId(null); }} />
      )}
    </div>
  );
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
      else { const s = await Session.create(pass); await s.save(EMPTY); onOpen(s, EMPTY); }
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

function Import({ onData }: { onData: (t: Txn[]) => void }) {
  const [err, setErr] = useState(''); const [drag, setDrag] = useState(false); const [busy, setBusy] = useState(false);
  const load = (text: string) => {
    setBusy(true);
    // Brief pause lets the "scanning" state register; parsing itself is instant.
    setTimeout(() => {
      try { const t = parseCSV(text); if (!t.length) throw new Error('No charges found in that file.'); onData(t); }
      catch (e) { setErr((e as Error).message); setBusy(false); }
    }, 600);
  };
  const file = (f?: File) => f && f.text().then(load);
  return (
    <section className="mx-auto max-w-3xl pt-12 md:pt-24">
      <h1 className="display-hero animate-rise">Bring in a statement. <span className="text-mute">We’ll find the rest.</span></h1>
      <p className="mt-4 animate-rise text-[16px] text-ink-2" style={stagger(2)}>Export a CSV from your bank. Three months or more gives the best results.</p>
      <label onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); file(e.dataTransfer.files[0]); }}
        style={stagger(3)}
        className={`mt-8 flex animate-rise cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed bg-canvas px-6 py-14 text-center shadow-1 transition-all duration-300 focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2 sm:py-20 ${drag ? 'scale-[1.01] border-primary bg-subdued/20 shadow-2' : 'border-hairline-input hover:border-primary hover:shadow-2'}`}>
        <input type="file" accept=".csv,text/csv" className="sr-only" aria-label="Choose a CSV statement" aria-describedby="csv-requirements" onChange={(e) => file(e.target.files?.[0])} />
        <span className={`grid size-12 place-items-center rounded-full bg-subdued/50 text-primary transition-transform duration-300 ${drag ? '-translate-y-1 scale-110' : ''}`}>
          {busy ? <span className="size-5 animate-spin rounded-full border-2 border-primary/30 border-t-primary" /> :
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M10 13V3m0 0L6 7m4-4l4 4M3 13v3a1 1 0 001 1h12a1 1 0 001-1v-3" /></svg>}
        </span>
        <span className="heading mt-4">{busy ? 'Scanning for patterns…' : drag ? 'Drop to import' : 'Drop a CSV, or click to choose'}</span>
        <span id="csv-requirements" className="mt-2 text-[13px] text-mute">Needs Date, Description and Amount (or Debit/Credit) columns.</span>
      </label>
      {err && <p key={err} className="mt-4 animate-rise text-[13px] text-ruby">{err}</p>}
      <div className="mt-6 flex animate-rise flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-4" style={stagger(4)}>
        <button className="btn-primary w-full sm:w-auto" disabled={busy} onClick={() => load(SAMPLE_CSV)}>Try a sample statement</button>
        <span className="text-[13px] text-mute">Parsed in your browser. Stored encrypted.</span>
      </div>
    </section>
  );
}

const TINTS = ['bg-subdued/60 text-primary-deep', 'bg-cream text-lemon', 'bg-ruby/10 text-ruby', 'bg-soft text-ink-2 ring-1 ring-hairline', 'bg-magenta/15 text-[#a3289b]'];
const Mono = ({ name, i }: { name: string; i: number }) => (
  <span className={`grid size-9 shrink-0 place-items-center rounded-full text-[14px] font-normal ${TINTS[i % TINTS.length]}`}>{name[0]}</span>
);

function Dashboard({ subs, status, onStatus, onCancel, onReimport }: {
  subs: Sub[]; status: Record<string, Status>; onStatus: (id: string, s: Status) => void; onCancel: (id: string) => void; onReimport: () => void;
}) {
  const active = subs.filter((s) => status[s.id] !== 'cancelled');
  const total = active.reduce((a, s) => a + s.monthly, 0);
  const saved = subs.filter((s) => status[s.id] === 'cancelled').reduce((a, s) => a + s.monthly, 0);
  const attention = active.filter((s) => status[s.id] !== 'keep' && (s.priceIncrease || s.likelyUnused));
  const shown = useCountUp(total);
  const [whole, cents] = money(shown).split('.');

  if (!subs.length) return (
    <section className="pt-24"><h1 className="display-hero animate-rise">No recurring charges found. <span className="text-mute">Try three months or more.</span></h1>
      <button className="btn-primary mt-8" onClick={onReimport}>Import another file</button></section>
  );
  return (
    <section className="pt-12 md:pt-24">
      {/* Focal point: the one number that matters */}
      <div className="grid gap-10 lg:grid-cols-[1fr_auto] lg:items-end">
        <div className="animate-rise">
          <p className="text-[15px] text-ink-2">You spend on subscriptions</p>
          <p className="figure-xl mt-3 text-ink">{whole}<span className="text-mute">.{cents}</span><span className="ml-2 align-baseline text-[20px] tracking-[-0.3px] text-mute md:text-[24px]">/ month</span></p>
          <p className="mt-5 text-[15px] text-ink-2">
            <span className="num text-ink">{money(total * 12)}</span> a year across {active.length} services
            {saved > 0 && <span key={saved} className="ml-3 inline-flex animate-rise items-center gap-1.5 text-primary"><span className="size-1.5 rounded-full bg-primary" />saving <span className="num">{money(saved * 12)}</span>/yr</span>}
          </p>
        </div>
        <button className="btn-ghost animate-rise self-start text-[14px] text-mute lg:self-end" style={stagger(1)} onClick={() => ask('Replace this statement?') && onReimport()}>Import new statement</button>
      </div>

      {/* Secondary: things that need a decision */}
      {attention.length > 0 && (
        <div className="mt-16 animate-rise md:mt-20" style={stagger(2)}>
          <h2 className="heading">Worth a look <span className="num ml-1 text-mute">{attention.length}</span></h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {attention.map((s, i) => (
              <div key={s.id} style={stagger(i + 3)} className="group flex animate-rise flex-col rounded-xl bg-canvas p-5 shadow-1 ring-1 ring-hairline transition-[box-shadow,transform] duration-300 hover:-translate-y-0.5 hover:shadow-2">
                <div className="flex items-center gap-3">
                  <Mono name={s.name} i={subs.indexOf(s)} />
                  <div className="min-w-0 flex-1"><p className="truncate font-normal">{s.name}</p>
                    <p className="num text-[13px] text-mute">{money(s.amount)} / {per[s.cadence]}</p></div>
                </div>
                <p className="mt-4 flex-1 text-[14px] leading-relaxed text-ink-2">
                  {s.priceIncrease
                    ? <>Went up from <span className="num">{money(s.previousAmount!)}</span> to <span className="num text-ink">{money(s.amount)}</span>. That’s <span className="num text-ink">{money((s.amount - s.previousAmount!) * 12 / (s.cadence === 'yearly' ? 12 : 1))}</span> more a year.</>
                    : <>{s.charges.length} identical charges and no other activity at this merchant. It might be forgotten.</>}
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
        <div className="flex items-baseline justify-between border-b border-hairline pb-4">
          <h2 className="heading">All subscriptions <span className="num ml-1 text-mute">{subs.length}</span></h2>
          <span className="hidden text-[13px] text-mute sm:inline">Sorted by monthly cost</span>
        </div>
        <ul>
          {subs.map((s, i) => { const st = status[s.id] ?? 'active'; const off = st === 'cancelled'; return (
            <li key={s.id} style={stagger(i + 5)}
              className="grid animate-rise grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-3 border-b border-hairline py-4 transition-colors duration-200 sm:-mx-3 sm:grid-cols-[auto_1fr_auto_auto] sm:gap-x-4 sm:rounded-lg sm:border-transparent sm:px-3 sm:hover:bg-soft">
              <span className={`transition-[opacity,filter] duration-300 ${off ? 'opacity-40 grayscale' : ''}`}><Mono name={s.name} i={i} /></span>
              <div className={`min-w-0 transition-opacity duration-300 ${off ? 'opacity-50' : ''}`}>
                <p className="truncate font-normal">{s.name}</p>
                <p className="truncate text-[13px] text-mute">
                  {off ? 'Cancelled' : st === 'keep' ? <>Keeping · next <span className="num">{fmtDate(s.nextDate)}</span></> : <><span className="capitalize">{s.cadence}</span> · next <span className="num">{fmtDate(s.nextDate)}</span></>}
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

function CancelFlow({ sub, onClose, onDone }: { sub: Sub; onClose: () => void; onDone: () => void }) {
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
  const q = encodeURIComponent(`how to cancel ${sub.name} subscription`);
  const steps: { t: string; b: ReactNode }[] = [
    { t: 'Check what you’ll lose', b: <>You’ve paid <span className="num font-normal">{money(sub.charges.reduce((a, c) => a + c.amount, 0))}</span> to {sub.name} over {sub.charges.length} charges. Cancelling saves <span className="num font-normal">{money(sub.monthly * 12)}</span> a year. Download anything you want to keep first.</> },
    { t: 'Cancel with the provider', b: <>Sign in to {sub.name}, open Account or Billing, and choose cancel. Decline retention offers unless you want them. <a className="text-primary hover:text-primary-deep" target="_blank" rel="noreferrer" href={`https://duckduckgo.com/?q=${q}`}>Find {sub.name}’s cancellation page →</a> If billed through an app store, cancel in its subscription settings.</> },
    { t: 'Confirm and watch', b: <>Save the confirmation email. Your next expected charge was around <span className="num font-normal">{fmtDate(sub.nextDate)}</span>. Check your statement after that date.</> },
  ];
  return (
    <div className={`fixed inset-0 z-30 flex items-end justify-center overscroll-contain bg-ink/35 sm:items-center sm:p-4 ${leaving ? 'animate-fade-out' : 'animate-fade'}`} onClick={() => close()}>
      <div role="dialog" aria-modal className={`max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-canvas p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2 ring-1 ring-hairline sm:rounded-xl sm:p-8 ${leaving ? 'animate-pop-out' : 'animate-pop'}`} onClick={(e) => e.stopPropagation()}>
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
            : <button className="btn-primary" onClick={() => close(onDone)}>Mark as cancelled</button>}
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
