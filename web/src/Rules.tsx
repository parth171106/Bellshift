import {useRef,useState} from 'react'
import {CheckCircle2,Download, FileSpreadsheet,LockKeyhole,Plus,Trash2} from 'lucide-react'
import sample from '../../examples/greenfield.csv?raw'
import {clock,request,type Absence,type Inputs,type Lesson,type Source} from './api'

type Props={source:Source,apply:(patch:Partial<Inputs>)=>void,cancel:()=>void}
const minutes=(v:string)=>{const [h,m]=v.split(':').map(Number);return v?h*60+m:-1}

export function ImportSheet({apply,cancel}:Props){
  const [message,setMessage]=useState(''), [rows,set]=useState<Lesson[]>([]),[busy,working]=useState(false)
  const id=useRef(0)
  async function read(file:File|string){
    const current=++id.current
    working(true);setMessage('');set([])
    try{
      if(typeof file!=='string'&&file.size>3000)throw Error('File too large. Choose a CSV under 3 KB.')
      const csv=typeof file==='string'?file:new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
      const data=await request<{lessons:Lesson[]}>('import',{csv})
      if(current===id.current)set(data.lessons)
    }catch(e){if(current===id.current)setMessage(e instanceof Error?e.message:'Check the CSV format.')}
    finally{if(current===id.current)working(false)}
  }
  return <>
    <p className="small">Import two classes with seven periods each. Use anonymous teacher codes and fictional data. Each class needs a locked pair of consecutive Lab periods.</p>
    <label className="drop"><FileSpreadsheet/><b>Choose a timetable CSV</b><span>UTF-8 · 14 rows · 3 KB maximum</span>
      <input type="file" accept=".csv,text/csv" aria-label="Choose a timetable CSV" onChange={e=>{
        const f=e.currentTarget.files?.[0];if(f)read(f);e.currentTarget.value=''
      }}/></label>
    <div className="line">
      <a className="link" href={'data:text/csv;charset=utf-8,'+encodeURIComponent(sample)} download="greenfield.csv"><Download/>Download sample</a>
      <button className="link" onClick={()=>read(sample)}>Try sample 8A / 8B</button>
    </div>
    <details><summary>CSV format and rules</summary>
      <pre>{sample}</pre>
      <p className="fine">Class codes take 1–6 letters or digits. Staff codes start with a letter and have at most 8 characters. Keep subjects to 20 English characters. Use true or false for locks. Place the lab together on one side of the break, with separate times for each class.</p>
    </details>
    {busy&&<p role="status">Checking the file…</p>}
    {message&&<div className="callout warning" role="alert">{message}</div>}
    {!!rows.length&&<div className="callout success" role="status"><CheckCircle2/><div><b>{rows[0].section} and {rows[7].section} · 14 valid rows</b>
      <p>{new Set(rows.map(r=>r.teacher)).size} teacher codes · {rows.filter(r=>r.locked).length} fixed periods. Importing replaces your current draft and clears staff absences.</p></div></div>}
    <div className="actions"><button className="neutral" onClick={cancel}>Cancel</button>
      <button className="primary" disabled={!rows.length||busy} onClick={()=>apply({lessons:rows,block:'NONE',away:[]})}>Load timetable</button></div>
  </>
}

export function RuleEditor({source,apply,cancel}:Props){
  const [rows,setRows]=useState(source.lessons), [away,setAway]=useState(source.away)
  const codes=[...new Set(rows.map(r=>r.teacher))]
  const classes=[...new Set(rows.map(r=>r.section))]
  const bad=away.some(w=>w.startMin<0||w.endMin<=w.startMin)
  const edit=(i:number,props:Partial<Absence>)=>setAway(away.map((r,k)=>i===k?{...r,...props}:r))
  const flip=(row:Lesson)=>setRows(rows.map(r=>r===row?{...r,locked:!r.locked}:r))
  return <>
    <div className="line"><h3>Teacher unavailable</h3>
      <button className="link" disabled={away.length>=6} onClick={()=>setAway([...away,{teacher:codes[0],startMin:590,endMin:610}])}><Plus/>Add window</button>
    </div>
    {!away.length&&<p className="fine">All teachers are available. Add up to six windows.</p>}
    {away.map((w,i)=><div className="window" key={i}>
      <label>Staff code<select aria-label={'Teacher '+(i+1)} value={w.teacher} onChange={e=>edit(i,{teacher:e.target.value})}>
        {codes.map(t=><option key={t}>{t}</option>)}</select></label>
      <label>From<input type="time" value={w.startMin<0?'':clock(w.startMin)} onChange={e=>edit(i,{startMin:minutes(e.target.value)})}/></label>
      <label>Until<input type="time" value={w.endMin<0?'':clock(w.endMin)} onChange={e=>edit(i,{endMin:minutes(e.target.value)})}/></label>
      <button className="icon" aria-label={'Remove window '+(i+1)} onClick={()=>setAway(away.filter((_,n)=>n!==i))}><Trash2/></button>
    </div>)}
    {bad&&<p role="alert" className="red">Use an end time later than the start.</p>}
    <div><h3>Fixed lessons</h3><p className="fine">Select a lesson to keep it in its original period. Lab blocks stay locked. Each lesson shows its staff code.</p></div>
    <div className="pins">
      <div className="pinHeader"><span/> {classes.map(s=><b key={s}>{s}</b>)}</div>
      {Array.from({length:7},(_,i)=><div className="pinRow" key={i}><span>P{i+1}</span>
        {[rows[i],rows[7+i]].map(r=>
          <button key={r.section} aria-label={r.section+' P'+r.period+' '+r.subject} disabled={r.subject==='Lab'}
            aria-pressed={r.locked} onClick={()=>flip(r)}>
            {r.locked&&<LockKeyhole size={13}/>}<span>{r.subject}</span><small>{r.teacher}</small>
          </button>)}
      </div>)}
    </div>
    <div className="actions"><button className="neutral" onClick={cancel}>Cancel</button>
      <button className="primary" disabled={bad} onClick={()=>apply({lessons:rows,block:'NONE',away})}>Apply rules</button></div>
  </>
}
