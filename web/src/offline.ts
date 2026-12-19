/** Only the self-contained rehearsal uses this independent, in-browser solver.
 * It has no authorisation authority. The server never accepts its result.
 */
import type {Absence,Inputs,Lesson,PlacementOption,Preview,Recovery,Slot} from './api'

const header='section,period,subject,teacher,locked'
export function parseLocal(csv:string):Lesson[]{
  if(new TextEncoder().encode(csv).length>3000)throw Error('Choose a UTF-8 CSV of at most 3,000 bytes.')
  const lines=csv.replace(/^\uFEFF/,'').split(/\r\n|\r|\n/).filter(line=>line.length)
  const cells=(line:string)=>line.split(',').map(v=>v.trim().replace(/^"([^"]*)"$/,'$1').trim())
  if(!lines.length||cells(lines.shift()!).join(',').toLowerCase()!==header)throw Error('Use the header '+header+'.')
  if(lines.length!==14)throw Error('Use exactly seven periods for each of two classes.')
  const rows=lines.map((line,index)=>{
    const values=cells(line), [s,p,name,t,f]=values
    if(values.length!==5||!s||!/^[a-zA-Z0-9]{1,6}$/.test(s)||!/^[1-7]$/.test(p)
      ||!/^[A-Za-z][A-Za-z0-9 &.-]{0,19}$/.test(name)||(name.toLowerCase()==='lab'&&name!=='Lab')
      ||!/^[a-zA-Z][a-zA-Z0-9]{0,7}$/.test(t)||!/^(true|false|1|0)$/i.test(f))throw Error('Check the five fields in row '+(index+2)+'.')
    return {section:s.toUpperCase(),period:+p,subject:name,teacher:t.toUpperCase(),locked:/^(true|1)$/i.test(f)}
  })
  const names=[...new Set(rows.map(r=>r.section))],labs=new Set<number>()
  if(names.length!==2)throw Error('Use exactly two class codes.')
  return names.flatMap(name=>{
    const group=rows.filter(r=>r.section===name).sort((a,b)=>a.period-b.period)
    if(group.length!==7||group.some((r,i)=>r.period!==i+1))throw Error(name+' needs one row for each period, 1 to 7.')
    const fixed=group.filter(r=>r.subject==='Lab')
    if(fixed.length!==2||fixed[1].period!==fixed[0].period+1||fixed[0].period===3||fixed.some(r=>!r.locked))
      throw Error(name+' needs two consecutive locked Lab periods without a break between them.')
    for(const lab of fixed){
      if(labs.has(lab.period))throw Error('Both classes use the shared lab in period '+lab.period+'.')
      labs.add(lab.period)
    }
    return group
  })
}

function candidates(rows:Lesson[],absent:Set<string>[]){
  const options:{order:number[],moved:number,cost:number,staff:string[]}[]=[]
  const used=new Set<number>(), order:number[]=[]
  function assign(i:number,moved:number,cost:number){
    if(i===7){
      options.push({order:[...order],moved,cost,staff:order.map(n=>rows[n].teacher)})
      return
    }
    for(let j=0;j<7;j++){
      if(used.has(j)||(i!==j&&(rows[i].locked||rows[j].locked))||absent[i].has(rows[j].teacher))continue
      order.push(j);used.add(j)
      assign(i+1,moved+Number(i!==j),cost+Math.abs(i-j))
      order.pop();used.delete(j)
    }
  }
  assign(0,0,0)
  return options
}

function moves(rows:Slot[]){
  return rows.flatMap(r=>{
    const old=Number(r.lessonId.slice(-1))
    return old===r.period?[]:[{section:r.section,lessonId:r.lessonId,fromPeriod:old,toPeriod:r.period}]
  })
}

function solve(input:Inputs,seed:Preview,explain=false):Preview{
  const start=performance.now(),lessons=input.lessons||seed.source.lessons
  const away:Absence[]=input.block==='NONE'?input.away||[]:[input.block==='M1'?
    {teacher:'M',startMin:590,endMin:610}:{teacher:'M',startMin:610,endMin:640}]
  const first=input.startMin,deadline=input.cutoffMin, base=[0,1,2,3,4,5,6]
  const groups=[lessons.slice(0,7),lessons.slice(7)]
  const timing=(i:number,duration:number)=>first+i*duration+(i>=3?20:0)
  function slots(orders:number[][],duration:number):Slot[]{
    return orders.flatMap((order,g)=>order.map((j,i)=>{
      const row=groups[g][j], startMin=timing(i,duration)
      return {...row,period:i+1,room:row.subject==='Lab'?'Lab':row.section,lessonId:row.section+'-'+(j+1),startMin,endMin:startMin+duration}
    }))
  }
  function overlaps(row:Slot){return away.some(w=>w.teacher===row.teacher&&row.startMin<w.endMin&&row.endMin>w.startMin)}
  function hits(rows:Slot[]){
    return rows.filter((row,i)=>overlaps(row)||row.teacher===rows[(i+7)%14].teacher).map(r=>r.lessonId)
  }
  const result:Preview={
    source:{lessons,away},authorization:{policy:seed.authorization.policy,cases:[]},status:'INFEASIBLE',
    periodMin:null,slots:[],changes:[],attempts:[],blockers:[],recovery:[],placements:[],
    deficitMin:Math.max(0,first+230-deadline),
    reasonCodes:['DAY_TOO_SHORT'],stats:{movedCells:0,displacement:0,checkedPairs:0,validPairs:0,solveMs:0},
    baselines:{compressedMin:null,compressedSlots:[],compressedConflicts:[],
      shiftEndMin:first+300,shiftConflicts:hits(slots([base,base],40)),overrunMin:Math.max(0,first+300-deadline)}
  }
  for(const d of [40,35,30]){
    if(first+7*d+20>deadline)continue
    const original=slots([base,base],d), baseline=result.baselines
    baseline.compressedSlots=original;baseline.compressedMin=d;baseline.compressedConflicts=hits(original)
    const absent=base.map(i=>new Set(away.filter(w=>timing(i,d)<w.endMin&&timing(i,d)+d>w.startMin).map(w=>w.teacher)))
    const [left,right]=groups.map(g=>candidates(g,absent))
    type Winner={rank:number,orders:number[][]}
    const tracked=original.flatMap((row,j)=>explain&&baseline.compressedConflicts.includes(row.lessonId)
      ? [{row,group:Math.floor(j/7),old:j%7,winners:new Array<Winner|undefined>(7)}] : [])
    let best:number[][]=[],score=Infinity
    for(const x of left)for(const y of right){
      result.stats.checkedPairs++
      if(x.staff.some((t,n)=>t===y.staff[n]))continue
      result.stats.validPairs++
      // Displacement never exceeds 84. Ascending DFS preserves the first lexical tie.
      const rank=(x.moved+y.moved)*100+x.cost+y.cost
      if(rank<score){score=rank;best=[x.order,y.order]}
      for(const {group,old,winners} of tracked){
        const i=(group===0?x:y).order.indexOf(old)
        if(rank<(winners[i]?.rank??Infinity))winners[i]={rank,orders:[x.order,y.order]}
      }
    }
    result.attempts.push({periodMin:d,checkedPairs:left.length*right.length,feasible:best.length>0})
    if(!best.length){
      result.reasonCodes=['RESOURCE_CONFLICT']
      result.blockers=original.filter(r=>r.locked&&overlaps(r)).map(r=>r.lessonId)
      continue
    }
    result.status='OK';result.periodMin=d;result.reasonCodes=[];result.blockers=[]
    result.slots=slots(best,d)
    result.changes=moves(result.slots)
    result.placements=tracked.map(({row,group,old,winners})=>({
      lessonId:row.lessonId,
      periods:base.map((i):PlacementOption=>{
        const pick=winners[i],period=i+1
        if(pick)return {period,reason:null,movedCells:Math.floor(pick.rank/100),
          displacement:pick.rank%100,changes:moves(slots(pick.orders,d))}
        const reason=absent[i].has(row.teacher)?'STAFF_AWAY'
          :i!==old&&row.locked?'FIXED_LESSON'
          :i!==old&&groups[group][i].locked?'FIXED_PERIOD':'NO_FIT'
        return {period,reason,movedCells:null,displacement:null,changes:[]}
      })
    }))
    result.stats.movedCells=result.changes.length;result.stats.displacement=score%100
    break
  }
  result.stats.solveMs=performance.now()-start
  return result
}

export function browserPreview(input:Inputs,seed:Preview):Preview{
  const plan=solve(input,seed,true)
  if(plan.status==='OK')return plan
  const {startMin,cutoffMin}=input
  const {lessons}=plan.source
  function trial(kind:Recovery['kind'],patch:Partial<Inputs>,unlock:Lesson|null=null):Recovery|undefined{
    const draft={...input,...patch}, candidate=solve(draft,seed)
    if(candidate.status==='OK'&&candidate.periodMin!==null){
      return {kind,startMin:draft.startMin,cutoffMin:draft.cutoffMin,endMin:candidate.slots[6].endMin,
        periodMin:candidate.periodMin,movedCells:candidate.changes.length,unlock}
    }
  }
  // Check every permissible earlier minute. A fixed class can cross an
  // absence boundary in either direction. No binary search is safe here.
  for(let first=Math.min(startMin-1,cutoffMin-230);first>=571;first--){
    const option=trial('earlier',{startMin:first})
    if(option){plan.recovery.push(option);break}
  }
  for(const length of [30,35,40]){
    const end=startMin+7*length+20
    if(end<=cutoffMin||end>930)continue
    const option=trial('later',{cutoffMin:end})
    if(option){plan.recovery.push(option);break}
  }
  if(!plan.deficitMin){
    let best:Recovery|undefined
    for(const row of lessons){
      if(!row.locked||row.subject==='Lab')continue
      const option=trial('unlock',{lessons:lessons.map(r=>r===row?{...r,locked:false}:r)},row)
      if(option&&(!best||option.periodMin>best.periodMin||
          (option.periodMin===best.periodMin&&option.movedCells<best.movedCells)))best=option
    }
    if(best)plan.recovery.push(best)
  }
  return plan
}
