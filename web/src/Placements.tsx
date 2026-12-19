import {useState} from 'react'
import {Check,ChevronRight,Eye,LockKeyhole,UserRoundMinus} from 'lucide-react'
import {clock,type PlacementOption,type Preview,type Slot} from './api'
import {Modal} from './Dialogs'

const count=(n:number,unit:string)=>n+' '+unit+(n===1?'':'s')
const label=(s:Slot)=>s.section+' '+s.subject+' · originally P'+s.period

// Compare the solver's best full timetable for each destination at this duration.
function explain(periods:PlacementOption[],chosen:PlacementOption,view:PlacementOption){
  const other=periods.filter(o=>!o.reason&&o.period!==chosen.period&&(view===chosen||o===view))
  if(!other.length)return 'Only P'+chosen.period+' works with the current rules.'
  const tie=other.find(o=>o.movedCells===chosen.movedCells&&o.displacement===chosen.displacement)
  if(tie)return 'P'+chosen.period+' and P'+tie.period+' tie on moves and steps. Lesson ID order breaks the tie.'
  const more=other.find(o=>o.movedCells!==chosen.movedCells)
  const farther=other.filter(o=>o.movedCells===chosen.movedCells).sort((a,b)=>b.displacement!-a.displacement!)[0]
  const savings=[]
  if(more)savings.push(count(more.movedCells!-chosen.movedCells!,'move')+' over P'+more.period)
  if(farther)savings.push(count(farther.displacement!-chosen.displacement!,'step')+' over P'+farther.period)
  return 'P'+chosen.period+' saves '+savings.join(' and ')+'.'
}

function blocked(reason:PlacementOption['reason'],original:Slot,atPeriod:Slot){
  switch(reason){
    case 'STAFF_AWAY': return <><UserRoundMinus/>Staff {original.teacher} away</>
    case 'FIXED_LESSON': return <><LockKeyhole/>{original.subject} fixed in P{original.period}</>
    case 'FIXED_PERIOD': return <><LockKeyhole/>Fixed {atPeriod.subject}</>
    default: return 'No valid timetable'
  }
}

export function Placements({plan:p,close}:{plan:Preview,close:()=>void}){
  const originals=p.baselines.compressedSlots
  const byId=(id:string)=>originals.find(s=>s.lessonId===id)!
  const [lesson,setLesson]=useState(p.placements[0].lessonId)
  const [inspect,setInspect]=useState<number|null>(null)
  const original=byId(lesson)
  const periods=p.placements.find(entry=>entry.lessonId===lesson)!.periods
  const repaired=p.slots.find(s=>s.lessonId===lesson)!
  const chosen=periods[repaired.period-1]
  const view=inspect===null?chosen:periods[inspect-1]
  const row=originals.filter(s=>s.section===original.section)
  return <Modal title="Why this repair?" close={close}>
    <div className="placements">
      <div className="placementScope">
        {p.placements.length===1?<strong>{label(original)}</strong>:
          <select aria-label="Affected lesson" value={lesson} onChange={e=>{setLesson(e.target.value);setInspect(null)}}>
            {p.placements.map(({lessonId})=><option key={lessonId} value={lessonId}>{label(byId(lessonId))}</option>)}
          </select>}
        <span>{p.periodMin} min periods</span>
      </div>
      <p>We minimise moved lessons across both classes, then steps. Moving one lesson by one period counts as one step.</p>
      <div role="group" aria-label="Inspect a period without changing the timetable">
        <div aria-hidden="true" className="placeRow placeHeader">
          <span>Period</span><span>Start</span><span>Moves</span><span>Steps</span><span>Compare</span>
        </div>
        {periods.map(option=>{
          const {period,reason,movedCells,displacement}=option
          const start=clock(row[period-1].startMin)
          const time=<><b>P{period}</b><span>{start}</span></>
          if(reason)return <div key={period} className="placeRow unavailable">
            {time}<span>{blocked(reason,original,row[period-1])}</span>
          </div>
          const inPlan=option===chosen, selected=option===view
          return <button key={period} className="placeRow" aria-pressed={selected}
            aria-label={'Period '+period+', '+start+', '+count(movedCells!,'move')+', '+count(displacement!,'step')+(inPlan?', chosen':'')}
            onClick={()=>setInspect(period)}>
            {time}<span>{movedCells}</span><span>{displacement}</span>
            <span className="placeStatus">
              {inPlan&&<span><Check/>Chosen</span>}
              {selected?<Eye/>:<ChevronRight/>}
            </span>
          </button>
        })}
      </div>
      <div className="placementDetail" role="status">
        <p><strong>Viewing P{view.period}</strong> · {explain(periods,chosen,view)}</p>
        <ul>{view.changes.map(c=><li key={c.lessonId}>
          <span>{c.section} {byId(c.lessonId).subject}</span>
          <b>P{c.fromPeriod} → P{c.toPeriod}</b>
        </li>)}</ul>
      </div>
    </div>
  </Modal>
}
