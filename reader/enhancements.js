/* Verse-level comic anchors, private browser journal and optional owner notebook.
   Guests' private notes never leave the browser. Public notebook writes are explicit. */
let sceneAnchors=[];
let journal=readLocal('journal',[]);
let noteDraft=null, contextDraft=null, selectionDraft=null, activeComic=null, selectionTimer;
if(!Array.isArray(journal))journal=[];
let journalFilter='private',publicRevision='',noteSaving=false;
const composedNotes=()=>[...journal.map(n=>({...n,_isPublic:false})),...publicNotebook.all()];
const noteKey=n=>(n._isPublic?'public:':'private:')+n.id;
function syncNoteVisibility(){
  const state=publicNotebook.state(),editing=!!noteDraft?._isPublic;
  $('note-public-choice').hidden=!state.connected||editing;
  $('note-public').disabled=!state.connected||editing||noteSaving;
  $('note-visibility').textContent=editing?'编辑将同步到公开仓库，所有访客均可阅读。':
    $('note-public').checked?(noteDraft?.id&&!editing?'以新公开札记发布；原本机笔记保留不变。公开内容将留在 GitHub 历史中。':'这条笔记会对所有访客公开；提交历史中也将保留内容。'):'这条笔记仅保存在你的浏览器。';
  $('note-save').textContent=noteSaving?'正在同步…':editing||$('note-public').checked?'公开并同步':'保存本机笔记';
  $('note-save').disabled=noteSaving;$('note-cancel').disabled=noteSaving;
}
function refreshPublicNotebookUI(){
  const state=publicNotebook.state();
  $('owner-connect').disabled=state.busy;
  $('owner-connect').textContent=state.connected?'馆主已连接 · 断开':'馆主连接 GitHub';
  $('owner-state-line').textContent=state.busy?'正在验证或同步公开笔记…':state.connected?'馆主模式 · 仅勾选的笔记会公开':'访客模式 · 个人笔记仅本机保存';
  $('owner-submit').disabled=state.busy;$('owner-cancel').disabled=state.busy;
  if(!state.connected)$('note-public').checked=false;
  if($('note-dialog').open)syncNoteVisibility();
  const signature=JSON.stringify([state.connected,publicNotebook.all().map(n=>[n.id,n.rev])]);
  if(data&&signature!==publicRevision){publicRevision=signature;let y=scrollY;render(false);scrollTo(0,y)}
  if(data&&tab==='notes')renderNav();
}
$('owner-connect').onclick=()=>{
  if(publicNotebook.state().connected){publicNotebook.disconnect();toast('GitHub 已断开。');return}
  $('owner-token').value='';$('owner-dialog-status').textContent='';$('owner-dialog').showModal();$('owner-token').focus();
};
$('owner-cancel').onclick=()=>{$('owner-token').value='';$('owner-dialog').close()};
$('owner-dialog').addEventListener('close',()=>{$('owner-token').value=''});
$('owner-dialog').addEventListener('cancel',e=>{if(publicNotebook.state().busy)e.preventDefault()});
$('owner-form').addEventListener('submit',async e=>{
  e.preventDefault();if(publicNotebook.state().busy)return;
  let key=$('owner-token').value.trim();$('owner-token').value='';$('owner-dialog-status').textContent='正在核验账号和仓库访问权限…';
  try{await publicNotebook.connect(key);$('owner-dialog').close();toast('馆主身份已核验。新笔记可逐条选择公开。')}
  catch(error){$('owner-dialog-status').textContent=error.message;$('owner-token').focus()}
  finally{key=''}
});
$('note-public').onchange=syncNoteVisibility;
$('note-dialog').addEventListener('cancel',e=>{if(noteSaving)e.preventDefault()});
window.addEventListener('DOMContentLoaded',()=>publicNotebook.load());

prefs.comics=prefs.comics!==false;
function syncComicToggle(){
  $('comic-toggle').textContent=prefs.comics?'图文伴读':'纯经文';
  $('comic-toggle').setAttribute('aria-pressed',String(prefs.comics));
  $('comic-toggle').disabled=!data||mode==='source';
}
$('comic-toggle').onclick=()=>{prefs.comics=!prefs.comics;saveLocal('prefs',prefs);syncComicToggle();if(data){let y=window.scrollY;render(false);window.scrollTo(0,y)}};
const textForNote=s=>String(s||'').trim();
function referenceFor(d){
  const b=data?.books.find(b=>b.id===d.book);
  return b&&d.chapter?b.name+' '+d.chapter+(d.verse?':'+(d.verseLabel||d.verse):' 章')+' · PDF '+d.page: 'PDF '+d.page+' 页';
}
function makeNoteDraft(target,selection){
  const row=target?.closest('.verse-row,.preface,.chapter-subtitle,.scripture .para');
  if(!row)return null;
  const section=target.closest('.page');
  let n=Number(row.dataset.page)||Number(section?.id?.replace('page-',''))||page;
  const info=pageIndex[n],number=Number(row.dataset.verse)||0;
  const quote=textForNote(selection||row.querySelector('.verse-text')?.textContent||row.textContent);
  if(!quote)return null;
  return {source:data.source.sha256,book:info?.book.id||0,chapter:info?.chapter||0,verse:number,verseLabel:row.dataset.verseLabel||String(number),page:n,quote:quote.slice(0,5000)};
}
function selectionNoteDraft(){
  const sel=getSelection();
  if(!sel||sel.isCollapsed||!textForNote(sel.toString())||!sel.rangeCount)return null;
  const r=sel.getRangeAt(0);
  let start=r.startContainer.nodeType===1?r.startContainer:r.startContainer.parentElement;
  let end=r.endContainer.nodeType===1?r.endContainer:r.endContainer.parentElement;
  if(!start?.closest('.chapter-flow,.scripture')||!end?.closest('.chapter-flow,.scripture'))return null;
  return makeNoteDraft(start,sel.toString());
}
function openNote(d){
  if(!d)return;
  if(d._isPublic&&!publicNotebook.state().connected){toast('仅馆主可修改公开笔记。');return}
  $('context-menu').hidden=true;$('selection-note').hidden=true;
  noteDraft={...d};$('note-public').checked=false;noteSaving=false;syncNoteVisibility();
  $('note-title').textContent=d._isPublic?'编辑公开笔记':d.id?'编辑本机笔记':'插入笔记';
  $('note-reference').textContent=referenceFor(d);
  $('note-quote').textContent=d.quote||'本页默想';$('note-body').value=d.body||'';
  $('note-dialog').showModal();$('note-body').focus();
}
function currentPageDraft(){
  const e=pageIndex[page];const rows=[...document.querySelectorAll('.verse-row,.scripture .para')];const first=rows.find(row=>row.getBoundingClientRect().bottom>Math.max(100,innerHeight*.25))||rows[0];
  return selectionNoteDraft()||makeNoteDraft(first)||{source:data.source.sha256,book:e?.book.id||0,chapter:e?.chapter||0,verse:0,page,quote:labelPage(page)};
}
$('new-note').onclick=()=>{if(data)openNote(currentPageDraft())};
$('note-cancel').onclick=()=>$('note-dialog').close();
function persistJournal(){
  try{localStorage.setItem('bible-scroll:journal',JSON.stringify(journal));return true}
  catch{toast('本机存储空间不足。请先导出笔记备份。');return false}
}
$('note-form').addEventListener('submit',async event=>{
  event.preventDefault();if(!noteDraft||noteSaving)return;
  const body=$('note-body').value.trim();if(!body){$('note-body').focus();return}
  if(noteDraft._isPublic||$('note-public').checked){
    if(!publicNotebook.state().connected){toast('请先连接馆主 GitHub 账号。');return}
    let editing=!!noteDraft._isPublic;
    noteSaving=true;syncNoteVisibility();
    try{
      await publicNotebook.publish(noteDraft,body,editing);
      $('note-dialog').close();noteDraft=null;getSelection()?.removeAllRanges();selectionDraft=null;
      toast('公开笔记已同步到 GitHub；网站访客可在下一次部署后看到。');
    }catch(error){$('note-visibility').textContent=error.message;toast(error.message)}
    finally{noteSaving=false;const status=$('note-visibility').textContent;syncNoteVisibility();if($('note-dialog').open)$('note-visibility').textContent=status}
    return;
  }
  let now=new Date().toISOString(),existing=journal.find(n=>n.id===noteDraft.id);
  let record={...noteDraft,_isPublic:false,body,id:existing?.id||crypto.randomUUID?.()||String(Date.now())+'-'+Math.random().toString(36).slice(2),created:existing?.created||now,updated:now};
  let previous=journal.slice();
  if(existing)journal[journal.findIndex(n=>n.id===record.id)]=record;else journal.push(record);
  if(!persistJournal()){journal=previous;return}
  $('note-dialog').close();noteDraft=null;getSelection()?.removeAllRanges();selectionDraft=null;
  if(data){let y=window.scrollY;render(false);window.scrollTo(0,y);renderNav()}
  toast('笔记已保存到当前浏览器。');
});
async function deleteNote(note){
  if(note._isPublic){
    if(!publicNotebook.state().connected)return;
    if(!confirm('确定从公开笔记列表删除？删除将同步到 GitHub，但原内容仍可能留在提交历史和缓存。'))return;
    try{await publicNotebook.remove(note);toast('公开笔记已从列表删除并同步。')}catch(error){toast(error.message)}
    return;
  }
  if(!confirm('确定删除这条笔记？'))return;
  let previous=journal.slice();journal=journal.filter(n=>n.id!==note.id);
  if(!persistJournal()){journal=previous;return}
  if(data){let y=window.scrollY;render(false);window.scrollTo(0,y);renderNav()}toast('笔记已删除。')
}
function noteCard(note){
  const box=el('aside','journal-note'+(note._isPublic?' journal-public':''));box.dataset.noteId=note.id;box.dataset.visibility=note._isPublic?'public':'private';
  let top=el('div','note-top'),ops=el('div');
  top.append(el('span','', (note._isPublic?'馆主公开札记':'我的笔记 · 本机')+' · '+new Date(note.updated).toLocaleDateString('zh-CN')));
  if(!note._isPublic||publicNotebook.state().connected){ops.append(button('编辑',()=>openNote(note)),button('删除',()=>deleteNote(note)));top.append(ops)}
  box.append(top,el('blockquote','',note.quote),el('div','journal-body',note.body));return box;
}
function relatedNotes(chapter,verse,n){
  return composedNotes().filter(j=>j.source===data.source.sha256&&j.book===chapter.book.id&&j.chapter===chapter.chapter&&Number(j.verse)===Number(verse)&&(!verse?j.page===n:true))
}
function renderJournalNav(n){
  const filters=el('div','note-filters');
  [['private','我的笔记'],['public','馆主公开札记']].forEach(([id,label])=>{
    let b=button(label,()=>{journalFilter=id;renderNav()},journalFilter===id?'selected':'');
    b.setAttribute('aria-pressed',String(journalFilter===id));filters.append(b)
  });n.append(filters);
  const isPublic=journalFilter==='public',state=publicNotebook.state();
  if(!isPublic){
    let backup=el('div','note-backup');
    backup.append(button('导出备份',()=>{let blob=new Blob([JSON.stringify({schema:'bible-scroll.notes.v1',notes:journal},null,2)],{type:'application/json'}),a=el('a');a.href=URL.createObjectURL(blob);a.download='圣经画卷-读经笔记.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}),button('导入备份',()=>$('note-import').click()));
    n.append(backup,el('p','empty','个人笔记仅保存在当前浏览器。更换设备前可导出备份。'));
  }else{
    n.append(el('p','empty','由馆主公开的读经札记，所有访客均可阅读。个人笔记不会出现在这里。'));
    if(!state.ready){n.append(el('p','empty',state.problem||'正在读取公开笔记…'));if(state.problem)n.append(button('重新读取',()=>publicNotebook.load()));return}
  }
  const q=$('query').value.trim().toLowerCase();
  const records=isPublic?publicNotebook.all():journal.map(j=>({...j,_isPublic:false}));
  const filtered=records.filter(j=>!q||(j.body+j.quote+referenceFor(j)).toLowerCase().includes(q)).sort((a,b)=>b.updated.localeCompare(a.updated));
  if(!filtered.length)n.append(el('p','empty',q?'没有符合检索条件的笔记。':isPublic?'馆主还没有发布公开札记。':'暂无笔记。右键经文或点击节号即可添加。'));
  filtered.forEach(j=>{
    let row=el('div','note-list-row'+(isPublic?' note-list-public':'')),go=button(referenceFor(j),()=>{if(j.source!==data.source.sha256){toast('此笔记属于另一份经文数据。');return}navigate(j.page,'read',0,j.verse)});
    row.append(go,el('p','',j.body.length>140?j.body.slice(0,140)+'…':j.body));
    if(!isPublic||state.connected){
      let ops=el('div','note-ops');ops.append(button('编辑',()=>openNote(j)),button('删除',()=>deleteNote(j)));row.append(ops);
    }n.append(row)
  });
}
$('note-import').onchange=async()=>{
  const input=$('note-import'),f=input.files[0];if(!f)return;
  try{
    if(f.size>8*1024*1024)throw Error('备份文件过大');
    let j=JSON.parse(await f.text());
    if(j.schema!=='bible-scroll.notes.v1'||!Array.isArray(j.notes)||!j.notes.every(n=>n&&typeof n.id==='string'&&typeof n.body==='string'&&typeof n.quote==='string'&&typeof n.source==='string'&&typeof n.created==='string'&&typeof n.updated==='string'&&Number.isInteger(n.page)&&n.page>0&&n.body.length<=20000&&n.quote.length<=5000))throw Error('不是有效的笔记备份');
    let previous=journal.slice(),map=new Map(journal.map(n=>[n.id,n]));j.notes.forEach(n=>{if(!map.has(n.id)||n.updated>map.get(n.id).updated)map.set(n.id,{...n,_isPublic:false})});journal=[...map.values()];
    if(!persistJournal()){journal=previous;return}renderNav();if(data)render(false);toast('笔记备份已合并。')
  }catch(e){toast('导入失败：'+e.message)}finally{input.value=''}
};
document.addEventListener('contextmenu',event=>{
  if(!data||mode==='source'||$('note-dialog').open||$('comic-dialog').open)return;
  const d=selectionNoteDraft()||makeNoteDraft(event.target);
  if(!d||!event.target.closest('#content'))return;
  event.preventDefault();contextDraft=d;const m=$('context-menu');m.hidden=false;
  m.style.left=Math.max(4,Math.min(event.clientX,innerWidth-m.offsetWidth-8))+'px';
  m.style.top=Math.max(4,Math.min(event.clientY,innerHeight-m.offsetHeight-8))+'px';
});
$('context-note').onclick=()=>openNote(contextDraft);
$('context-copy').onclick=async()=>{let d=contextDraft;$('context-menu').hidden=true;if(!d)return;try{await navigator.clipboard.writeText(d.quote);toast('经文已复制')}catch{toast('请使用浏览器复制快捷键')}}
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#context-menu'))$('context-menu').hidden=true});
document.addEventListener('keydown',e=>{if(e.key==='Escape')$('context-menu').hidden=true});window.addEventListener('hashchange',()=>{$('context-menu').hidden=true;$('selection-note').hidden=true;getSelection()?.removeAllRanges()});
document.addEventListener('selectionchange',()=>{
 clearTimeout(selectionTimer);selectionTimer=setTimeout(()=>{
   if($('note-dialog').open||$('comic-dialog').open||!data||mode==='source')return;
   selectionDraft=selectionNoteDraft();$('selection-note').hidden=!selectionDraft;
 },150);
});
$('selection-note').addEventListener('pointerdown',e=>e.preventDefault());
$('selection-note').onclick=()=>openNote(selectionDraft||selectionNoteDraft());

function comicMeta(scene){
  return comics.find(c=>c.id===scene.episode);
}
function showComic(scene){
  let c=comicMeta(scene);if(!c)return;
  activeComic={episode:c,index:scene.page-1};
  renderComicDialog();
  if(!$('comic-dialog').open)$('comic-dialog').showModal();
}
function renderComicDialog(){
  if(!activeComic)return;
  let {episode,index}=activeComic;
  $('comic-dialog-title').textContent='第 '+episode.story_order+' 话 · '+episode.title;
  let img=el('img');img.src='../'+episode.pages[index];img.alt=episode.title+' 第 '+(index+1)+' 页';
  $('comic-dialog-content').replaceChildren(img);$('comic-dialog-content').scrollTop=0;
  $('comic-dialog-progress').textContent=(index+1)+' / '+episode.pages.length;
  $('comic-prev').disabled=index===0;$('comic-next').disabled=index===episode.pages.length-1;
}
$('comic-prev').onclick=()=>{if(activeComic&&activeComic.index>0){activeComic.index--;renderComicDialog()}};
$('comic-next').onclick=()=>{if(activeComic&&activeComic.index<activeComic.episode.pages.length-1){activeComic.index++;renderComicDialog()}};
$('comic-close').onclick=()=>$('comic-dialog').close();
$('comic-dialog').addEventListener('keydown',e=>{if(e.key==='ArrowLeft'){e.preventDefault();$('comic-prev').click()}if(e.key==='ArrowRight'){e.preventDefault();$('comic-next').click()}});
function createScene(scene,chapter){
  const c=comicMeta(scene);if(!c)return null;
  const fig=el('figure','passage-figure');fig.dataset.scene=scene.episode+'-'+scene.page;fig.dataset.verse=scene.to;
  const img=el('img');img.src='../'+scene.image;img.alt=c.title+' 对应 '+chapter.book.name+' '+chapter.chapter+':'+scene.from+'–'+scene.to;img.loading='lazy';img.decoding='async';
  let size=c.page_sizes?.[scene.page-1];if(size){img.width=size[0];img.height=size[1]}
  const imageButton=button('',()=>showComic(scene),'comic-image');imageButton.setAttribute('aria-label','放大漫画：'+img.alt);imageButton.append(img);
  const meta=el('figcaption','passage-meta');
  const ref=chapter.book.name+' '+chapter.chapter+':'+scene.from+(scene.to!==scene.from?'–'+scene.to:'');
  const link=el('a','', '阅读完整话 →');link.href='../'+c.id+'/';
  meta.append(el('div','eyebrow','ILLUSTRATED PASSAGE / 经文插画'),el('h3','',c.title),el('div','reference',ref),el('p','','第 '+c.story_order+' 话 · 漫画第 '+scene.page+' 页'),button('放大阅读 ↗',()=>showComic(scene)),link);
  fig.append(imageButton,meta);return fig
}
function renderChapter(chapter){
  const flow=el('article','chapter-flow');flow.setAttribute('aria-label','经文正文');
  const appendix=el('details','chapter-appendix');appendix.append(el('summary','','原始页码、注释与 PDF 跳转'));
  let current=null,verse=0,verseEnd=0,versePage=chapter.start,verseRow=null,renderedScenes=new Set(),renderedNotes=new Set();
  const scenes=sceneAnchors.filter(s=>s.book===chapter.book.id&&s.chapter===chapter.chapter);
  const flush=()=>{
    if(!current)return;
    if(verseRow){let id='verse-'+versePage+'-'+verse;verseRow.id=id;for(let v=verse+1;v<=verseEnd;v++){let alias=el('span','page-anchor');alias.id='verse-'+versePage+'-'+v;verseRow.prepend(alias)}
      relatedNotes(chapter,verse,versePage).forEach(j=>{if(!renderedNotes.has(noteKey(j))){flow.append(noteCard(j));renderedNotes.add(noteKey(j))}});
      if(prefs.comics)scenes.filter(s=>s.to>=verse&&s.to<=verseEnd).forEach(s=>{let key=s.episode+'-'+s.page;if(renderedScenes.has(key))return;let fig=createScene(s,chapter);if(fig){flow.append(fig);renderedScenes.add(key)}});
    }
    current=null;verseRow=null;verse=0;verseEnd=0;
  };
  for(let n=chapter.start;n<=chapter.end;n++){
    const p=data.pages[n-1];
    let anchor=el('span','page-anchor');anchor.id='page-'+n;
    if(current)current.append(anchor);else flow.append(anchor);
    const note=el('details','footnotes');note.id='notes-page-'+n;note.append(el('summary','','PDF '+n+' 页 · 原文注释'));
    let noteCount=0;
    p.blocks.forEach(block=>{
      let notePara=el('p');
      block.forEach(line=>{
        line.forEach(s=>{
          const [t,kind]=s;if(kind==='header')return;
          if(kind==='note'){notePara.append(el('span','',t));noteCount++;return}
          if(kind==='heading'){
            flush();let val=t.trim();if(val===String(chapter.chapter))return;
            if(val){let title=el('h2','chapter-subtitle',val);title.dataset.page=n;flow.append(title)}
            return;
          }
          let range=verseRange(s);if(range){
            let num=range.first;flush();verse=num;verseEnd=range.last;versePage=n;
            verseRow=el('p','verse-row');verseRow.dataset.verse=num;verseRow.dataset.verseLabel=range.label;verseRow.dataset.verseEnd=range.last;verseRow.dataset.page=n;
            const row=verseRow,number=button(range.label,()=>openNote(makeNoteDraft(row)),'verse-number');
            number.setAttribute('aria-label','第 '+range.label+' 节，添加笔记');
            current=el('span','verse-text');verseRow.append(number,current);flow.append(verseRow);return;
          }
          if(!current){let preface=el('p','preface');preface.dataset.page=n;current=el('span','verse-text');preface.append(current);flow.append(preface)}
          let span=makeSpan(p,s);
          if(kind==='marker'){span.setAttribute('role','button');span.tabIndex=0;span.title='查看 PDF '+n+' 页注释';const click=()=>{appendix.open=true;note.open=true;note.scrollIntoView({block:'center'})};span.onclick=click;span.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();click()}}}
          current.append(span)
        })
      });
      if(notePara.childElementCount)note.append(notePara);
    });
    let pageMeta=el('div','page-meta'),title=el('h3','','PDF '+n+' 页');title.append(button('原页',()=>navigate(n,'source')));pageMeta.append(title);
    if(noteCount&&prefs.notes)pageMeta.append(note);
    if(p.links.length){let nav=el('nav','pdf-links');nav.setAttribute('aria-label','PDF '+n+' 原始链接');let seen=new Set();for(let l of p.links){let label=l.label.replace(/\s+/g,' ').trim()||(l.page?'跳往 PDF '+l.page:'外部链接');let key=label+'|'+(l.page||l.uri);if(seen.has(key))continue;seen.add(key);nav.append(createLink(l,label.length>56?label.slice(0,56)+'…':label,''))}pageMeta.append(nav)}
    appendix.append(pageMeta)
  }
  flush();
  composedNotes().filter(j=>j.source===data.source.sha256&&j.book===chapter.book.id&&j.chapter===chapter.chapter&&!renderedNotes.has(noteKey(j))).forEach(j=>flow.append(noteCard(j)));
  if(prefs.comics)scenes.filter(s=>!renderedScenes.has(s.episode+'-'+s.page)).forEach(s=>{let fig=createScene(s,chapter);if(fig)flow.append(fig)});
  flow.append(appendix);return flow;
}
function syncPageJournal(n,section){
  composedNotes().filter(j=>j.source===data.source.sha256&&j.page===n).forEach(j=>section.append(noteCard(j)));
}
