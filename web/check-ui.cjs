// Component-level rendering and parity tests. Does not need a browser or a live port.
const assert=require('node:assert/strict')
const fs=require('node:fs'), path=require('node:path')
const {buildSync}=require('esbuild')
const {createElement}=require('react')
const {renderToStaticMarkup}=require('react-dom/server')
const {seed,cases,sample}=JSON.parse(fs.readFileSync(0,'utf8'))
const dest=path.resolve('node_modules/.bellshift-test.cjs')
const src=fs.readFileSync('src/main.tsx','utf8').split('createRoot(document.')[0]+
  '\nexport {Schedule,Notice,Planner,ImportSheet,RuleEditor}; export {browserPreview,parseLocal} from "./offline"; export {Placements} from "./Placements";'
buildSync({
  stdin:{contents:src,loader:'tsx',resolveDir:path.resolve('src')},
  jsx:'automatic',bundle:true,platform:'node',format:'cjs',outfile:dest,
  external:['react','react-dom','react-dom/client'],loader:{'.css':'empty','.csv':'text'}
})
global.location={pathname:'/',search:'',origin:'http://localhost:8741',href:'http://localhost:8741/'}
global.document={getElementById:()=>null,querySelector:()=>({href:'/bell.svg'})}
const app=require(dest),render=(c,props)=>renderToStaticMarkup(createElement(c,props))
const text=fs.readFileSync('../examples/greenfield.csv','utf8')
assert.deepEqual(app.parseLocal(text),sample)
assert.throws(()=>app.parseLocal(text.replace('Physics','=danger')))
assert.throws(()=>app.parseLocal(text.replace('8A,1','8A,2')))
assert.throws(()=>app.parseLocal(text.replace('Lab,L,true','Lab,L,false')))
const empty={version:0,published:null,local:true,storage:'SQLite'}
assert.match(render(app.Planner,{day:empty}),/Import CSV/)
assert.match(render(app.Notice,{day:empty,offline:false}),/No notice published yet/)
const offlineEmpty=render(app.Notice,{day:empty,offline:true})
assert.match(offlineEmpty,/Reconnect to check for a notice/)
assert.doesNotMatch(offlineEmpty,/No notice published yet/)
// The same older link must stop claiming freshness until the server responds again.
const saved={...empty,version:2,publishedAt:'2026-12-18T09:00:00Z',
  published:{input:cases[0].params,schedule:cases[0].plan}}
global.location.search='?v=1'
const disconnected=render(app.Notice,{day:saved,offline:true})
assert.match(disconnected,/may be out of date/)
assert.match(disconnected,/messageButton" disabled/)
assert.doesNotMatch(disconnected,/latest notice/)
assert.equal(disconnected.split('class="notice-row').length-1,8)
assert.match(render(app.Notice,{day:saved,offline:false}),/Showing the latest notice, v2/)
global.location.search='?v=3'
assert.match(render(app.Notice,{day:saved,offline:false}),/linked version is unavailable/)
assert.match(render(app.Notice,{day:saved,offline:false}),/messageButton" disabled/)
global.location.search=''
assert.match(render(app.ImportSheet,{source:seed.source}),/Download sample/)
// Exact times can fall between dismissal presets. Suggest just the missing time.
const customView=(startMin,cutoffMin,mode='Compressed')=>{
  const inputs={startMin,cutoffMin,block:'M1'}
  return render(app.Schedule,{plan:app.browserPreview(inputs,seed),mode,inputs})
}
const oneShort=customView(571,800)
assert.match(oneShort,/1 minute short/)
assert.match(oneShort,/Try 13:21 dismissal/)
assert.doesNotMatch(oneShort,/Try .* first bell/)
assert.match(customView(600,810),/Try 09:40 first bell/)
assert.match(customView(600,810),/Try 13:50 dismissal/)
assert.match(customView(571,801),/Compare timetable strategies/)
const oneLate=customView(581,880,'Original')
assert.match(oneLate,/1 minute past dismissal/)
assert.match(oneLate,/Shifting runs 1 minute late/)
const stable=p=>({...p,stats:{...p.stats,solveMs:0}})
let published=0,blocked=0,views=0
let alternatives=0,periodChecks=0
for(const {params,plan,recovery,placements} of cases){
  const preview=app.browserPreview(params,seed)
  const {source,authorization,recovery:options,placements:comparisons,...status}=preview
  assert.deepEqual(stable(status),stable(plan))
  assert.deepEqual(options,recovery)
  assert.deepEqual(comparisons,placements)
  periodChecks+=comparisons.length*7
  if(comparisons.length){
    const dialog=render(app.Placements,{plan:preview})
    assert(dialog.includes('Why this repair?')&&!dialog.includes('undefined')&&!dialog.includes('NaN'))
    assert.equal((dialog.match(/aria-pressed="true"/g)||[]).length,1)
    assert.equal(dialog.includes('Affected lesson'),comparisons.length>1)
    for(const row of comparisons){
      const recommended=plan.slots.find(s=>s.lessonId===row.lessonId)
      assert.deepEqual(row.periods[recommended.period-1].changes,plan.changes)
      assert.equal(row.periods.length,7)
    }
  }
  alternatives+=options.length
  assert.match(render(app.RuleEditor,{source}),/Apply rules/)
  for(const mode of ['Original','Compressed','Repaired']){
    const ui=render(app.Schedule,{plan:preview,mode,inputs:params})
    assert.equal(ui.includes('Why this repair?'),mode==='Repaired'&&comparisons.length>0)
    assert(!ui.includes('undefined')&&!ui.includes('NaN'))
    if(plan.status==='OK'){
      assert.equal(ui.split('data-lesson=').length-1,14)
      assert.match(ui,/Compare timetable strategies/)
      if(mode==='Repaired')assert.match(ui,/All 14 lessons retained/)
      if(mode==='Compressed')assert.equal((ui.match(/class="subject [a-zA-Z]+ conflict"/g)||[]).length,
                                            plan.baselines.compressedConflicts.length)
    }else if(plan.deficitMin){
      assert(ui.includes(plan.deficitMin+(plan.deficitMin===1?' minute short':' minutes short')))
      if(params.startMin===600&&params.cutoffMin===810&&!params.lessons)assert.match(ui,/Try 13:50 dismissal/)
    }
    else assert(ui.includes('No valid assignment'))
    assert.equal(ui.split('<article>').length-1,options.length)
    if(options.some(option=>option.kind==='unlock'))assert.match(ui,/Try unlocking/)
    views++
  }
  if(plan.status==='OK'){
    const day={...empty,version:2,publishedAt:'2026-12-18T09:00:00Z',published:{input:params,schedule:plan}}
    const notice=render(app.Notice,{day,offline:false})
    assert(notice.includes('Class '+plan.slots[0].section)&&notice.includes('Break')&&notice.includes('हिन्दी'))
    assert.match(notice,/Family message/)
    assert.doesNotMatch(notice,/messageButton" disabled/)
    assert.equal(notice.split('class="notice-row').length-1,8)
    published++
  }else blocked++
}
console.log({matchedCases:cases.length,scheduleViews:views,feasibleNotices:published,blockedCases:blocked,alternatives,periodChecks})
