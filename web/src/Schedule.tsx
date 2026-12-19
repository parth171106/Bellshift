import {useLayoutEffect, useRef, useState} from 'react'
import {AlarmClock, ArrowLeftRight, ArrowRight, BookOpen, BusFront, Calculator, CheckCircle2, Clock3, Coffee, FlaskConical, GitCompareArrows,
  Globe2, Landmark, Languages, LockKeyhole, LockKeyholeOpen, Palette, Timer, TriangleAlert, Volleyball} from 'lucide-react'
import {clock, last, type Inputs,type Plan,type Slot,type Preview,type Recovery} from './api'
import {Placements} from './Placements'

type Mode='Original'|'Compressed'|'Repaired'
export type {Mode}
type Props={plan:Preview,onRules:()=>void,mode:Mode,inputs:Inputs,onMode:(m:Mode)=>void,onRecover:(choice:Recovery)=>void}
const minutes=(n:number)=>n+(n===1?' minute':' minutes')
const icons:Record<string,typeof Calculator>={Maths:Calculator,Hindi:Languages,English:BookOpen,Lab:FlaskConical,
  Art:Palette,History:Landmark,Geography:Globe2,PE:Volleyball}
const sequence=[0,1,2,-1,3,4,5,6]
const standard=(s:Slot)=>{const start=510+(s.period-1)*40+(s.period>3?20:0)
  return {...s,startMin:start,endMin:start+40}}

function Grid({slots,conflicts,changes}:{slots:Slot[],conflicts:string[],changes:Plan['changes']}){
  const sections=[slots[0].section,slots[7].section]
  const grid=useRef<HTMLDivElement>(null)
  const positions=useRef(new Map<string,DOMRect>())
  useLayoutEffect(()=>{
    const next=new Map<string,DOMRect>()
    grid.current?.querySelectorAll<HTMLElement>('[data-lesson]').forEach(node=>{
      const key=node.dataset.lesson!, prev=positions.current.get(key)
      node.getAnimations().forEach(a=>a.cancel())
      const rect=node.getBoundingClientRect()
      next.set(key,rect)
      if(prev && !matchMedia('(prefers-reduced-motion: reduce)').matches && (prev.x!==rect.x||prev.y!==rect.y)){
        const x=prev.x-rect.x, y=prev.y-rect.y
        node.animate([{transform:'translate('+x+'px,'+y+'px)',zIndex:4},
          {transform:'translate('+x/2+'px,'+(y/2+(x>0||y>0?22:-22))+'px) scale(1.035)',zIndex:4},
          {transform:'none',zIndex:4}],{duration:525,easing:'cubic-bezier(.22,.75,.22,1)'})
      }
    })
    positions.current=next
  },[slots])
  return <div className="grid" ref={grid} aria-label="Two section timetable">
    <div className="column sections"><div className="corner">Class</div>
      {sections.map(s=><strong key={s}>{s}</strong>)}</div>
    {sequence.map(i=>i===-1?
      <div key="break" className="break"><Coffee size={17}/><b>Break</b><span>20 min</span></div>:
      <div className="column" key={i}>
        <div className="period"><b>Period {i+1}</b><span>{clock(slots[i].startMin)} – {clock(slots[i].endMin)}</span></div>
        {sections.map((section,k)=>{
          const s=slots[i+k*7], Icon=Object.hasOwn(icons,s.subject)?icons[s.subject]:BookOpen, conflict=conflicts.includes(s.lessonId)
          const moved=changes.find(c=>c.lessonId===s.lessonId)
          return <div key={section} data-lesson={s.lessonId}
            aria-label={section+' '+s.subject+(conflict?' conflict':moved?' moved from period '+moved.fromPeriod:'')}
            title={section+' · '+s.subject+' · Staff '+s.teacher+' · '+clock(s.startMin)+' – '+clock(s.endMin)+' · '+(s.room==='Lab'?'Shared lab':'Room '+s.room)}
            className={'subject '+(Object.hasOwn(icons,s.subject)?s.subject:'Other')+(conflict?' conflict':'')+(moved?' moved':'')}>
            <Icon strokeWidth={1.9}/><span>{s.subject}</span>
            {conflict?<TriangleAlert className="badge" size={15}/>:s.locked?<LockKeyhole className="badge" size={13}/>:
              moved?<ArrowLeftRight className="badge" size={15}/>:null}
          </div>
        })}
      </div>)}
  </div>
}

export function Comparison({p,input}:{p:Preview,input:Inputs}){
  const b=p.baselines,cap=input.cutoffMin, start=input.startMin
  const rows=[
    {label:'Shift only',end:b.shiftEndMin,miss:b.shiftConflicts.length,moves:0,teaching:280},
    {label:'Shorten only',end:b.compressedSlots[6].endMin,miss:b.compressedConflicts.length,moves:0,teaching:7*b.compressedMin!},
    {label:'Repaired',end:last(p),miss:0,moves:p.changes.length,teaching:7*p.periodMin!}
  ]
  const scale=Math.max(cap,b.shiftEndMin)-start
  const percent=(n:number)=>(100*n/scale)+'%'
  return <section className="compare" aria-label="Compare timetable strategies">
    <div className="line"><h3>What changes?</h3><span>Dismissal limit {clock(cap)}</span></div>
    <div className="compRow labels"><span>Strategy</span><span>From {clock(start)}</span><span>Finish</span><span>Clashes¹</span><span>Moves</span></div>
    {rows.map(r=><div key={r.label} className={'compRow '+(r.label==='Repaired'?'chosen':'')}>
      <b>{r.label}</b><div className="track" title={r.teaching+' teaching minutes plus 20 minutes of break'}>
        <div className="fill" style={{width:percent(Math.min(r.end,cap)-start)}}/>
        {r.end>cap&&<div className="late" style={{width:percent(r.end-cap),left:percent(cap-start)}}/>}
        <i style={{left:percent(cap-start)}}/>
      </div>
      <span className={r.end>cap?'red':''}>{clock(r.end)}</span><span className={r.miss?'red':''}>{r.miss}</span><span>{r.moves}</span>
    </div>)}
    <p className="fine">{b.overrunMin?'Shifting runs '+minutes(b.overrunMin)+' late. ':''}Each class keeps {rows[2].teaching} of 280 teaching minutes. ¹Clashes count affected lessons.</p>
  </section>
}

function Alternatives({plan:p,inputs,onRecover,onRules}:Pick<Props,'plan'|'inputs'|'onRecover'|'onRules'>){
  const affected=p.baselines.compressedSlots.filter(s=>p.blockers.includes(s.lessonId))
  const choices=p.recovery
  return <section className="sheet card alternatives" aria-label="Timetable options">
    <div className="blocked" role="alert">
      <div className="reason"><AlarmClock/>
        <h2>{p.deficitMin?minutes(p.deficitMin)+' short':'No valid assignment'}</h2>
        <span>Publishing blocked</span>
      </div>
      <p>{p.deficitMin
        ? 'Seven 30-minute lessons and a 20-minute break need 230 minutes. Only '+(inputs.cutoffMin-inputs.startMin)+' minutes fit.'
        : affected.length
          ? affected.map(r=>r.section+' '+r.subject+' (P'+r.period+', staff '+r.teacher+')').join(' and ')+(affected.length===1?' is fixed during an absence':' are fixed during absences')+' even with 30-minute periods.'
          : 'The fixed lessons and staff availability leave no workable timetable.'}</p>
    </div>
    {choices.length>0?<div className="options">
      {choices.map(option=>{
        const {kind,startMin,endMin,cutoffMin,periodMin,movedCells,unlock}=option
        const earlier=kind==='earlier'
        const Icon=unlock?LockKeyholeOpen:earlier?BusFront:Clock3
        const label=unlock?'Keep both times':earlier?'Keep the '+clock(cutoffMin)+' bus':'Keep the '+clock(startMin)+' first bell'
        return <article key={kind}>
          <h3><Icon/>{label}</h3>
          <div className="optionTimes">
            <b>{clock(startMin)}</b><ArrowRight aria-label="to" size={17}/><b>{clock(endMin)}</b>
            <span>{periodMin} min periods · {movedCells} {movedCells===1?'move':'moves'}</span>
          </div>
          <p>{unlock?'Ask staff before moving '+unlock.section+' '+unlock.subject+' from period '+unlock.period+'.'
            :earlier?'Confirm an earlier opening with the school.':'Confirm a later departure with the bus operator.'}</p>
          <button className={option===choices[0]?'primary':'neutral'} onClick={()=>onRecover(option)}>
            {unlock?'Try unlocking '+unlock.section+' P'+unlock.period:earlier?'Try '+clock(startMin)+' first bell':'Try '+clock(cutoffMin)+' dismissal'}
          </button>
        </article>
      })}
    </div>:<p className="small">An earlier start, a later dismissal or unlocking one lesson won’t solve this on its own. Check times and staff availability together.</p>}
    {(!p.deficitMin||!choices.length)&&<button className="link" onClick={onRules}><LockKeyhole/>Edit availability &amp; locks</button>}
  </section>
}

export function Schedule(props:Props){
  const [explaining,explain]=useState(false)
  const {plan:p,mode,inputs,onMode}=props
  if(p.status!=='OK')return <Alternatives {...props}/>
  const base=p.baselines, fixed=mode==='Repaired', orig=mode==='Original'
  const canExplain=fixed&&p.placements.length>0
  const conflict=base.compressedConflicts
  const issueRows=base.compressedSlots.filter(s=>conflict.includes(s.lessonId))
  const explanations=[...new Set(issueRows.map(s=>{
    const w=p.source.away.find(w=>w.teacher===s.teacher&&w.startMin<s.endMin&&w.endMin>s.startMin)
    if(!w)return 'Staff '+s.teacher+' is booked in both classes in period '+s.period+'.'
    const next=base.compressedSlots.find(r=>r.teacher===s.teacher&&r.section!==s.section&&r.period===s.period+1)
    return 'Staff '+s.teacher+' is away '+clock(w.startMin)+'–'+clock(w.endMin)+'.'+(next?' Period '+next.period+' is taken by '+next.section+'.':'')
  }))]
  const diff=inputs.startMin-510
  const slots=fixed?p.slots:orig?base.compressedSlots.map(standard):base.compressedSlots
  return <section className="sheet card">
    <div className="sheet-head"><div className="heading"><h2>Class schedule</h2>
      <span className="duration">{orig?40:p.periodMin} min periods</span></div>
      <div className="switch" aria-label="Compare schedules">
        {(['Original','Compressed','Repaired'] as Mode[]).map(m=>
          <button key={m} className={m===mode?'active':''} aria-pressed={mode===m} onClick={()=>onMode(m)}>{m}</button>)}
      </div>
    </div>
      <Grid slots={slots} conflicts={mode==='Compressed'?conflict:[]} changes={fixed?p.changes:[]}/>
      <div className="legend"><span><LockKeyhole/> Fixed lesson</span>
        {fixed?<span><ArrowLeftRight/> Moved lesson</span>:mode==='Compressed' && conflict.length>0?<span className="red"><TriangleAlert/> Staff conflict</span>:null}
        <span className="end"><Timer/>{clock(slots[0].startMin)} – {clock(slots[6].endMin)} IST</span>
      </div>
      <div aria-live="polite">
        {orig?<div className="callout caution"><AlarmClock/><div><b>The usual first bell is too early</b>
          <p>Moving every bell by {diff} minutes would end school at {clock(base.shiftEndMin)}{base.overrunMin?', '+minutes(base.overrunMin)+' past dismissal.':'.'}</p></div></div>:
        !fixed && issueRows.length>0?<div className="callout warning"><TriangleAlert/><div>
          <b>{issueRows.length} affected lesson{issueRows.length===1?'':'s'} · {issueRows.slice(0,4).map(s=>s.section+' '+s.subject+' P'+s.period).join(', ')}{issueRows.length>4?' and others':''}</b>
          <p>{explanations.slice(0,2).join(' ')} Repair the timetable to find the fewest moves.</p>
        </div></div>:<div className="callout success repairResult"><CheckCircle2/><div>
          <b>{fixed?p.changes.length+' lessons moved · 0 conflicts':'No staff conflicts'} · All 14 lessons retained</b>
          <p>{fixed && p.changes.length>0?p.changes.map(c=>c.section+' '+p.slots.find(s=>s.lessonId===c.lessonId)?.subject+' P'+c.fromPeriod+' → P'+c.toPeriod).join(' · ')+'. ':''}
          Both lab blocks stay fixed. School ends at {clock(last(p))}.</p>
        </div>
          {canExplain&&<button className="neutral whyRepair" aria-haspopup="dialog" onClick={()=>explain(true)}><GitCompareArrows/>Why this repair?</button>}
        </div>}
      </div>
      <Comparison p={p} input={inputs}/>
      {canExplain&&explaining&&<Placements plan={p} close={()=>explain(false)}/>}
  </section>
}
