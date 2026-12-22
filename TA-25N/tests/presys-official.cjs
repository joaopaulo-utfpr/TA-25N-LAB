/* Testes com os arquivos nativos reais; PDF extraído pelo mesmo pdf.js da interface. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),fixture=path.join(__dirname,'fixtures/presys');
const nodes={};
function node(id){return nodes[id] ||= {value:'',innerHTML:'',textContent:'',classList:{toggle(){},add(){},remove(){}},insertAdjacentHTML(_,s){this.innerHTML+=s;},querySelector(){return null;},querySelectorAll(){return [];},closest(){return null;},focus(){}};}
const document={readyState:'loading',addEventListener(){},querySelector(s){return /^#[\w-]+$/.test(s)?nodes[s.slice(1)] || null:null;},querySelectorAll(){return [];},getElementById(id){return nodes[id] || null;}};
const ctx=vm.createContext({console,setTimeout,clearTimeout,URL,AbortController,TextDecoder,document});ctx.window=ctx;ctx.addEventListener=()=>{};ctx.localStorage={getItem(){return null;},setItem(){}};
for(const file of ['core','manual-core','presys-import','charts','manual-ui'])vm.runInContext(fs.readFileSync(path.join(root,'assets/js/'+file+'.js'),'utf8'),ctx);
let app=fs.readFileSync(path.join(root,'assets/js/app.js'),'utf8');
app=app.replace("  if (document.readyState === 'loading')",`  window.officialTest={renderPreview,readImportFile,sessionFromPreview,previewDefaults,renderReport,renderPreviewPoints,updatePreviewDerived,formatPreviewPointError,updatePreviewPointErrors,onPreviewInput,currentMapping,regeneratePreviewPoints,directionColumnOptions,renderCriterion,ruleOptions,set(source){pendingImport=source;},setArchive(a,id){archive=a;activeRecordId=id;}};
  if (document.readyState === 'loading')`);
vm.runInContext(app,ctx);ctx.officialTest.setArchive({lab:{name:"Teste",logo:null},records:[]},null);
const C=ctx.TACore,P=ctx.TAPresys,near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10, a+' != '+b);
const raw=fs.readFileSync(path.join(fixture,'TS1.csv')),csv=C.decodeTextBuffer(raw).text,pagesFile=path.join(fixture,'TS1.pdf');
function file(name,bytes){return {name,arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)};}
function populate(source){ctx.officialTest.set(source);const d=ctx.officialTest.previewDefaults();const mapping={pvTag:'tag',pvDescription:'description',pvSector:'sector',pvSerial:'serial',pvModel:'model',pvManufacturer:'manufacturer',pvType:'type',pvUnit:'unit',pvRangeMin:'rangeMin',pvRangeMax:'rangeMax',pvDate:'date',pvTechnician:'technician',pvProcedure:'procedure',pvCertificate:'certificate',pvEquipment:'equipment',pvEquipmentSerial:'equipmentSerial',pvStandardId:'standardId',pvStandardCert:'standardCert',pvStandardU:'standardU',pvStandardK:'standardK',pvAmbientTemp:'ambientTemp',pvHumidity:'humidity',pvToleranceMode:'toleranceMode',pvToleranceValue:'toleranceValue',pvRule:'rule',pvNotes:'notes',pvReference:'reference'};for(const [id,key]of Object.entries(mapping))node(id).value=String(d[key]??'');}
let count=0;
async function test(name,fn){await fn();console.log('OK '+name);count++;}
(async()=>{
const native=P.parseCSV(csv);
await test('CSV Windows-1252 conserva acentos, tarefa, TAG e série com zero inicial',()=>{assert(csv.includes('SAÍDA'));assert.equal(native.session.task.id,'TESTE');assert.equal(native.session.instrument.tag,'TS1');assert.equal(native.session.instrument.serial,'029');assert.equal(native.session.instrument.manufacturer,'');});
await test('CSV reúne dois blocos de resultados sem importar metadados como medições',()=>{assert.equal(native.session.points.length,4);assert.equal(native.sections.length,2);assert.equal(native.session.points[0].phase,'as_found');assert.equal(native.session.points[2].phase,'as_left');assert(native.session.task.importWarnings.some(s=>s.includes('primeiro bloco')));});
await test('nominal, aplicado e instrumento têm mapeamentos distintos',()=>{const x=P.parseCSV(csv.replace('30,00;29,73;30,00;','31,00;29,73;30,10;'));near(x.session.points[0].nominal,31);near(x.session.points[0].ref,30.1);near(x.session.points[0].measured,29.73);near(C.evaluate(x.session).phaseResults.as_found.meanError,-.335);});
await test('erro absoluto e ERROR(%) não são confundidos com leitura',()=>{const p=native.session.points[0];near(p.originalError,-.27);near(p.originalErrorPercent,-.9);assert.equal(p.originalStatus,'PASS');near(p.measured,29.73);});
await test('1% READING é percentual da referência: 0,30 e 0,50 °C',()=>{assert.equal(native.session.tolerance.mode,'percent_reading');assert.equal(native.session.tolerance.value,1);const m=C.evaluate(native.session);near(m.points[0].tolerance,.3);near(m.points[1].tolerance,.5);});
await test('fase automática usa AS LEFT sem misturar as médias',()=>{const m=C.evaluate(native.session);assert.equal(m.selectedPhase,'as_left');near(m.summary.meanError,-.21);near(m.summary.maxError,-.23);near(m.phaseResults.as_found.meanError,-.285);assert.equal(m.summary.n,2);assert.equal(m.summary.passCount,2);});
await test('CSV não inventa data, responsável, ambiente ou incerteza',()=>{assert.equal(native.session.environment.date,'');assert.equal(native.session.environment.technician,'');assert.equal(native.session.environment.ambientTemp,'');assert.equal(native.session.environment.humidity,'');assert.equal(C.evaluate(native.session).budget.U,null);});
await test('certificados elétrico e de temperatura e vencimentos preservados',()=>{const s=native.session;assert.equal(s.standard.certificates.length,2);assert.equal(s.standard.certificates[1].number,'R4948.08.26');assert.equal(s.standard.dueDate,'2027-08-05');assert.equal(s.origin.serial,'012.08.25');assert.equal(s.task.referenceRange,'-25 TO 155  C');});
await test('leitor da interface importa CSV nativo sem mapeamento manual',async()=>{const source=await ctx.officialTest.readImportFile(file('TS1.csv',raw));assert.equal(source.kind,'session');populate(source);const saved=ctx.officialTest.sessionFromPreview();assert.equal(saved.points.length,4);assert.equal(saved.task.id,'TESTE');assert.equal(saved.standard.certificates.length,2);assert.equal(saved.origin.model,'TA-25N (155C)');assert.equal(saved.environment.ambientTemp,'');near(C.evaluate(saved).summary.meanError,-.21);node('pvPointsBody');ctx.officialTest.renderPreviewPoints();assert(node('pvPointsBody').innerHTML.includes('<strong class="text-pass">Conforme</strong>'));node('pvValidation');ctx.officialTest.updatePreviewDerived();assert(node('pvValidation').innerHTML.includes('O CSV nativo'));});
await test('número malformado, sobrecarga e linha incompleta são recusados',()=>{for(const bad of ['29abc','OVER','Infinity',''])assert.throws(()=>P.parseCSV(csv.replace('30,00;29,73;30,00;',`30,00;${bad};30,00;`)),/inválido/);assert.throws(()=>P.parseCSV(csv.replace('30,00;29,73;30,00;-0,27;-0,90; C;2; C;2;PASS','30,00;29,73;30,00')),/incompleta/);});
await test('quantidade AS LEFT divergente e resultado inválido são recusados',()=>{assert.throws(()=>P.parseCSV(csv.replace('POINTS ;2;','POINTS ;3;')),/AS LEFT/);assert.throws(()=>P.parseCSV(csv.replace(/;PASS(?=\r|\n|$)/,';MAYBE')),/resultado original/);});
await test('unidades divergentes e exatidão desconhecida não usam valores padrão',()=>{assert.throws(()=>P.parseCSV(csv.replace('; C;2; C;2;PASS',';mA;2; C;2;PASS')),/unidades divergentes/);assert.throws(()=>P.parseCSV(csv.replace('1 % READING','1 % MYSTERY')),/critério/);});
await test('nenhum truncamento acima de 1.000 pontos',()=>{const h=csv.indexOf('POINT;INSTRUMENT VALUE;'),header=csv.slice(h).split(/[\r\n]/)[0];const text=csv.slice(0,h)+header+'\n'+Array(1001).fill('30,00;29,73;30,00;-0,27;-0,90; C;2; C;2;PASS').join('\n');assert.throws(()=>P.parseCSV(text),/1.000/);});
await test('cabeçalho posterior malformado e tabela final ausente não descartam dados silenciosamente',()=>{assert.throws(()=>P.parseCSV(csv.replace(/POINT;INSTRUMENT VALUE;/g,'BAD;INSTRUMENT VALUE;')),/cabeçalho/);assert.throws(()=>P.parseCSV(csv+'\nRESULTS;'),/tabela após RESULTS/);});
await test('CSV genérico continua usando o leitor anterior',async()=>{assert.equal(P.parseCSV('Referencia;Indicado\n30;30.1'),null);const x=await ctx.officialTest.readImportFile(file('simples.csv',Buffer.from('Referencia;Indicado\n30;30.1')));assert.equal(x.kind,'table');assert.equal(C.rowsToPoints(x.parsed).length,1);});
const pdfjs=require(path.join(root,'assets/vendor/pdf.min.js'));pdfjs.GlobalWorkerOptions.workerSrc=path.join(root,'assets/vendor/pdf.worker.min.js');
ctx.pdfjsLib={GlobalWorkerOptions:{},getDocument(options){return pdfjs.getDocument(options);}};
const pdfSource=await ctx.officialTest.readImportFile(file('TS1.pdf',fs.readFileSync(pagesFile)));
await test('PDF oficial passa pelo pdf.js e leitor reais da interface',()=>{assert.equal(pdfSource.points.length,4);assert.equal(pdfSource.session.task.importFormat,'presys-pdf');assert.equal(pdfSource.sections.length,2);});
await test('PDF preserva data de execução, geração do documento e responsáveis por fase',()=>{const s=pdfSource.session;assert.equal(s.environment.date,'2016-11-29');assert.equal(s.environment.technician,'Vi Pe');assert.equal(s.task.emittedDate,'2026-11-17');assert.equal(s.task.createdDate,'');assert.equal(s.task.phaseDetails.as_found.date,'2016-11-29');assert.equal(s.task.phaseDetails.as_left.technician,'Vi Pe');});
await test('PDF não confunde certificado do padrão com número do relatório',()=>{const s=pdfSource.session;assert.equal(s.environment.certificate,'');assert.equal(s.standard.certificates.length,2);assert.equal(s.instrument.model,'');assert.equal(s.instrument.serial,'029');assert.equal(s.origin.serial,'12.08.25');});
await test('CSV e PDF têm as mesmas quatro leituras e resultados calculados',()=>{const a=native.session.points,b=pdfSource.points;for(let i=0;i<a.length;i++)for(const key of ['nominal','ref','measured','originalError','originalStatus','phase'])assert.equal(a[i][key],b[i][key]);near(pdfSource.points[2].originalErrorPercent,-.633);near(native.session.points[2].originalErrorPercent,-.63);near(C.evaluate(pdfSource.session).summary.meanError,-.21);});
await test('prévia mantém datas e certificados ao reconstruir a sessão',()=>{populate(pdfSource);const s=ctx.officialTest.sessionFromPreview();assert.equal(s.environment.date,'2016-11-29');assert.equal(s.task.emittedDate,'2026-11-17');assert.equal(s.standard.certificates.length,2);assert.equal(s.standard.dueDate,'2027-08-05');assert.equal(C.evaluate(s).budget.U,null);});
await test('prévia mantém critério de leitura original sem escolha explícita',()=>{const source={...pdfSource,session:C.clone(pdfSource.session),points:C.clone(pdfSource.points)};source.session.tolerance={mode:'percent_reading',value:1};populate(source);node('pvToleranceMode').value='';const before=C.evaluate(source.session).points[0].tolerance,saved=ctx.officialTest.sessionFromPreview();assert.equal(saved.tolerance.mode,'percent_reading');near(C.evaluate(saved).points[0].tolerance,before);});
await test('prévia simplificada preserva dados existentes e fundo de escala',()=>{const source={...pdfSource,session:C.clone(pdfSource.session),points:C.clone(pdfSource.points)};source.session.tolerance.fullScale=150;source.session.environment.procedure='DADO PRESERVADO';source.session.environment.humidity=47;populate(source);const saved=ctx.officialTest.sessionFromPreview();assert.equal(saved.tolerance.fullScale,150);assert.equal(saved.environment.procedure,'DADO PRESERVADO');assert.equal(saved.environment.humidity,47);assert.equal(saved.standard.certificates.length,2);});
await test('prévia omite apenas o aviso solicitado e mantém decisão por faixa de guarda',()=>{
 const source={...pdfSource,session:C.clone(pdfSource.session),points:C.clone(pdfSource.points)};source.session.task.uncertaintyStatus='unknown';source.session.task.importWarnings=['Aviso importante preservado'];source.session.decision.rule='guard_band';populate(source);node('pvValidation');ctx.officialTest.updatePreviewDerived();const html=node('pvValidation').innerHTML,saved=ctx.officialTest.sessionFromPreview(),metrics=C.evaluate(saved);assert(!html.includes('Incerteza não informada: U não declarada. Conformidade simples sem incorporar incerteza.'));assert(html.includes('Aviso importante preservado'));assert(html.includes('Inconclusivo'));assert.equal(metrics.budget.U,null);assert.equal(metrics.summary.conformity,'inconclusivo');assert(metrics.warnings.some(x=>x.includes('Incerteza não informada')));
});
await test('mapeamento oculta esperado e hora sem perder dados reconhecidos',async()=>{
 const source=await ctx.officialTest.readImportFile(file('mapeamento.csv',Buffer.from('Referencia;Indicado;Esperado;Hora\n50;50.2;50.1;10:30')));
 populate(source);node('previewBody');node('previewSubtitle');node('pvPointsBody');
 for(const [id,key] of [['pvMapRef','ref'],['pvMapMeasured','measured'],['pvMapDirection','direction'],['pvMapStability','stability']]) node(id).value=String(source.mapping[key]);
 node('pvDefaultDirection').value='up';ctx.officialTest.renderPreview();
 const html=node('previewBody').innerHTML;assert(!html.includes('pvMapExpected'));assert(!html.includes('pvMapTime'));
 const mapping=ctx.officialTest.currentMapping();assert.equal(mapping.expected,source.parsed.mapping.expected);assert.equal(mapping.time,source.parsed.mapping.time);
 ctx.officialTest.regeneratePreviewPoints(false);assert.equal(source.points[0].expected,50.1);assert.equal(source.points[0].time,'10:30');
 const session=C.defaultSession();session.points=source.points;near(C.evaluate(session).points[0].error,0.1);
});
await test('lista de sentido contém somente colunas reconhecíveis',()=>{
 const parsed={headers:['Ponto','Sentido','Referência (°C)','Indicado (°C)','Erro (°C)','Estabilidade (°C)','Nominal','Crit. Aceit.','Erro original'],rows:[['1','Subida','50','50.2','0.2','0.02','50','0.5','0.2']]};
 let html=ctx.officialTest.directionColumnOptions(parsed,1);assert(html.includes('— não usar —'));assert(html.includes('Coluna 2 · Sentido'));assert(!html.includes('Coluna 1 · Ponto'));assert(!html.includes('Coluna 3 · Referência'));assert(!html.includes('Coluna 6 · Estabilidade'));assert(!html.includes('Coluna 7 · Nominal'));
 const alternate={headers:['Referência','Leitura','Etapa','Direção auxiliar'],rows:[['20','20.1','',''],['30','30.1','descida','']]};
 html=ctx.officialTest.directionColumnOptions(alternate,-1);assert(html.includes('Coluna 3 · Etapa'));assert(html.includes('Coluna 4 · Direção auxiliar'));assert(!html.includes('Coluna 1 · Referência'));
 html=ctx.officialTest.directionColumnOptions({headers:['Campo personalizado'],rows:[['abc']]},0);assert(html.includes('Coluna 1 · Campo personalizado'));
});
await test('interface e relatório ocultam incerteza e preservam regra anterior',()=>{
 for(const rule of ['simple','guard_band','shared_risk']){
  const record=C.clone(pdfSource.session);record.decision.rule=rule;record.task.uncertaintyStatus='unknown';const metrics=C.evaluate(record);
  node('analysisCriterion');ctx.officialTest.renderCriterion(record,metrics,'°C');assert(!/incerteza|\bU\s*\(/i.test(node('analysisCriterion').innerHTML));
  node('report-paper');ctx.officialTest.setArchive({lab:{name:'Laboratório',logo:null},records:[record]},record.id);ctx.officialTest.renderReport();const html=node('report-paper').innerHTML;assert(!/incerteza|\bU\s*\(/i.test(html));
  if(rule!=='simple'){assert(html.includes('Critério anterior'));assert(!ctx.officialTest.ruleOptions('simple').some(o=>o.value===rule));assert(ctx.officialTest.ruleOptions(rule).some(o=>o.value===rule&&o.disabled));}
  const csv=C.sessionToCSV(record);assert(!/incerteza/i.test(csv));if(rule!=='simple')assert(csv.includes('AVISO LAB: CRITERIO ANTERIOR; USAR BACKUP JSON'));
 }
});
await test('CSV de critério anterior não é reimportado como aceitação simples',async()=>{
 const record=C.clone(pdfSource.session);record.decision.rule='guard_band';const csv=C.sessionToCSV(record);
 await assert.rejects(()=>ctx.officialTest.readImportFile(file('anterior.csv',Buffer.from(csv))),/backup JSON/);
});
await test('novo CSV genérico sem orçamento tem incerteza não declarada',async()=>{const source=await ctx.officialTest.readImportFile(file('generico.csv',Buffer.from('Referencia;Indicado\n30;30.1')));source.points=C.rowsToPoints(source.parsed);populate(source);const saved=ctx.officialTest.sessionFromPreview();assert.equal(saved.task.uncertaintyStatus,'unknown');assert.equal(C.evaluate(saved).budget.U,null);});
await test('relatório inclui as duas fases com quatro linhas numeradas e resultados originais',()=>{node('report-paper');ctx.officialTest.setArchive({lab:{name:'Laboratório',logo:null},records:[pdfSource.session]},pdfSource.session.id);ctx.officialTest.renderReport();const html=node('report-paper').innerHTML;for(const t of ['Resultados por fase','Erro original (%)','29/11/2016','17/11/2026','Vi Pe','29,73','49,70','29,81','49,77'])assert(html.includes(t),t);for(const t of ['R4947.08.26','R4948.08.26','Certificado do padrão','Referência de controle','Umidade relativa','Configuração, fases'])assert(!html.includes(t),t);assert.equal((ctx.TAManualUI.provenanceHTML(C.evaluate(pdfSource.session),true).match(/<strong class="text-pass">Conforme<\/strong>/g)||[]).length,4);});
await test('erro calculado usa encontrado menos esperado e preserva valor de origem',()=>{const session=C.defaultSession(),point={ref:30,measured:29.73,expected:'',originalError:-0.20};assert.equal(ctx.officialTest.formatPreviewPointError(point,session),'-0,2700');point.measured='30,5000';assert.equal(ctx.officialTest.formatPreviewPointError(point,session),'+0,5000');point.expected='30,2';assert.equal(ctx.officialTest.formatPreviewPointError(point,session),'+0,3000');assert.equal(point.originalError,-0.20);point.measured='inválido';assert.equal(ctx.officialTest.formatPreviewPointError(point,session),'—');});
await test('erro calculado respeita unidade do sinal e conversão linear',()=>{const session=C.defaultSession();session.instrument.rangeMin=0;session.instrument.rangeMax=100;session.measurement={mode:'linear',signalUnit:'mA',signalMin:4,signalMax:20};const point={ref:50,measured:12.16,expected:'',rawSignalUnit:'mA'};assert.equal(ctx.officialTest.formatPreviewPointError(point,session),'+0,1600');});
await test('erro na tabela acompanha edições sem alterar o erro importado',()=>{const source={...pdfSource,session:C.clone(pdfSource.session),points:C.clone(pdfSource.points)};populate(source);const output={textContent:''},row={getAttribute:()=>0,querySelector:()=>output},originalQuery=document.querySelectorAll;document.querySelectorAll=selector=>selector==='#pvPointsBody tr[data-point-index]'?[row]:[];try{ctx.officialTest.updatePreviewPointErrors(ctx.officialTest.sessionFromPreview());assert.equal(output.textContent,'-0,2700');source.points[0].measured=30.5;ctx.officialTest.updatePreviewPointErrors(ctx.officialTest.sessionFromPreview());assert.equal(output.textContent,'+0,5000');ctx.officialTest.onPreviewInput({target:{closest:()=>null,getAttribute:()=> 'originalError',value:'999'}});assert.equal(source.points[0].originalError,-0.27);}finally{document.querySelectorAll=originalQuery;}});
await test('erro calculado é somente leitura em todas as origens',()=>{for(const official of [true,false]){const html=ctx.TAManualUI.pointFields(pdfSource.points[0],0,official,'-0,2700');assert(html.includes('<output aria-label="Erro calculado"'));assert(html.includes('data-point-calculated-error>-0,2700</output>'));assert(!html.includes('<input type="text" aria-label="Erro calculado"'));assert(!html.includes('data-point-field="originalError"'));}});
await test('tela completa de conferência abre CSV, PDF, JSON e tabela genérica sem variável indefinida',async()=>{
 const csvSource=await ctx.officialTest.readImportFile(file('TS1.csv',raw));
 const generic=await ctx.officialTest.readImportFile(file('generico.csv',Buffer.from('Referencia;Indicado\n30;30.1')));
 generic.points=C.rowsToPoints(generic.parsed);
 const backup={kind:'session',fileName:'backup.json',session:C.defaultSession(),points:[]};
 for(const source of [csvSource,pdfSource,backup,generic]){
  populate(source);node('previewBody');node('previewSubtitle');node('pvPointsBody');
  assert.doesNotThrow(()=>ctx.officialTest.renderPreview(),source.fileName);
  const html=node('previewBody').innerHTML;
  assert(html.includes('Pontos identificados'));
  for(const removed of ['Configuração metrológica','Relatório / certificado','Procedimento / método','Certificado do padrão','Incerteza do padrão','Umidade relativa','Referência de controle','Técnico responsável']) assert(!html.includes(removed),removed);
  assert(html.includes('Responsável pela Calibração'));
  assert(html.includes('Data da calibração *'));
  assert(html.includes('<output id="pvToleranceUnit"'));assert(!html.includes('<input id="pvToleranceUnit"'));
  assert(/id="pvDate" type="date" required aria-required="true"/.test(html));
  const table=html.match(/<table class="data-table points-preview-table">([\s\S]*?)<\/table>/)[1];
  assert(!table.includes('<th>Esperado</th>'));
  assert(!table.includes('<th>Estabilidade</th>'));
  assert(!table.includes('<th>Nominal</th>'));
  assert(!table.includes('Crit. aceit. por ponto'));
  assert.equal((table.match(/<th(?:\s|>)/g)||[]).length,source.session?.task.importFormat?10:8);
  const row=node('pvPointsBody').innerHTML.match(/<tr data-point-index="0">([\s\S]*?)<\/tr>/);
  if(row)assert.equal((row[1].match(/<td(?:\s|>)/g)||[]).length,source.session?.task.importFormat?10:8);

  assert.equal(html.includes('<th>Resultado original</th>'),!!source.session?.task.importFormat);
  if(source.session?.task.importFormat)assert(!html.includes('Certificado elétrico'));
 }
});
await test('resultados originais usam rótulos e cores sem alterar PASS/FAIL armazenado',()=>{
 const pass=ctx.TAManualUI.pointFields({originalStatus:'PASS'},0,true);
 const fail=ctx.TAManualUI.pointFields({originalStatus:'FAIL'},0,true);
 assert(pass.includes('<strong class="text-pass">Conforme</strong>'));
 assert(fail.includes('<strong class="text-fail">Não conforme</strong>'));
 assert(!pass.includes('>PASS<'));assert(!fail.includes('>FAIL<'));
 assert(ctx.TAManualUI.pointFields({},0,true).includes('<span class="muted">—</span>'));
 assert.equal(pdfSource.points[0].originalStatus,'PASS');
});
await test('colunas removidas preservam valores existentes na sessão',()=>{
 const source={...pdfSource,session:C.clone(pdfSource.session),points:C.clone(pdfSource.points)};
 Object.assign(source.points[0],{expected:30,stability:.02,pointTolerance:.3});
 populate(source);ctx.officialTest.renderPreview();const s=ctx.officialTest.sessionFromPreview();
 assert.equal(s.points[0].expected,30);assert.equal(s.points[0].stability,.02);assert.equal(s.points[0].pointTolerance,.3);
 const html=node('pvPointsBody').innerHTML;
 for(const field of ['expected','stability','pointTolerance'])assert(!html.includes('data-point-field="'+field+'"'));
});
await test('data informada pelo usuário completa CSV sem substituir a data do PDF',()=>{
 node('importDate').value='2026-11-17';
 populate({kind:'session',session:native.session,points:native.session.points,fileName:'TS1.csv'});assert.equal(node('pvDate').value,'2026-11-17');
 populate(pdfSource);assert.equal(node('pvDate').value,'2016-11-29');node('importDate').value='';
});
await test('CSV com data explícita preenche a calibração sem usar vencimento ou data de hoje',()=>{
 const dated=csv.replace('TAG;TS1','DATA DE CALIBRAÇÃO;29/02/2024\nTAG;TS1');
 const result=P.parseCSV(dated);assert.equal(result.session.environment.date,'2024-02-29');assert.equal(result.metadata.date,'2024-02-29');
 assert.equal(result.session.standard.dueDate,'2027-08-05');
 populate({...result,kind:'session',points:result.session.points,fileName:'datado.csv'});assert.equal(node('pvDate').value,'2024-02-29');
 assert(!result.session.task.importWarnings.some(s=>s.includes('O CSV nativo')));
 assert.equal(P.parseCSV(csv).session.environment.date,'');
});
await test('datas explícitas inválidas ou conflitantes não são aceitas',()=>{
 for(const value of ['29/02/2025','30/02/2026','2026-13-17','','17/11/2026xyz'])assert.throws(()=>P.parseCSV(csv.replace('TAG;TS1','DATA DE CALIBRAÇÃO;'+value+'\nTAG;TS1')),/data inválida/);
 assert.throws(()=>P.parseCSV(csv.replace('TAG;TS1','DATA DE CALIBRAÇÃO;01/01/2026\nDATA DE CALIBRAÇÃO;02/01/2026\nTAG;TS1')),/datas de calibração divergentes/);
});
await test('relatório sem divergências contém oito colunas, sem pares duplicados',()=>{
 const s=pdfSource.session,before=JSON.stringify(s),m=C.evaluate(s),html=ctx.TAManualUI.provenanceHTML(m,true);
 const headers=Array.from(html.matchAll(/<th class="center">([^<]+)<\/th>/g),m=>m[1]);
 assert.deepEqual(headers,['Ponto','Fase','Referência','Encontrado','Erro','Erro original (%)','Tolerância','Resultado']);
 for(const row of html.matchAll(/<tr>([\s\S]*?)<\/tr>/g))if(row[1].includes('<td'))assert.equal((row[1].match(/<td /g)||[]).length,8);
 assert.equal((html.match(/<strong class="text-pass">Conforme<\/strong>/g)||[]).length,4);
 assert.equal(JSON.stringify(s),before);near(C.evaluate(s).summary.meanError,m.summary.meanError);
});
await test('erro e resultado originais permanecem quando há divergência, sem exibir nominal',()=>{
 const s=C.clone(pdfSource.session);s.points[0].nominal=31;s.points[2].measured=35;
 const html=ctx.TAManualUI.provenanceHTML(C.evaluate(s),true);
 for(const h of ['Erro original','Resultado original'])assert(html.includes('<th class="center">'+h+'</th>'));assert(!html.includes('<th class="center">Nominal</th>'));assert.equal(s.points[0].nominal,31);
 assert(html.includes('<strong class="text-fail">Não conforme</strong>'));
 assert(html.includes('+5,000 °C'));assert(html.includes('-0,190 °C'));
 assert.equal(s.points[2].originalStatus,'PASS');assert.equal(s.points[2].originalError,-.19);
});
await test('guard-band mantém resultado original distinto e conversão preserva sinais com outra unidade',()=>{
 const s=C.clone(pdfSource.session);s.decision.rule='guard_band';
 let html=ctx.TAManualUI.provenanceHTML(C.evaluate(s),true);
 assert(html.includes('<th class="center">Resultado original</th>'));assert(html.includes('Inconclusivo'));
 const linear=C.clone(pdfSource.session);linear.measurement={mode:'linear',signalUnit:'mA',signalMin:4,signalMax:20};
 linear.points=linear.points.slice(0,1);linear.points[0].measured=4.16;linear.points[0].rawSignalUnit='mA';linear.points[0].originalError=.16;
 html=ctx.TAManualUI.provenanceHTML(C.evaluate(linear),true);
 assert(html.includes('<th class="center">Sinal esperado</th>'));assert(html.includes('<th class="center">Sinal obtido</th>'));assert(html.includes('<th class="center">Erro original</th>'));assert(html.includes('mA'));
});
await test('resultado original não substitui recálculo após edição',()=>{const s=C.clone(pdfSource.session);s.points[2].measured=35;const m=C.evaluate(s);assert.equal(m.points[0].originalStatus,'PASS');assert.equal(m.points[0].status,'fail');assert(m.warnings.some(s=>s.includes('difere do resultado original')));});
await test('guard-band sem incerteza continua inconclusivo',()=>{const s=C.clone(pdfSource.session);s.decision.rule='guard_band';assert.equal(C.evaluate(s).summary.conformity,'inconclusivo');});
await test('exportação CSV preserva ambas fases, erros percentuais e resultados originais',()=>{const out=C.sessionToCSV(pdfSource.session),pts=C.rowsToPoints(C.parseTable(out));assert(!out.includes('Calibracao nominal'));assert.equal(pts.length,4);assert.equal(pts[2].originalStatus,'PASS');near(C.toNumber(pts[2].originalErrorPercent),-.633);assert.equal(pts[2].phase,'as_left');});
await test('backup JSON conserva rastreabilidade completa',()=>{const s=C.normalizeSession(JSON.parse(JSON.stringify(pdfSource.session)));assert.equal(s.task.emittedDate,'2026-11-17');assert.equal(s.standard.certificates.length,2);assert.equal(s.points[2].originalStatus,'PASS');});
console.log(count+' testes oficiais passaram.');
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
