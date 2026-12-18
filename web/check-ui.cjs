// Component-level rendering and parity tests. Does not need a browser or a live port.
const assert=require('node:assert/strict')
const fs=require('node:fs'), path=require('node:path')
const {buildSync}=require('esbuild')
const {createElement}=require('react')
const {renderToStaticMarkup}=require('react-dom/server')
const {seed,cases,sample}=JSON.parse(fs.readFileSync(0,'utf8'))
const dest=path.resolve('node_modules/.bellshift-test.cjs')
const src=fs.readFileSync('src/main.tsx','utf8').split('createRoot(document.')[0]+
  '\nexport {Schedule,Notice,Planner,ImportSheet,RuleEditor}; export {browserPreview,parseLocal} from "./offline";'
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
assert.match(render(app.ImportSheet,{source:seed.source}),/Download sample/)
const stable=p=>({...p,stats:{...p.stats,solveMs:0}})
let published=0,blocked=0,views=0
for(const {params,plan} of cases){
  const preview=app.browserPreview(params,seed)
  const {source,authorization,...status}=preview
  assert.deepEqual(stable(status),stable(plan))
  assert.match(render(app.RuleEditor,{source}),/Apply rules/)
  for(const mode of ['Original','Compressed','Repaired']){
    const ui=render(app.Schedule,{plan:preview,mode,inputs:params})
    assert(!ui.includes('undefined')&&!ui.includes('NaN'))
    if(plan.status==='OK'){
      assert.equal(ui.split('data-lesson=').length-1,14)
      assert.match(ui,/Compare timetable strategies/)
      if(mode==='Repaired')assert.match(ui,/All 14 lessons retained/)
      if(mode==='Compressed')assert.equal((ui.match(/class="subject [a-zA-Z]+ conflict"/g)||[]).length,
                                            plan.baselines.compressedConflicts.length)
    }else if(plan.deficitMin)assert(ui.includes(plan.deficitMin+' minutes short'))
    else assert(ui.includes('No valid assignment'))
    views++
  }
  if(plan.status==='OK'){
    const day={...empty,version:2,publishedAt:'2026-12-18T09:00:00Z',published:{input:params,schedule:plan}}
    const notice=render(app.Notice,{day,offline:false})
    assert(notice.includes('Class '+plan.slots[0].section)&&notice.includes('Break')&&notice.includes('हिन्दी'))
    assert.equal(notice.split('class="notice-row').length-1,8)
    published++
  }else blocked++
}
console.log({matchedCases:cases.length,scheduleViews:views,feasibleNotices:published,blockedCases:blocked})
