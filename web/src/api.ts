import {browserPreview,parseLocal} from './offline'
import subjects from '../../backend/subjects.hi.json'
export const hindiNames:Record<string,string> = subjects
export type Lesson={section:string,period:number,subject:string,teacher:string,locked:boolean}
export type Absence={teacher:string,startMin:number,endMin:number}
export type Source={lessons:Lesson[],away:Absence[]}
export type Inputs = {startMin: number, cutoffMin: number, block: 'M1'|'M2'|'NONE',lessons?:Lesson[],away?:Absence[]}
export type Slot = {section:string, period:number, lessonId:string, subject:string,
  teacher:string, room:string, startMin:number, endMin:number, locked:boolean}
export type Decision = {engine:string,role:string,action?:'publish'|'prepareMessage',decision:'Allow'|'Deny',verified:boolean,
  expectedVersion:number,currentVersion:number}
export type Plan = {
  status:'OK'|'INFEASIBLE', reasonCodes:string[], deficitMin:number, periodMin:number|null,
  slots:Slot[], changes:{section:string,lessonId:string,fromPeriod:number,toPeriod:number}[],
  baselines:{compressedSlots:Slot[],compressedConflicts:string[],compressedMin:number|null,
    shiftEndMin:number, overrunMin:number,shiftConflicts:string[]},
  attempts:{periodMin:number,checkedPairs:number,feasible:boolean}[],blockers:string[],
  stats:{checkedPairs:number,validPairs:number,movedCells:number,displacement:number,solveMs:number}
}
export type Recovery = {kind:'earlier'|'later'|'unlock',startMin:number,cutoffMin:number,
  endMin:number,periodMin:number,movedCells:number,unlock:Lesson|null}
export type PlacementOption = {period:number,movedCells:number|null,displacement:number|null,
  reason:'STAFF_AWAY'|'FIXED_LESSON'|'FIXED_PERIOD'|'NO_FIT'|null,changes:Plan['changes']}
export type Placement = {lessonId:string,periods:PlacementOption[]}
export type Preview = Plan & {source:Source,recovery:Recovery[],placements:Placement[],
  authorization:{policy:string,cases:Decision[]}}
export type Day = {version:number,publishedAt:string|null,receipt:Decision|null,local:boolean,
  storage:string, published:{input:Inputs,schedule:Plan}|null}
export const initial:Inputs = {startMin:580,cutoffMin:810,block:'M1'}
export const blocks = {M1:'09:50 – 10:10', M2:'10:10 – 10:40', NONE:'Always available'}
export const clock = (n:number) => String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
export const orderURL = 'https://cdn.s3waas.gov.in/s3310dcbbf4cce62f762a2aaa148d556bd/uploads/2026/12/17975081113696.pdf'
export const sections = ['9A','9B']
export const datestr='Friday, 18 December 2026'
export const offlineDemo = !!document.getElementById('rehearsal')
export const homeURL=offlineDemo?location.pathname:'/'
export const noticeURL = (v:number) => offlineDemo?homeURL+'?notice=1&v='+v:'/notice'+(v ? '?v='+v : '')
export const last = (schedule:Plan) => schedule.slots[schedule.slots.length-1].endMin
export class ApiError extends Error {
  constructor(public status:number, public detail:{error:string,message?:string,day?:Day,receipt?:Decision}) {super(detail.message||detail.error)}
}
export async function request<T>(path:string, payload?:unknown, headers:Record<string,string>={}):Promise<T>{
  if(offlineDemo) return simulation(path,payload) as T
  const init:RequestInit = {cache:'no-store', signal:AbortSignal.timeout(12000), headers: {'Content-Type':'application/json',...headers}}
  if(payload!==undefined){init.method='POST';init.body=JSON.stringify(payload)}
  const r = await fetch('/api/'+path,init)
  const data=await r.json()
  if(!r.ok) throw new ApiError(r.status,data)
  return data
}
// Standalone rehearsal only. Live publishing always goes through the Python service.
function simulation(path:string,payload:unknown){
  const data=JSON.parse(document.getElementById('rehearsal')!.textContent!) as Preview
  const lookup=(i:Inputs)=>browserPreview(i,data)
  const storageKey='bellshift.rehearsal.phase2'
  const day:Day=JSON.parse(localStorage.getItem(storageKey)||'null')||
    {version:0,publishedAt:null,receipt:null,published:null,local:true,storage:'browser storage'}
  if(path==='day')return day
  if(path==='import')return {lessons:parseLocal((payload as {csv:string}).csv)}
  if(path==='preview')return lookup(payload as Inputs)
  if(path==='local-session')return {editorKey:''}
  if(path==='publish'){
    const {input,expectedVersion}=payload as {input:Inputs,expectedVersion:number}
    if(day.version!==expectedVersion)throw new ApiError(409,{error:'STALE',day})
    const schedule=lookup(input)
    if(schedule.status!=='OK')throw new ApiError(422,{error:'INFEASIBLE'})
    const updated={...day,publishedAt:new Date().toISOString(),version:day.version+1,published:{input,schedule}}
    localStorage.setItem(storageKey,JSON.stringify(updated))
    return updated
  }
  throw new Error('Unrecognised preview action')
}
export async function publish(day:Day, inputs:Inputs, requestId:string, password:string){
  const key = day.local ? (await request<{editorKey:string}>('local-session',undefined,{'X-BellShift':'coordinator'})).editorKey : password
  return request<Day>('publish',{input:inputs,expectedVersion:day.version,requestId},{'X-Editor-Key':key})
}
