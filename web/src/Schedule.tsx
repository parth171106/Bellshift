import {useLayoutEffect, useRef} from 'react'
import {AlarmClock, ArrowLeftRight, BookOpen, Calculator, CheckCircle2, Coffee, FlaskConical,
  Globe2, Landmark, Languages, LockKeyhole, Palette, Timer, TriangleAlert, Volleyball} from 'lucide-react'
import {clock, blocks, sections, last, type Inputs,type Plan,type Slot} from './api'

type Mode='Original'|'Compressed'|'Repaired'
export type {Mode}
type Props={plan:Plan,mode:Mode,inputs:Inputs,onMode:(m:Mode)=>void,onExtend:()=>void}
const icons:Record<string,typeof Calculator>={Maths:Calculator,Hindi:Languages,English:BookOpen,Lab:FlaskConical,
  Art:Palette,History:Landmark,Geography:Globe2,PE:Volleyball}
const sequence=[0,1,2,-1,3,4,5,6]
const standard=(s:Slot)=>{const start=510+(s.period-1)*40+(s.period>3?20:0)
  return {...s,startMin:start,endMin:start+40}}

function Grid({slots,conflicts,changes}:{slots:Slot[],conflicts:string[],changes:Plan['changes']}){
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
          const s=slots[i+k*7], Icon=icons[s.subject], conflict=conflicts.includes(s.lessonId)
          const moved=changes.find(c=>c.lessonId===s.lessonId)
          return <div key={section} data-lesson={s.lessonId}
            aria-label={section+' '+s.subject+(conflict?' conflict':moved?' moved from period '+moved.fromPeriod:'')}
            title={section+' · '+s.subject+' · '+clock(s.startMin)+' – '+clock(s.endMin)+' · '+(s.room==='Lab'?'Shared lab':'Room '+s.room)}
            className={'subject '+s.subject+(conflict?' conflict':'')+(moved?' moved':'')}>
            <Icon strokeWidth={1.9}/><span>{s.subject}</span>
            {conflict?<TriangleAlert className="badge" size={15}/>:s.subject==='Lab'?<LockKeyhole className="badge" size={13}/>:
              moved?<ArrowLeftRight className="badge" size={15}/>:null}
          </div>
        })}
      </div>)}
  </div>
}

export function Schedule({plan:p,mode,inputs,onMode,onExtend}:Props){
  const base=p.baselines, fixed=mode==='Repaired', orig=mode==='Original'
  const conflict=base.compressedConflicts
  const issueRows=base.compressedSlots.filter(s=>conflict.includes(s.lessonId))
  const enough=p.status==='OK'
  const diff=inputs.startMin-510
  const slots=fixed?p.slots:orig?base.compressedSlots.map(standard):base.compressedSlots
  return <section className="sheet card">
    <div className="sheet-head"><div className="heading"><h2>Class schedule</h2>
      {enough && <span className="duration">{orig?40:p.periodMin} min periods</span>}</div>
      {enough && <div className="switch" aria-label="Compare schedules">
        {(['Original','Compressed','Repaired'] as Mode[]).map(m=>
          <button key={m} className={m===mode?'active':''} aria-pressed={mode===m} onClick={()=>onMode(m)}>{m}</button>)}
      </div>}
    </div>
    {!enough?<div className="impossible" role="alert"><div className="big-icon"><AlarmClock/></div>
      <h2>{p.deficitMin?p.deficitMin+' minutes short':'No valid assignment'}</h2>
      <p>Seven 30-minute lessons and a 20-minute break need 230 minutes. The selected day has {inputs.cutoffMin-inputs.startMin} minutes. Publishing is blocked.</p>
      <button className="primary" onClick={onExtend}>Try {clock(Math.max(830,inputs.startMin+230))} dismissal</button>
    </div>:<>
      <Grid slots={slots} conflicts={mode==='Compressed'?conflict:[]} changes={fixed?p.changes:[]}/>
      <div className="legend"><span><LockKeyhole/> Fixed lab</span>
        {fixed?<span><ArrowLeftRight/> Moved lesson</span>:mode==='Compressed' && conflict.length>0?<span className="red"><TriangleAlert/> Staff conflict</span>:null}
        <span className="end"><Timer/>{clock(slots[0].startMin)} – {clock(slots[6].endMin)} IST</span>
      </div>
      <div aria-live="polite">
        {orig?<div className="callout caution"><AlarmClock/><div><b>The usual first bell is too early</b>
          <p>Moving every bell by {diff} minutes would end school at {clock(base.shiftEndMin)}{base.overrunMin?', '+base.overrunMin+' minutes past dismissal.':'.'}</p></div></div>:
        !fixed && issueRows.length>0?<div className="callout warning"><TriangleAlert/><div>
          <b>{issueRows.length} staff conflict{issueRows.length!==1?'s':''} · {issueRows.map(s=>s.section+' Maths, period '+s.period).join(' and ')}</b>
          <p>The shared Maths teacher is unavailable from {blocks[inputs.block].replace(' – ',' to ')}.{inputs.block==='M1' && inputs.startMin===580 && p.periodMin===30?' Period 2 is taken by 9B.':''} Repair the timetable to find the fewest moves.</p>
        </div></div>:<div className="callout success"><CheckCircle2/><div>
          <b>{fixed?p.changes.length+' lessons moved · 0 conflicts':'No staff conflicts'} · All 14 lessons retained</b>
          <p>{fixed && p.changes.length>0?p.changes.map(c=>c.section+' '+p.slots.find(s=>s.lessonId===c.lessonId)?.subject+' P'+c.fromPeriod+' → P'+c.toPeriod).join(' · ')+'. ':''}
          Both lab blocks stay fixed. School ends at {clock(last(p))}.</p>
        </div></div>}
      </div>
    </>}
  </section>
}
