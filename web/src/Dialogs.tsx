import {useEffect,useRef,useState,type ReactNode} from 'react'
import {Check,Copy,LoaderCircle,MessageSquareText,RefreshCw,ShieldCheck,X} from 'lucide-react'
import {ApiError,request,type Decision} from './api'

type ModalProps={title:string,children:ReactNode,close:()=>void,hi?:boolean}
export function Modal({title,children,close,hi=false}:ModalProps){
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{const dialog=ref.current!;dialog.showModal();return()=>dialog.close()},[])
  return <dialog ref={ref} aria-label={title} lang={hi?'hi':'en'} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===ref.current)close()}}>
    <div className="modal"><div className="line"><h2>{title}</h2>
      <button className="icon" aria-label={hi?'बंद करें':'Close'} onClick={close}><X/></button>
    </div>{children}</div>
  </dialog>
}

export function Receipt({receipt:r,hi=false}:{receipt:Decision,hi?:boolean}){
  const role=r.role==='coordinator'?(hi?'समन्वयक':'Coordinator'):r.role==='reader'?(hi?'पाठक':'Reader'):r.role
  const prior=r.role==='coordinator'&&r.decision==='Allow'
  const matched=r.expectedVersion===r.currentVersion
  return <div className="receipt">
    <h3><ShieldCheck/>AWS {r.engine} · {hi?(r.decision==='Allow'?'अनुमति मिली':'अनुमति नहीं मिली'):r.decision}</h3>
    <dl>
      <div><dt>{hi?'भूमिका':'Role'}</dt><dd>{role}</dd></div>
      <div><dt>{hi?'समय सारणी':'Schedule'}</dt><dd>{r.verified?(hi?'सत्यापित':'Verified'):(hi?'असत्यापित':'Unverified')}</dd></div>
      <div><dt>{prior?(hi?'पिछला संस्करण':'Prior revision'):(hi?'संस्करण':'Revision check')}</dt><dd>{matched
        ? (hi?'संस्करण '+r.currentVersion+' मिला':'v'+r.currentVersion+' matched')
        : 'v'+r.expectedVersion+' ≠ v'+r.currentVersion}</dd></div>
    </dl>
  </div>
}

type MessageProps={version:number,section:string,hi:boolean,refresh:()=>void}
type Prepared={text:string,receipt:Decision}

function MessageBody({version,section,hi,refresh}:MessageProps){
  const [result,setResult]=useState<Prepared|'stale'|'failed'|null>(null)
  const [copy,setCopy]=useState<'ready'|'done'|'manual'>('ready')
  const field=useRef<HTMLTextAreaElement>(null)
  useEffect(()=>{
    let active=true
    request<Prepared>('message',{expectedVersion:version,section,language:hi?'hi':'en'})
      .then(data=>{
        const r=data.receipt
        if(!active)return
        if(r.decision!=='Allow'||!r.verified||r.action!=='prepareMessage')setResult('failed')
        else if(r.expectedVersion!==version||r.currentVersion!==version)setResult('stale')
        else setResult(data)
      }).catch(e=>{
        if(active)setResult(e instanceof ApiError&&e.status===409?'stale':'failed')
      })
    return ()=>{active=false}
  },[version,section,hi])
  if(!result)return <p className="link" role="status"><LoaderCircle className="spin"/>{hi?'संस्करण की जाँच हो रही है…':'Checking the published revision…'}</p>
  if(typeof result==='string')return <>
    <p className="callout warning" role="alert">{result==='stale'
      ?(hi?'सूचना बदल गई है। नया संदेश बनाने से पहले अपडेट करें।':'The notice changed. Refresh before preparing a new message.')
      :(hi?'सूचना सत्यापित नहीं हो सकी। कृपया फिर से कोशिश करें।':'Could not verify the notice. Refresh and try again.')}</p>
    <button className="neutral" onClick={refresh}><RefreshCw/>{hi?'अपडेट करें':'Refresh notice'}</button>
  </>
  return <>
    <Receipt receipt={result.receipt} hi={hi}/>
    <textarea ref={field} className="messageText" readOnly rows={Math.min(12,result.text.split('\n').length+1)}
      aria-label={(hi?'कक्षा का संदेश ':'Message for class ')+section} value={result.text}/>
    <p className="small" role="status">{copy==='manual'
      ?(hi?'चुना हुआ संदेश कॉपी करें।':'Copy the selected text manually.')
      :(hi?'यह प्रति अपने आप अपडेट नहीं होगी। कोई संदेश नहीं भेजा गया है।':'This copy won’t update if the timetable changes. No message has been sent.')}</p>
    <button className="primary" onClick={async()=>{
      try{await navigator.clipboard.writeText(result.text);setCopy('done')}
      catch{field.current?.focus();field.current?.select();setCopy('manual')}
    }}>{copy==='done'?<><Check/>{hi?'कॉपी हो गया':'Copied'}</>:<><Copy/>{hi?'संदेश कॉपी करें':'Copy message'}</>}</button>
  </>
}

export function FamilyMessage({disabled,...props}:MessageProps&{disabled:boolean}){
  const [open,setOpen]=useState(false)
  const title=props.hi?'अभिभावकों के लिए संदेश':'Family message'
  const close=()=>setOpen(false)
  return <>
    <button className="primary messageButton" disabled={disabled} onClick={()=>setOpen(true)}><MessageSquareText/>{title}</button>
    {open&&!disabled&&<Modal title={title} close={close} hi={props.hi}>
      <MessageBody {...props} refresh={()=>{close();props.refresh()}}/>
    </Modal>}
  </>
}
