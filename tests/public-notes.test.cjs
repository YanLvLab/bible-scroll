/* Offline integration tests. Every network call is intercepted; no GitHub credentials or writes. */
const test=require('node:test'), assert=require('node:assert/strict'), vm=require('node:vm'), fs=require('node:fs'), path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
class FakeElement {
  constructor(tag='div',cls='',text=''){this.tag=tag;this.className=cls;this.textContent=text;this.children=[];this.dataset={};this.style={};this.value='';this.checked=false;this.hidden=false;this.open=false;this.disabled=false;this.events={};this.attrs={};this.scrollTop=0;this.classList={add(){},remove(){},contains(){return false}}}
  append(...nodes){this.children.push(...nodes)} prepend(...nodes){this.children.unshift(...nodes)}
  replaceChildren(...nodes){this.children=nodes}
  get childElementCount(){return this.children.length}
  setAttribute(k,v){this.attrs[k]=String(v)}
  addEventListener(k,fn){(this.events[k]??=[]).push(fn)}
  async fire(k,event={}){const e={preventDefault(){},target:this,...event};for(let fn of this.events[k]||[])await fn(e);if(this['on'+k])await this['on'+k](e)}
  showModal(){this.open=true} close(){this.open=false} focus(){} scrollIntoView(){} click(){return this.fire('click')}
  flatten(){return [this,...this.children.flatMap(c=>c?.flatten?.()||[])]}
  querySelectorAll(){return []} getBoundingClientRect(){return {top:0,bottom:0}}
}
const SH='9736462996c4b41161f8bc2806580fc987f351c90b809a0dc338137ce61a9051';
const ROOT='https://api.github.com', CONTENT='/repos/YanLvLab/bible-scroll/contents/reader/public-notes.json';
const draft={source:SH,book:1,chapter:1,verse:2,verseLabel:'2',page:23,quote:'原文选段'};
const iso='2026-12-30T08:00:00.000Z';
function record(id='a', body='公开记录',rev=id+'-revision'){return {...draft,id,rev,body,created:iso,updated:iso}}
function env(initial=[],sharedStorage=null){
  const state={remote:{schema:'bible-scroll.public-notes.v1',author:'YanLvLab',notes:initial.slice()},sha:'sha-0',version:0,puts:[],calls:[],login:'YanLvLab',id:154962813,repoPush:true,putHook:null,storage:{'bible-scroll:journal':JSON.stringify([{...draft,id:'private',body:'访客私密旧笔记',created:iso,updated:iso}])}};
  if(sharedStorage)state.storage=sharedStorage;
  const change=()=>state.sha='sha-'+(++state.version);
  const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json'}});
  const network=async(url,options={})=>{
    let request={url,method:options.method||'GET',headers:options.headers||{},body:options.body};state.calls.push(request);
    if(url==='public-notes.json')return json(state.remote);
    assert.ok(url.startsWith(ROOT));assert.ok(request.headers.Authorization?.startsWith('Bearer github_pat_'));
    let endpoint=url.slice(ROOT.length);
    if(endpoint==='/user')return json({login:state.login,id:state.id});
    if(endpoint==='/repos/YanLvLab/bible-scroll')return json({full_name:'YanLvLab/bible-scroll',owner:{id:154962813},private:false,default_branch:'main',permissions:{push:state.repoPush}});
    if(endpoint===CONTENT+'?ref=main')return json({type:'file',encoding:'base64',sha:state.sha,content:Buffer.from(JSON.stringify(state.remote)).toString('base64')});
    if(endpoint===CONTENT&&request.method==='PUT'){
      const body=JSON.parse(request.body);state.puts.push(body);
      const custom=state.putHook?.(body,{state,change,json});if(custom!==undefined)return custom;
      if(body.sha!==state.sha)return json({},409);
      state.remote=JSON.parse(Buffer.from(body.content,'base64').toString('utf8'));change();return json({content:{sha:state.sha}});
    }
    throw Error('Unexpected network access');
  };
  const ids=new Map(),$=id=>{if(!ids.has(id))ids.set(id,new FakeElement());return ids.get(id)};
  const win=new FakeElement(),doc=new FakeElement();win.scrollTo=()=>{};const storage={getItem:k=>state.storage[k]??null,setItem:(k,v)=>state.storage[k]=v};
  const page={blocks:[[[['1','verse'],['第一节','text'],['2','verse'],['第二节','text']]]],links:[]},book={id:1,name:'创世纪'},chapter={book,chapter:1,start:23,end:23};
  const data={source:{sha256:SH},books:[book],pages:Array(23).fill(page)};
  const ctx={console,window:win,document:doc,$,data, page:23,pageIndex:{23:chapter},prefs:{comics:false,notes:true},mode:'read',tab:'notes',scrollY:0,
    fetch:network,Response,TextDecoder,TextEncoder,btoa,atob,crypto:require('node:crypto').webcrypto,
    readLocal:(k,f)=>{try{return JSON.parse(storage.getItem('bible-scroll:'+k))??f}catch{return f}},saveLocal(){},localStorage:storage,
    el:(tag,cls,text)=>new FakeElement(tag,cls,text),button:(text,fn,cls)=>{let e=new FakeElement('button',cls,text);e.onclick=fn;return e},
    render(){},renderNav(){},scrollTo(){},getSelection(){return {removeAllRanges(){}}},toast:m=>state.lastToast=m,
    confirm:()=>true,verseRange:s=>s[1]==='verse'?{first:+s[0],last:+s[0],label:s[0]}:null,makeSpan:(p,s)=>new FakeElement('span','',s[0]),comics:[],navigate:(...a)=>state.navigation=a,
    setTimeout,clearTimeout,requestAnimationFrame:()=>1, URL, Blob,innerHeight:900};
  const context=vm.createContext(ctx);vm.runInContext(read('reader/public-notes.js'),context);vm.runInContext(read('reader/enhancements.js'),context);
  const run=code=>vm.runInContext(code,context);
  function nav(which){run(`journalFilter='${which}'`);return run("(()=>{let n=el('div');renderJournalNav(n);return n})()")}
  function chapterDom(){return run("numberStudyNotes();renderChapter(pageIndex[23])")}
  return {state,change,context,run,$,nav,chapterDom,win,token:'github_pat_TEST_ONLY'};
}
const auth=async e=>{await e.run(`publicNotebook.connect('${e.token}')`);assert.equal(e.run('publicNotebook.state().connected'),true)};
test('guest fetch is same-origin, public passage and list readonly; private form stays local',async()=>{
  const e=env([record()]);await e.run('publicNotebook.load()');
  assert.equal(e.state.calls.length,1);assert.equal(e.state.calls[0].headers.Authorization,undefined);
  let rows=e.chapterDom().children;let verse=rows.find(n=>String(n.dataset.verse)==='2');
  const markers=verse.children.filter(n=>n.className.startsWith('study-marker'));assert.equal(markers.length,1);assert.equal(markers[0].textContent,'1');
  e.run("renderStudyPanel()");
  let cards=e.$('study-body').children.filter(n=>n.dataset.visibility);assert.equal(cards.length,1);assert.equal(cards[0].dataset.visibility,'mixed');
  let pub=cards[0].children.find(n=>n.dataset.visibility==='public');assert.ok(pub.flatten().some(n=>n.textContent==='YanLvLab'));assert.ok(!pub.flatten().some(n=>n.textContent==='编辑'));
  assert.ok(e.nav('public').flatten().some(n=>n.textContent==='公开记录'));assert.ok(!e.nav('public').flatten().some(n=>n.textContent==='访客私密旧笔记'));
  e.run(`openNote(${JSON.stringify(draft)})`);assert.ok(!read('reader/index.html').includes('id="owner-connect"'));
  e.$('note-body').value='仅当前访客可见';await e.$('note-form').fire('submit');
  assert.equal(e.state.calls.length,1);assert.ok(e.state.storage['bible-scroll:journal'].includes('仅当前访客可见'));
  await assert.rejects(e.run(`publicNotebook.publish(${JSON.stringify(draft)},'不能发布',false)`),/先连接/);
});
test('owner identity and repo push checks reject all writes for wrong account',async()=>{
  const e=env();e.state.login='other';e.state.id=1;
  await assert.rejects(e.run(`publicNotebook.connect('${e.token}')`),/不是画卷馆主/);
  e.state.login='YanLvLab';e.state.id=154962813;e.state.repoPush=false;
  await assert.rejects(e.run(`publicNotebook.connect('${e.token}')`),/写入权限/);
  assert.equal(e.state.puts.length,0);assert.equal(e.run('publicNotebook.state().connected'),false);
  assert.ok(!JSON.stringify(e.state.storage).includes(e.token));
});
test('reader only saves locally even if legacy API is connected; explicit API publication preserves privacy',async()=>{
  const e=env();await auth(e);assert.equal(e.state.puts.length,0);
  e.run(`openNote(${JSON.stringify(draft)})`);
  e.$('note-body').value='馆主也能保持私密';await e.$('note-form').fire('submit');assert.equal(e.state.puts.length,0);
  await e.run(`publicNotebook.publish(${JSON.stringify(draft)},'神父课程公开摘要：信仰与理性',false)`);
  assert.equal(e.state.puts.length,1);assert.equal(e.state.remote.notes.length,1);
  const decoded=Buffer.from(e.state.puts[0].content,'base64').toString('utf8');
  assert.ok(!decoded.includes('访客私密旧笔记')&&!decoded.includes('馆主也能保持私密')&&!decoded.includes(e.token));
  assert.ok(!JSON.stringify(e.state.storage).includes(e.token));assert.ok(!JSON.stringify(e.state.storage).includes('神父课程公开摘要'));
  e.run("renderStudyPanel()");
  const pub=e.$('study-body').flatten().find(n=>n.tag==='article'&&n.dataset.visibility==='public');
  assert.ok(pub);assert.ok(!pub.flatten().some(n=>n.textContent==='编辑'));
  e.run('publicNotebook.disconnect()');assert.equal(e.run('publicNotebook.state().connected'),false);
});
test('optimistic edit preserves concurrent unrelated notes; stale edit/delete cannot overwrite or resurrect',async()=>{
  const e=env([record()]);await auth(e);let original=e.run('publicNotebook.all()[0]');
  e.state.putHook=(body,{state,change,json})=>{state.putHook=null;state.remote.notes.push(record('parallel','另一设备新增'));change();return json({},409)};
  const updated=await e.run(`publicNotebook.publish(${JSON.stringify(original)},'编辑后',true)`);assert.equal(e.state.remote.notes.length,2);assert.equal(e.state.remote.notes.find(n=>n.id==='a').body,'编辑后');assert.notEqual(updated.rev,original.rev);
  await assert.rejects(e.run(`publicNotebook.publish(${JSON.stringify(original)},'旧版本覆盖',true)`),/其他设备编辑/);
  await assert.rejects(e.run(`publicNotebook.remove(${JSON.stringify(original)})`),/其他设备编辑/);
  await e.run(`publicNotebook.remove(${JSON.stringify(updated)})`);
  assert.deepEqual(e.state.remote.notes.map(n=>n.id),['parallel']);
  await assert.rejects(e.run(`publicNotebook.publish(${JSON.stringify(updated)},'不允许复活',true)`),/其他设备编辑或删除/);
});
test('403 denial no retry; ambiguous accepted write is detected by read-only verification',async()=>{
  const e=env();await auth(e);
  e.state.putHook=(body,{json})=>json({},403);
  await assert.rejects(e.run(`publicNotebook.publish(${JSON.stringify(draft)},'权限失败',false)`),/缺少权限/);
  assert.equal(e.state.puts.length,1);assert.equal(e.state.remote.notes.length,0);
  e.state.putHook=(body,{state,change})=>{state.remote=JSON.parse(Buffer.from(body.content,'base64').toString('utf8'));change();throw Error('connection lost after commit')};
  await e.run(`publicNotebook.publish(${JSON.stringify(draft)},'不重复发布',false)`);assert.equal(e.state.puts.length,2);assert.equal(e.state.remote.notes.length,1);
});

test('same original footnote number merges all paragraphs and consecutive-page continuations',()=>{
  const e=env();
  const pages=[
    {blocks:[[[['①A','note']]],[[['more A','note']]],[[['②B','note']]]]},
    {blocks:[[[['continued B','note']]],[[['①C','note']]],[[['more C','note']]]]},
    {blocks:[[[['body','text']]]]},
    {blocks:[[[['unlabelled note','note']]]]}
  ];
  const idx=e.run(`buildFootnoteIndex({pages:${JSON.stringify(pages)}})`);
  assert.equal(idx.get(1).length,2);assert.equal(idx.get(2).length,2);
  assert.equal(idx.get(1)[0].paragraphs.length,2);
  assert.equal(idx.get(1)[1],idx.get(2)[0]);
  assert.equal(idx.get(1)[1].paragraphs.length,2);
  assert.equal(idx.get(2)[1].label,'①');
  assert.equal(idx.get(2)[1].paragraphs.length,2);
  assert.equal(idx.get(3),undefined);assert.equal(idx.get(4)[0].label,'');
});
test('real Bible source: creation annotation spans two pages in one numbered group',()=>{
  const zlib=require('node:zlib'),e=env();
  const bytes=Buffer.concat(Array.from({length:8},(_,i)=>fs.readFileSync(path.join(root,'reader/data/part-'+String(i+1).padStart(2,'0')+'.bin'))));
  const d=JSON.parse(zlib.gunzipSync(bytes));e.context.realPages=d.pages;
  const idx=e.run('buildFootnoteIndex({pages:realPages})');
  const first=idx.get(23);assert.equal(first.length,1);assert.equal(first[0].label,'①');assert.equal(first[0].paragraphs.length,9);
  assert.equal(first[0].start,23);assert.equal(first[0].end,24);assert.equal(idx.get(24)[0],first[0]);
  assert.equal(idx.get(27).length,1);assert.notEqual(idx.get(27)[0],first[0]);
  const all=[...new Set([...idx.values()].flat())];
  const expected=d.pages.reduce((count,p)=>count+p.blocks.filter(block=>block.flat().some(s=>s[1]==='note'&&s[0].trim())).length,0);
  assert.equal(all.reduce((n,g)=>n+g.paragraphs.length,0),expected);
});

test('unified annotation rail renders original footnotes and local/public journal groups without a tab switch',async()=>{
  const e=env([record()]);await e.run('publicNotebook.load()');
  e.run("data.pages[22]={blocks:[[[['①原文注释','note']]],[[['续文','note']]]],links:[]};footnoteSource=null;studySig='';renderStudyPanel()");
  const cards=e.$('study-body').children;
  assert.equal(cards.filter(n=>n.className.startsWith('study-footnote')).length,1);
  assert.equal(cards.filter(n=>n.className.startsWith('journal-note')).length,1);
  assert.ok(!read('reader/index.html').includes('id=\"study-footnotes\"'));
});

test('two already-open readers can save different notes without overwriting the other',async()=>{
  const a=env(),b=env([],a.state.storage);
  for(const [e,body] of [[a,'reader note'],[b,'preview note']]){
    e.run(`openNote(${JSON.stringify(draft)})`);
    e.$('note-body').value=body;
    await e.$('note-form').fire('submit');
  }
  assert.deepEqual(JSON.parse(a.state.storage['bible-scroll:journal']).map(n=>n.body),['访客私密旧笔记','reader note','preview note']);
});
test('storage changes refresh the journal without replacing a draft; stale edits and deletes are blocked',async()=>{
  const a=env(),b=env([],a.state.storage);
  const original=a.run('journal[0]');
  a.run('openNote(journal[0])');b.run('openNote(journal[0])');
  a.$('note-body').value='修改后的笔记';
  b.$('note-body').value='仍在输入的草稿';
  await a.$('note-form').fire('submit');
  await b.win.fire('storage',{key:'bible-scroll:journal'});
  assert.equal(b.run('journal[0].body'),'修改后的笔记');
  assert.equal(b.$('note-body').value,'仍在输入的草稿');
  await b.$('note-form').fire('submit');
  assert.ok(b.$('note-dialog').open);
  assert.equal(b.$('note-body').value,'仍在输入的草稿');
  assert.match(b.state.lastToast,/其他窗口/);
  assert.match(b.$('note-visibility').textContent,/当前输入仍保留/);
  await b.run(`deleteNote(${JSON.stringify(original)})`);
  assert.equal(JSON.parse(a.state.storage['bible-scroll:journal'])[0].body,'修改后的笔记');
  await a.run('deleteNote(journal[0])');
  await b.$('note-form').fire('submit');
  assert.deepEqual(JSON.parse(a.state.storage['bible-scroll:journal']),[]);
  b.run('openNote('+JSON.stringify(draft)+')');
  b.$('note-body').value='新的笔记';
  await b.$('note-form').fire('submit');
  assert.deepEqual(JSON.parse(a.state.storage['bible-scroll:journal']).map(n=>n.body),['新的笔记']);
});
test('export from a stale reader includes fresh storage and import merges without dropping later notes',async()=>{
  const a=env(),b=env([],a.state.storage);
  a.run('openNote('+JSON.stringify(draft)+')');a.$('note-body').value='新笔记';await a.$('note-form').fire('submit');
  let downloaded;b.context.URL={createObjectURL:blob=>{downloaded=blob;return 'blob:test'},revokeObjectURL(){}};
  b.context.setTimeout=()=>0;
  b.run('exportLocalJournal()');
  let backup=JSON.parse(await downloaded.text());
  assert.equal(backup.schema,'bible-scroll.notes.v1');
  assert.deepEqual(backup.notes.map(n=>n.body),['访客私密旧笔记','新笔记']);
  a.run('openNote('+JSON.stringify(draft)+')');a.$('note-body').value='之后新增';await a.$('note-form').fire('submit');
  backup.notes.push(record('imported','导入笔记'));
  b.$('note-import').files=[{size:123,text:async()=>JSON.stringify(backup)}];
  await b.$('note-import').fire('change');
  assert.deepEqual(JSON.parse(a.state.storage['bible-scroll:journal']).map(n=>n.body),['访客私密旧笔记','新笔记','之后新增','导入笔记']);
});
test('same-origin Web Locks serialize concurrent saves; corrupt data is not overwritten',async()=>{
  const a=env(),b=env([],a.state.storage);
  let queue=Promise.resolve(),calls=0;
  const locks={request:(name,fn)=>{assert.equal(name,'bible-scroll:journal');calls++;const next=queue.then(fn);queue=next.catch(()=>{});return next}};
  for(const e of [a,b]){e.context.navigator={locks};e.run('openNote('+JSON.stringify(draft)+')');e.$('note-body').value=e===a?'同时 A':'同时 B'}
  await Promise.all([a.$('note-form').fire('submit'),b.$('note-form').fire('submit')]);
  assert.equal(calls,2);
  assert.deepEqual(JSON.parse(a.state.storage['bible-scroll:journal']).map(n=>n.body),['访客私密旧笔记','同时 A','同时 B']);
  a.state.storage['bible-scroll:journal']='invalid JSON';
  a.run('openNote('+JSON.stringify(draft)+')');a.$('note-body').value='不可覆盖损坏数据';
  await a.$('note-form').fire('submit');
  assert.equal(a.state.storage['bible-scroll:journal'],'invalid JSON');
  assert.ok(a.$('note-dialog').open);
});
