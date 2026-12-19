import {useEffect, useRef, useState, type ReactNode} from 'react'
import {createRoot} from 'react-dom/client'
import {ArrowUpRight, BusFront, CalendarDays, Check, CheckCircle2, ChevronDown, CircleAlert, Clock3, Copy,
 ExternalLink, FileText, LayoutGrid, LoaderCircle, MapPin, Printer, RefreshCw, RotateCcw,
  Send, ShieldCheck, Snowflake, UserRound, WandSparkles, X, SlidersHorizontal,FileSpreadsheet,LockKeyhole} from 'lucide-react'
import {ApiError,offlineDemo,homeURL,blocks,clock,datestr,initial,last,noticeURL,orderURL,publish,request,
 type Day,type Inputs,type Preview} from './api'
import {ImportSheet,RuleEditor} from './Rules'
import {Campus} from './Campus'
import {Schedule,type Mode} from './Schedule'
import './style.css'

const family=offlineDemo?new URLSearchParams(location.search).has('notice'):location.pathname==='/notice'
const equal=(a:Inputs,b?:Inputs)=>a.startMin===b?.startMin&&a.cutoffMin===b.cutoffMin&&a.block===b.block
  &&JSON.stringify(a.lessons)===JSON.stringify(b.lessons)&&JSON.stringify(a.away??[])===JSON.stringify(b.away??[])

function Top({version}:{version:number}){
  return <header><div className="wrap bar">
    <a className="brand" href={homeURL}><img src={document.querySelector<HTMLLinkElement>("link[rel=icon]")!.href} alt=""/>BellShift</a>
    <nav>
      <a href={homeURL} className={!family?'selected':''} aria-current={!family?'page':undefined}><LayoutGrid/>Planner</a>
      <a href={noticeURL(version)} className={family?'selected':''} aria-current={family?'page':undefined}><FileText/>Family notice</a>
    </nav>
    <div className="profile"><span className="demo">{offlineDemo?'Offline preview':'Demo school'}</span>
      <span className="avatar" title={family?'Family view':'Coordinator view'}>{family?<UserRound size={18}/>:'PK'}</span>
    </div>
  </div></header>
}

function Banner(){
  return <div className="banner">
    <Campus/>
    <div className="intro">
      <div className="eyebrow"><Snowflake/> Cold wave advisory <i/> <a href={orderURL} target="_blank" rel="noreferrer">View order <ArrowUpRight/></a></div>
      <h1>Winter timetable</h1>
      <div className="date"><span><CalendarDays/>{datestr}</span><span><MapPin/>Lucknow, IN</span></div>
    </div>
  </div>
}

function Modal({title,children,close}:{title:string,children:ReactNode,close:()=>void}){
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{const dialog=ref.current!;dialog.showModal();return()=>dialog.close()},[])
  return <dialog ref={ref} aria-label={title} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===ref.current) close()}}>
    <div className="modal"><div className="line"><h2>{title}</h2><button className="icon" aria-label="Close" onClick={close}><X/></button></div>
      {children}
    </div>
  </dialog>
}

function CopyLink({version}:{version:number}){
  const [done,set]=useState(false),[manual,show]=useState(false)
  const url=new URL(noticeURL(version),location.href).href
  return <><button className="neutral" onClick={async()=>{
    try{await navigator.clipboard.writeText(url);set(true);setTimeout(()=>set(false),2200)}
    catch{show(true)}
  }}>{done?<Check/>:<Copy/>}{done?'Copied':'Copy link'}</button>
  {manual&&<input readOnly value={url} onFocus={e=>e.target.select()} aria-label="Notice link"/>}</>
}

function Select({label,Icon,children,value,change}:{label:string,Icon:typeof Clock3,children:ReactNode,value:string|number,change:(v:string)=>void}){
  return <label className="control"><Icon/><span className="field"><span>{label}</span>
    <select value={value} onChange={e=>change(e.target.value)} aria-label={label}>{children}</select></span>
    <ChevronDown className="chevron"/></label>
}

function Evidence({p,day,inputs,close}:{p:Preview,day:Day,inputs:Inputs,close:()=>void}){
  const {stats,baselines,authorization}=p
  const [probe,setProbe]=useState('')
  async function asReader(){
    setProbe('Checking…')
    try{
      await request('publish',{input:inputs,expectedVersion:day.version,requestId:crypto.randomUUID()})
      setProbe('Unexpected success. Check the policy immediately.')
    }catch(e){
      const denied=e instanceof ApiError && e.status===403 && e.detail.receipt?.decision==='Deny'
      setProbe(denied?'HTTP 403 · Cedar denied the reader. Nothing was saved.':'Could not confirm a policy decision. Try again.')
    }
  }
  return <Modal title="How the repair works" close={close}>
    <p className="small">Without shortening lessons, the shifted day ends at {clock(baselines.shiftEndMin)}{baselines.overrunMin?', '+baselines.overrunMin+' min past the latest allowed finish.':', within the dismissal limit.'}</p>
    <div className="metrics">
      <div><b>{stats.checkedPairs.toLocaleString('en-IN')}</b>Pairs checked</div>
      <div><b>{stats.validPairs.toLocaleString('en-IN')}</b>Valid pairs</div>
      <div><b>{stats.solveMs.toFixed(1)} ms</b>Solver time</div>
    </div>
    <p className="small">We try 40, 35 and 30 minutes in that order. Each class has up to 120 arrangements. We filter out staff absences, reject shared teacher clashes, then minimise moved lessons and total period displacement. {!offlineDemo&&'A separate checker validates the result.'}</p>
    {p.attempts.map(a=><div key={a.periodMin} className="case"><span>{a.periodMin} minutes · {a.checkedPairs.toLocaleString('en-IN')} pairs</span><b>{a.feasible?'Selected':'No match'}</b></div>)}
    <h3><ShieldCheck/> AWS open source · Cedar</h3>
    <p className="small">{offlineDemo?'This rehearsal solves in your browser. Run the Python app to execute the Cedar policy and save a verified revision.': 'Policy tests run by the server for this preview. The real publish request is checked again before an atomic write to '+day.storage+'.'}</p>
    {authorization.cases.map((c,i)=><div className="case" key={i}><span>{['Coordinator · this preview','Family reader','Stale version','Unverified schedule'][i]}</span><b className={c.decision.toLowerCase()}>{c.decision}</b></div>)}
    <details><summary>Inspect the Cedar policy</summary><pre>{authorization.policy}</pre></details>
    {!offlineDemo&&<><button className="neutral" onClick={asReader} disabled={probe==='Checking…'}>Test a publish request as a reader</button>
      {probe&&<p className="probe" role="status">{probe}</p>}</>}
    <p className="fine">Order of 17 Dec 2026 · Classes start after 09:30. All school data, staff windows and bus deadlines are fictional.</p>
  </Modal>
}

function Planner({day,onDay}:{day:Day,onDay:(d:Day)=>void}){
  const [inputs,setInputs]=useState(day.published?.input||initial)
  const [mode,setMode]=useState<Mode>(day.published?'Repaired':'Compressed')
  const [p,setPlan]=useState<Preview|null>(null),[failed,fail]=useState(false),[retry,setRetry]=useState(0)
  const [panel,open]=useState<'review'|'sent'|'proof'|'stale'|'clock'|'import'|'rules'|null>(null)
  const [busy,setBusy]=useState(false),[password,setPassword]=useState(''),[message,say]=useState('')
  const intent=useRef('')
  useEffect(()=>{
    let active=true
    fail(false)
    request<Preview>('preview',inputs).then(result=>{if(active)setPlan(result)}).catch(()=>{if(active)fail(true)})
    return ()=>{active=false}
  },[inputs,retry])
  const update=(patch:Partial<Inputs>)=>{
    setInputs({...inputs,...patch});setMode('Compressed');setPlan(null);intent.current='';say('')
  }
  const published=equal(inputs,day.published?.input)
  const names=[...new Set((p?.source.lessons||[]).map(r=>r.section))]
  const apply=(patch:Partial<Inputs>)=>{update(patch);open(null)}
  const staff=p?.source.away||[]
  const fixed=mode==='Repaired', possible=p?.status==='OK'
  const mainAction=()=>{
    if(!fixed){setMode('Repaired');return}
    say('');open(published?'sent':'review')
  }
  const send=async()=>{
    if(busy)return
    setBusy(true);say('')
    try{
      intent.current ||= crypto.randomUUID()
      const saved=await publish(day,inputs,intent.current,password)
      setPassword('');onDay(saved);open('sent');intent.current=''
    }catch(e){
      if(e instanceof ApiError&&e.status===409&&e.detail.day){
        onDay(e.detail.day);open('stale');intent.current=''
      }else if(e instanceof ApiError&&e.status===403) say('Access denied. Check your coordinator key.')
      else if(e instanceof ApiError&&e.status===422) say('The server could not verify this schedule. Change the constraints.')
      else say('No confirmation received. Retry this request safely or check the family notice.')
    }finally{setBusy(false)}
  }
  const close=()=>{if(!busy){open(null);setPassword('')}}
  return <main className="wrap">
    <Banner/>
    <section className="card controls" aria-label="School constraints">
      <Select Icon={Clock3} label="First bell" value={inputs.startMin} change={v=>update({startMin:+v})}>
        {Array.from(new Set([580,590,600,inputs.startMin])).sort((a,b)=>a-b).map(n=><option value={n} key={n}>{clock(n)}</option>)}
      </Select>
      <Select Icon={BusFront} label="Latest dismissal" value={inputs.cutoffMin} change={v=>update({cutoffMin:+v})}>
        {Array.from(new Set([810,830,845,880,inputs.cutoffMin])).sort((a,b)=>a-b).map(n=><option value={n} key={n}>{clock(n)}</option>)}
      </Select>
      {inputs.lessons?<button className="control staffEdit" disabled={!p} onClick={()=>open('rules')}><UserRound/><span className="field"><span>Teacher availability</span>
        <b>{!staff.length?'All available':staff.length>1?staff.length+' absences':staff[0].teacher+' · '+clock(staff[0].startMin)+' – '+clock(staff[0].endMin)}</b>
      </span><ChevronDown className="chevron"/></button>:<Select Icon={UserRound} label="Maths teacher away" value={inputs.block} change={v=>update({block:v as Inputs['block']})}>
        {Object.entries(blocks).map(([k,v])=><option key={k} value={k}>{v}</option>)}
      </Select>}
      <button className="primary mainAction" disabled={!possible||busy} onClick={mainAction}>
        {!p?<><LoaderCircle className="spin"/>Checking</>:!possible?<><CircleAlert/>Cannot publish</>:!fixed?<><WandSparkles/>Repair timetable</>:
         published?<><CheckCircle2/>View publication</>:<><Send/>Review &amp; publish</>}
      </button>
    </section>
    <div className="tools">
      <button className="link" disabled={!p} onClick={()=>open('import')}><FileSpreadsheet/>Import CSV</button>
      <button className="link" disabled={!p} onClick={()=>open('rules')}><LockKeyhole/>Availability &amp; locks</button>
      <button className="link" onClick={()=>open('clock')}><SlidersHorizontal/>Custom times</button>
      <button className="link" onClick={()=>update({...initial,lessons:undefined,away:undefined})}><RotateCcw/>Restore sample</button>
    </div>
    {p?<Schedule plan={p} onRules={()=>open('rules')} mode={mode} inputs={inputs} onMode={setMode} onExtend={cutoffMin=>update({cutoffMin})}/>:
      <div className="card waiting" role="status">{failed?<>Could not load the preview.<button className="neutral" onClick={()=>setRetry(retry+1)}>Retry</button></>:<><LoaderCircle className="spin"/> Checking the school day…</>}</div>}
    <div className="below">
      <button className="link" disabled={!p} onClick={()=>open('proof')}><ShieldCheck/>Cedar policy &amp; solver details</button>
      <span>{day.version?'Published v'+day.version:'No notice published'} · {offlineDemo?'Browser rehearsal':day.local?'Local demo':day.storage}</span>
    </div>
    <footer>Sample school · The Lucknow order sets a start after 09:30. Lesson lengths and staff availability are illustrative.</footer>
    {panel==='import'&&p&&<Modal title="Import a timetable" close={close}><ImportSheet source={p.source} apply={apply} cancel={close}/></Modal>}
    {panel==='rules'&&p&&<Modal title="Availability & locks" close={close}><RuleEditor source={p.source} apply={apply} cancel={close}/></Modal>}
    {panel==='clock'&&<Modal title="Set exact school times" close={close}>
      <p className="small">The order requires a first bell after 09:30. Adjust the day to fit a bus route or a staff meeting.</p>
      <form className="custom" onSubmit={e=>{
        e.preventDefault()
        const form=new FormData(e.currentTarget)
        const minutes=(k:string)=>{const [h,m]=String(form.get(k)).split(':').map(Number);return h*60+m}
        update({startMin:minutes('first'),cutoffMin:minutes('end')});close()
      }}>
        <label>First bell · 09:31 to 10:30<input type="time" name="first" required min="09:31" max="10:30" defaultValue={clock(inputs.startMin)}/></label>
        <label>Latest dismissal · 13:00 to 15:30<input type="time" name="end" required min="13:00" max="15:30" defaultValue={clock(inputs.cutoffMin)}/></label>
        <button className="primary" type="submit">Check this school day</button>
      </form></Modal>}
    {panel==='proof' && p&&<Evidence p={p} day={day} inputs={inputs} close={close}/>}
    {panel==='review' && p&&<Modal title="Review family notice" close={close}>
      <p className="small">{datestr} · {names.join(' & ')} · Version {day.version+1}</p>
      {inputs.lessons&&<p className="fine">The saved demo includes subject labels, staff codes and availability. Use fictional details only.</p>}
      <div className="metrics"><div><b>{clock(inputs.startMin)}</b>First bell</div><div><b>{clock(last(p))}</b>Dismissal</div><div><b>{p.periodMin} min</b>Each period</div></div>
      <p className="small">{p.changes.length} lessons moved. Each class keeps seven lessons, a 20-minute break and {7*p.periodMin!} teaching minutes ({280-7*p.periodMin!} fewer than usual).</p>
      <div className="callout success"><ShieldCheck/><div><b>{offlineDemo?'Rehearsal draft':'Schedule verified'}</b><p>{offlineDemo?'Simulated save in your browser. Use the Python app for live Cedar checks.':day.local?'Cedar will check the revision. '+'This demo saves on this computer only.':'Cedar checks your role before replacing the public demo notice.'}</p></div></div>
      {!day.local&&<label className="secret">Coordinator key<input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="off"/></label>}
      {message&&<p role="alert" className="red">{message}</p>}
      <div className="actions"><button disabled={busy} className="neutral" onClick={close}>Cancel</button>
        <button className="primary" onClick={send} disabled={busy||(!day.local&&!password)}>{busy?<LoaderCircle className="spin"/>:<Send/>}{busy?'Saving…':'Publish notice'}</button></div>
    </Modal>}
    {panel==='sent'&&<Modal title={'Notice published · v'+day.version} close={close}>
      <div className="callout success"><CheckCircle2/><div><b>{offlineDemo?'Simulated publication':'Cedar · '+day.receipt?.decision}</b><p>Saved revision {day.version} in {day.storage}.</p></div></div>
      <p className="small">Families opening an older link see the latest timetable. {offlineDemo?'Only this browser can access the rehearsal.':day.local?'The link works on this computer while the demo server runs.':''} No messages were sent.</p>
      <div className="actions"><CopyLink version={day.version}/><a className="primary" href={noticeURL(day.version)} target="_blank" rel="noreferrer">Open notice <ExternalLink/></a></div>
    </Modal>}
    {panel==='stale'&&<Modal title="A newer notice exists" close={close}>
      <div className="callout warning"><CircleAlert/><div><b>Update blocked · v{day.version} is live</b>
        <p>Your draft was not published. The current day starts at {clock(day.published!.input.startMin)} and ends at {clock(last(day.published!.schedule))}.</p></div></div>
      <div className="actions"><button className="neutral" onClick={()=>{update({lessons:undefined,away:undefined,...day.published!.input});setMode('Repaired');close()}}>Load latest</button>
        <button className="primary" onClick={()=>{close();setMode('Compressed')}}>Review my draft</button></div>
    </Modal>}
  </main>
}

const hindiNames:Record<string,string>={Physics:'भौतिकी',Civics:'नागरिक शास्त्र',Biology:'जीवविज्ञान',Science:'विज्ञान',Chemistry:'रसायन विज्ञान',Maths:'गणित',Art:'कला',English:'अंग्रेज़ी',Hindi:'हिन्दी',History:'इतिहास',Lab:'प्रयोगशाला',Geography:'भूगोल',PE:'शारीरिक शिक्षा'}
function Notice({day,refresh,offline}:{day:Day,refresh:()=>void,offline:boolean}){
  const queryVersion=Number(new URLSearchParams(location.search).get('v')||0)
  const [selected,choose]=useState('')
  const [hi,hindi]=useState(false)
  const plan=day.published?.schedule
  const sections=[...new Set((plan?.slots??[]).map(r=>r.section))]
  const section=sections.includes(selected)?selected:sections[0]
  const rows=plan?.slots.filter(r=>r.section===section)
  return <main className="wrap family">
    <div className="card paper" lang={hi?'hi':'en'}>
      <div className="line"><div className="eyebrow"><Snowflake/>{hi?'शीतकालीन समय':'Winter school day'}</div>
        <button className="link" onClick={refresh}><RefreshCw/>{hi?'अपडेट करें':'Refresh'}</button></div>
      <div className="line"><h1>{hi?'अभिभावक सूचना':'Family notice'}</h1><button className="link lang" onClick={()=>hindi(!hi)}>{hi?'English':'हिन्दी'}</button></div>
      <p className="small">{hi?'शुक्रवार, 18 दिसंबर 2026 · लखनऊ · भारतीय समय':datestr+' · Lucknow · IST'}</p>
      {offline&&<div className="callout warning" role="alert">
        {plan ? (hi?'कनेक्शन नहीं है। यह सूचना पुरानी हो सकती है।':'Offline. The saved notice may be out of date.')
              : (hi?'कनेक्शन नहीं है। नई सूचना देखने के लिए फिर से जुड़ें।':'Offline. Reconnect to check for a notice.')}
      </div>}
      {!offline&&queryVersion>day.version&&<div className="callout warning" role="alert">{hi?'लिंक का संस्करण उपलब्ध नहीं है। विद्यालय से समय की पुष्टि करें।':'The linked version is unavailable. Confirm the times with the school.'}</div>}
      {!offline&&queryVersion>0&&day.version>queryVersion&&<div className="callout caution" role="status">{hi?'पुरानी सूचना बदल गई है। नवीनतम संस्करण '+day.version+' दिखाया गया है।':'Version '+queryVersion+' has been replaced. Showing the latest notice, v'+day.version+'.'}</div>}
      {!offline&&!plan&&<div className="empty"><FileText/><h2>{hi?'अभी कोई सूचना नहीं है':'No notice published yet'}</h2><p>{hi?'स्वीकृति के बाद नया समय यहाँ दिखेगा।':"The school's revised times will appear here after approval."}</p></div>}
      {plan&&rows&&<>
        <div className="metrics"><div><b>{clock(rows[0].startMin)}</b>{hi?'पहली घंटी':'First bell'}</div><div><b>{clock(rows[6].endMin)}</b>{hi?'छुट्टी':'Dismissal'}</div><div><b>{plan.periodMin} {hi?'मिनट':'min'}</b>{hi?'प्रति पीरियड':'Lessons'}</div></div>
        <div className="line"><h3>{hi?'कक्षा':'Class'} {section}</h3><div className="switch">{sections.map(s=><button key={s} className={section===s?'active':''} aria-pressed={section===s} onClick={()=>choose(s)}>{s}</button>)}</div></div>
        {rows.map((r,i)=><div key={r.lessonId}>
          {i===3&&<div className="notice-row recess"><span>{hi?'अवकाश':'Break'}</span><span>{clock(r.startMin-20)} – {clock(r.startMin)}</span></div>}
          <div className="notice-row"><span><small>{r.period}</small>{hi&&Object.hasOwn(hindiNames,r.subject)?hindiNames[r.subject]:r.subject}</span><span>{clock(r.startMin)} – {clock(r.endMin)}</span></div>
        </div>)}
        <p className="fine">{hi?'संस्करण':'Version'} {day.version} · {hi?'प्रकाशित':'Published'} {new Date(day.publishedAt!).toLocaleString(hi?'hi-IN':'en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})} IST · {hi?'काल्पनिक विद्यालय':'Synthetic school data'}</p>
        <div className="actions"><CopyLink version={day.version}/><button className="primary" onClick={()=>window.print()}><Printer/>{hi?'प्रिंट / PDF':'Print / PDF'}</button></div>
      </>}
    </div>
  </main>
}

function App(){
  const [day,setDay]=useState<Day|null>(null),[offline,setOffline]=useState(false)
  const latest=useRef(0)
  async function refresh(){
    const seq=++latest.current
    try{
      const current=await request<Day>('day')
      if(seq===latest.current){setDay(current);setOffline(false)}
    }catch{if(seq===latest.current)setOffline(true)}
  }
  useEffect(()=>{
    refresh()
    if(!family)return
    document.title='Family notice · BellShift'
    const id=setInterval(()=>{if(!document.hidden)refresh()},15000)
    window.addEventListener('focus',refresh)
    return ()=>{clearInterval(id);window.removeEventListener('focus',refresh)}
  },[])
  return <><Top version={day?.version||0}/>{offlineDemo&&<div className="previewNote">Interactive rehearsal · Schedules solve in your browser. Publishing is simulated. Run Python for live Cedar checks.</div>}
    {!day?<main className="wrap waiting">{offline?<>Cannot reach the school server.<button className="neutral" onClick={refresh}>Try again</button></>:<LoaderCircle className="spin"/>}</main>:
    family?<Notice day={day} refresh={refresh} offline={offline}/>:<Planner day={day} onDay={setDay}/>}</>
}
createRoot(document.getElementById('root')!).render(<App/>)
