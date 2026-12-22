const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
let passed = 0;
const quiet = {log(){},warn(){},error(){}};
const ctx = vm.createContext({console:quiet, setTimeout, clearTimeout, URL, AbortController});
ctx.window = ctx;
ctx.document = {readyState:'loading', addEventListener(){}, querySelector(){return null;}, querySelectorAll(){return [];}, getElementById(){return {getContext(){return {};}};}};
ctx.localStorage = {getItem(){return null;},setItem(){}};
ctx.confirm = () => true;
ctx.addEventListener = () => {};
for (const name of ['core','manual-core','charts']) vm.runInContext(fs.readFileSync(path.join(root,'assets/js',name+'.js'),'utf8'),ctx);
const C = ctx.TACore;
function test(name, fn) {return Promise.resolve().then(fn).then(()=>{passed++;console.log('OK '+name);});}
function session(t=1, u=0, rule='guard_band') {
 const s=C.defaultSession(); s.environment.date='2026-01-01'; s.tolerance={mode:'absolute',value:t}; s.decision={rule};
 s.standard={uncertainty:u,k:2};s.uncertainty={resolution:0,stability:0,repeatability:0,useAutoRepeatability:false};
 s.points=[{ref:0,measured:0}]; return s;
}
async function main(){
 await test('números válidos, decimais e milhares reconhecidos',()=>{
  for(const [v,n] of [['1.234,56',1234.56],['1,234.56',1234.56],['-25,3',-25.3],['.05',.05],['1,5e-2',.015],['0',0]])assert.equal(C.toNumber(v),n);
 });
 await test('rejeição integral de entradas malformadas',()=>{
  for(const v of ['12abc','1 2','1,2,3','12.34,56','1e','Infinity','0x10','23 °C','',null,true,{},'1e999'])assert.ok(Number.isNaN(C.toNumber(v)),String(v));
 });
 await test('guard-band: U>T inconclusivo, U=T e T=0 respeitam fronteira',()=>{
  assert.equal(C.evaluate(session(1,2)).summary.conformity,'inconclusivo');
  assert.equal(C.evaluate(session(1,1)).summary.conformity,'conforme');
  assert.equal(C.evaluate(session(0,0)).summary.conformity,'conforme');
  const s=session(0,0);s.points[0].measured=.01;assert.equal(C.evaluate(s).summary.conformity,'nao_conforme');
 });
 await test('incerteza, tolerância e pontos inválidos não aprovam',()=>{
  for(const v of [-1,'abc','']) {const s=session();s.standard.uncertainty=v;assert.equal(C.evaluate(s).summary.conformity,'inconclusivo');}
  const s=session();s.points.push({ref:'bad',measured:1});assert.equal(C.evaluate(s).summary.conformity,'inconclusivo');
  s.points=[{ref:0,measured:0}];s.tolerance.value=-1;assert.equal(C.evaluate(s).summary.conformity,'inconclusivo');
 });
 await test('fórmula divide o span por seis sem alterar os modos anteriores',()=>{
  const s=session(1,0,'simple');s.instrument.rangeMin=70;s.instrument.rangeMax=120;s.tolerance={mode:'span_div6',value:.5};
  s.points=[{ref:70,measured:70+50/6-1e-7,pointTolerance:.01},{ref:100,measured:100+50/6+1e-7,pointTolerance:.01}];
  const before=JSON.stringify(s),m=C.evaluate(s),t=50/3/2;assert.ok(Math.abs(C.toleranceFor(70,s)-t)<1e-12);assert.ok(m.points.every(p=>Math.abs(p.tolerance-t)<1e-12));
  assert.equal(m.points[0].status,'pass');assert.equal(m.points[1].status,'fail');assert.equal(JSON.stringify(s),before);
  s.tolerance.mode='percent_span';assert.equal(C.toleranceFor(70,s),.25);assert.equal(C.evaluate(s).points[0].tolerance,.01);
  s.points.forEach(p=>delete p.pointTolerance);s.tolerance.mode='percent_fs';assert.equal(C.evaluate(s).points[0].tolerance,.25);
 });
 await test('fórmula aceita faixas negativas e respeita incerteza e faixas inválidas',()=>{
  const s=session(1,0,'simple');s.instrument.rangeMin=-30;s.instrument.rangeMax=30;s.tolerance={mode:'span_div6',value:''};s.points=[{ref:0,measured:9}];
  assert.equal(C.toleranceFor(0,s),10);assert.equal(C.evaluate(s).summary.conformity,'conforme');s.decision.rule='guard_band';s.task.uncertaintyStatus='unknown';assert.equal(C.evaluate(s).summary.conformity,'inconclusivo');
  s.instrument.rangeMax=-30;assert.ok(Number.isNaN(C.toleranceFor(0,s)));assert.equal(C.evaluate(s).summary.conformity,'inconclusivo');
  s.instrument.rangeMin=-1e308;s.instrument.rangeMax=1e308;assert.ok(Number.isNaN(C.toleranceFor(0,s)));
 });
 await test('CSV de intercâmbio preserva fórmula, faixa e percentual anterior',()=>{
  const s=session(1,0,'simple');s.instrument.rangeMin=70;s.instrument.rangeMax=120;s.tolerance={mode:'span_div6',value:.75};s.points=[{ref:70,measured:71,pointTolerance:.01},{ref:120,measured:120}];
  const csv=C.sessionToCSV(s),meta=C.extractMetadata(csv);assert.equal(meta.tolerance.mode,'span_div6');assert.equal(meta.tolerance.value,.75);assert.equal(meta.rangeMin,70);assert.equal(meta.rangeMax,120);const points=C.rowsToPoints(C.parseTable(csv));assert.equal(points.length,2);assert.equal(C.toNumber(points[0].pointTolerance),.01);assert.equal(points[1].pointTolerance,'');
  const legacy=C.extractMetadata('Tolerância: 0,5 %');assert.equal(legacy.tolerance.mode,'percent_fs');assert.equal(legacy.tolerance.value,.5);
 });
 await test('gráfico usa a tolerância constante calculada pela fórmula',()=>{
  const s=session(1,0,'simple');s.instrument.rangeMin=70;s.instrument.rangeMax=120;s.tolerance={mode:'span_div6',value:.5};s.points=[{ref:70,measured:70},{ref:120,measured:120}];
  const m=C.evaluate(s);assert.ok(m.points.every(p=>Math.abs(p.tolerance-50/6)<1e-12));assert.ok(ctx.TACharts.deviationSVG(m).includes('Tolerância por ponto'));
 });
 await test('limite de pontos e CSV sem truncamento silencioso',()=>{
  const s=session();s.points=Array.from({length:1000},()=>({ref:1,measured:1}));assert.equal(C.normalizeSession(s).points.length,1000);
  s.points.push({ref:2,measured:2});assert.throws(()=>C.normalizeSession(s),/1000/);
  const csv='Referencia;Medido\n'+Array.from({length:1001},(_,i)=>i+';'+i).join('\n');assert.throws(()=>C.parseTable(csv),/1000/);
  assert.throws(()=>C.rowsToPoints({rows:[['1','12abc']]},{ref:0,measured:1}),/inválida/);
 });
 ctx.Chart = function(_,config){this.config=config;this.destroy=()=>{};};
 ctx.Chart.defaults={font:{},animation:{},plugins:{legend:{labels:{}},tooltip:{}}};
 await test('tolerâncias variáveis na tela e SVG do relatório',()=>{
  const s=session();s.tolerance={mode:'percent_reading',value:1};s.points=[{ref:100,measured:100},{ref:10,measured:10}];
  const m=C.evaluate(s);const chart=ctx.TACharts.deviation('chart',m);
  assert.equal(JSON.stringify(chart.config.data.datasets[0].data),JSON.stringify([{x:10,y:.1},{x:100,y:1}]));
  const svg=ctx.TACharts.deviationSVG(m);assert.ok(svg.includes('<polygon'));assert.ok(svg.includes('Tolerância por ponto'));assert.ok(!/NaN|Infinity/.test(svg));
 });
 await test('tendência e eixo usam dias reais; datas iguais/ inválidas',()=>{
  const history=[['2026-01-01',1],['2026-01-02',2],['2026-01-11',11]].map(([date,v])=>({record:{environment:{date},instrument:{unit:'°C'}},metrics:{summary:{maxError:v,meanAbsError:v,maxTolerance:1,conformity:'conforme'}}}));
  const chart=ctx.TACharts.evolution('e',history);const ds=chart.config.data.datasets;
  assert.equal(ds[0].data[2].x-ds[0].data[0].x,10);assert.equal(chart.config.options.scales.x.type,'linear');
  ds[3].data.forEach((p,i)=>assert.ok(Math.abs(p.y-[1,2,11][i])<1e-9));
  history.forEach(r=>r.record.environment.date='2026-01-01');assert.equal(ctx.TACharts.evolution('e',history).config.data.datasets.length,3);
  history[0].record.environment.date='2026-02-30';assert.equal(ctx.TACharts.evolution('e',history).config.data.datasets[0].data.length,2);
  assert.ok(!/NaN|Infinity/.test(ctx.TACharts.evolutionSVG(history)));
 });
 // Expose closures only in the test copy; production API stays unchanged.
 let app=fs.readFileSync(path.join(root,'assets/js/app.js'),'utf8');
 app=app.replace("  if (document.readyState === 'loading')",`  window.testAPI = {validCalibrationDate,saveArchive, importJsonFile, saveImport, readArchive, updatePreviewDerived, runSelfTests,
    setArchive(v){archive=v;}, getArchive(){return archive;}, setPending(v){pendingImport=v;},
    stubUI(){toast=function(){}; renderAll=function(){}; showView=function(){};},
    stubPreview(d,s){collectPreviewDefaults=function(){return d;}; sessionFromPreview=function(){return s;};},
    stubFiles(put,del){putOriginalFile=put;deleteOriginalFile=del;}};
  if (document.readyState === 'loading')`);
 vm.runInContext(app,ctx);const A=ctx.testAPI;A.stubUI();
 await test('data obrigatória recusa ausência, formato e calendário inválidos',async()=>{
  const archive={records:[],lab:{},updatedAt:'before'};A.setArchive(archive);A.setPending({file:{name:'a.csv',size:10,type:'text/csv'}});
  let writes=0,files=0;ctx.localStorage.setItem=()=>{writes++;};A.stubFiles(async()=>{files++;},async()=>{});
  for(const date of ['', '2026-02-30','2025-02-29','17/11/2026','0000-01-01']){
   A.stubPreview({tag:'TAG',date,rangeMin:0,rangeMax:100,toleranceValue:1,standardU:0,standardK:2,ambientTemp:23,humidity:50},session());await A.saveImport();
  }
  assert.equal(writes,0);assert.equal(files,0);assert.equal(archive.records.length,0);
  assert.equal(A.validCalibrationDate('2024-02-29'),true);assert.equal(A.validCalibrationDate('2016-11-29'),true);
 });
 await test('backup em lote sem data válida é rejeitado sem gravar nenhum registro',async()=>{
  const archive={records:[],lab:{},updatedAt:'before'};A.setArchive(archive);let writes=0;ctx.localStorage.setItem=()=>{writes++;};
  for(const date of ['', '2026-02-30']){const bad=session();bad.environment.date=date;await assert.rejects(A.importJsonFile({name:'backup.json',text:async()=>JSON.stringify({records:[session(),bad]})}),/data de calibração válida/);}
  assert.equal(writes,0);assert.equal(archive.records.length,0);assert.equal(archive.updatedAt,'before');
 });
 await test('falha ao gravar backup reverte registros e data',async()=>{
  const archive={records:[],lab:{},updatedAt:'before'};A.setArchive(archive);ctx.localStorage.setItem=()=>{throw Error('quota');};
  await assert.rejects(A.importJsonFile({name:'backup.json',text:async()=>JSON.stringify({records:[session()]})}),/salvar o backup/);
  assert.equal(archive.records.length,0);assert.equal(archive.updatedAt,'before');
 });
 await test('backup válido só confirma após persistir',async()=>{
  const archive={records:[],lab:{},updatedAt:'before'};A.setArchive(archive);let persisted;
  ctx.localStorage.setItem=(_,s)=>{persisted=JSON.parse(s);};await A.importJsonFile({name:'backup.json',text:async()=>JSON.stringify({records:[session()]})});
  assert.equal(persisted.records.length,1);assert.equal(archive.records.length,1);
 });
 await test('falha de aferição desfaz inclusão e remove original recém gravado',async()=>{
  const archive={records:[],lab:{},updatedAt:'before'};A.setArchive(archive);A.setPending({file:{name:'a.csv',size:10,type:'text/csv'}});
  A.stubPreview({tag:'TAG',date:'2026-01-01',rangeMin:0,rangeMax:100,toleranceValue:1,standardU:0,standardK:2,ambientTemp:23,humidity:50},session());
  let stored=false,deleted=false;A.stubFiles(async()=>{stored=true;},async()=>{deleted=true;});
  ctx.localStorage.setItem=()=>{throw Error('quota');};await A.saveImport();
  assert.ok(stored && deleted);assert.equal(archive.records.length,0);assert.equal(archive.updatedAt,'before');
 });
 await test('falha de arquivo original impede gravação de metadados',async()=>{
  const archive={records:[],lab:{}};A.setArchive(archive);A.stubPreview({tag:'TAG',date:'2026-01-01',rangeMin:0,rangeMax:100,toleranceValue:1,standardU:0,standardK:2,ambientTemp:23,humidity:50},session());
  A.stubFiles(async()=>{throw Error('abort');},async()=>{});let writes=0;ctx.localStorage.setItem=()=>{writes++;};await A.saveImport();assert.equal(writes,0);assert.equal(archive.records.length,0);
 });
 await test('base ilegível é preservada',()=>{
  ctx.localStorage.getItem=()=>'{bad';assert.throws(()=>A.readArchive(),/preservados/);
 });
 await test('autotestes originais do projeto',()=>{
  const el={};ctx.document.getElementById=()=>el;A.runSelfTests();
  assert.equal(ctx.document.title,'SELFTEST OK',el.textContent);
 });
 await test('HTML encontra todos os scripts e estilos locais',()=>{
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  for(const match of html.matchAll(/(?:src|href)="(assets\/[^"?#]+)/g))assert.ok(fs.existsSync(path.join(root,match[1])),match[1]);
 });
 console.log('\n'+passed+' testes passaram.');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
