/* Verse-level illustrations and local reading journal. Published notes are read-only in the reader. */
let sceneAnchors=[];
const journalStorageKey='bible-scroll:journal';
let journal=readLocal('journal',[]);
let noteDraft=null, contextDraft=null, selectionDraft=null, activeComic=null, selectionTimer;
if(!Array.isArray(journal))journal=[];
let journalFilter='private',publicRevision='',noteSaving=false;
const composedNotes=()=>[...journal.map(n=>({...n,_isPublic:false})),...publicNotebook.all()];
const noteKey=n=>(n._isPublic?'public:':'private:')+n.id;
function syncNoteVisibility(){
  $('note-visibility').textContent='这条笔记仅保存在你的浏览器。';
  $('note-save').textContent='保存本机笔记';
}
function refreshPublicNotebookUI(){
  const signature=JSON.stringify(publicNotebook.all().map(n=>[n.id,n.rev]));
  if(data&&signature!==publicRevision){publicRevision=signature;let y=scrollY;render(false);scrollTo(0,y)}
  if(data&&tab==='notes')renderNav();
  if(typeof renderStudyPanel==='function')renderStudyPanel();
}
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
  if(!d||noteSaving)return;
  if(d._isPublic)return;
  $('context-menu').hidden=true;$('selection-note').hidden=true;if(typeof hideScriptureSelectionTools==='function')hideScriptureSelectionTools();
  noteDraft={...d};noteSaving=false;syncNoteVisibility();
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
// Keep the existing storage key and backup schema. Every mutation reads the
// newest persisted journal, not a snapshot taken when this tab loaded.
function readJournal(){
  const raw=localStorage.getItem(journalStorageKey);
  let records;
  try{records=raw===null?[]:JSON.parse(raw)}catch{throw Error('本机笔记数据异常，请保留原始备份。')}
  if(!Array.isArray(records))throw Error('本机笔记数据异常，请保留原始备份。');
  return records;
}
function refreshJournalUI(){
  if(data){let y=window.scrollY;render(false);window.scrollTo(0,y);renderNav()}
}
function syncJournalFromStorage(){
  try{
    const latest=readJournal();
    if(JSON.stringify(latest)!==JSON.stringify(journal)){journal=latest;refreshJournalUI()}
    return true;
  }catch{toast('无法读取本机笔记，请保留原始备份。');return false}
}
window.addEventListener('storage',event=>{
  if(event.key===journalStorageKey||event.key===null)syncJournalFromStorage();
});
window.addEventListener('focus',syncJournalFromStorage);
const noteVersion=n=>JSON.stringify([n.id,n.updated,n.created,n.body,n.quote,n.source,n.book,n.chapter,n.verse,n.verseLabel,n.page]);
function assertCurrentNote(current,expected){
  if(!current||noteVersion(current)!==noteVersion(expected))throw Error('此笔记已在其他窗口修改或删除。当前输入仍保留，请复制后关闭，再查看最新笔记。');
}
async function changeJournal(mutate){
  const commit=()=>{
    const latest=readJournal();
    // Refresh the in-memory copy even if a stale edit is rejected.
    journal=latest;
    const next=mutate(latest);
    try{localStorage.setItem(journalStorageKey,JSON.stringify(next))}
    catch{throw Error('本机存储失败，请先导出笔记备份。')}
    journal=next;
  };
  try{
    // Web Locks serialize read/modify/write across same-origin tabs and
    // frames. Older browsers still use a fresh synchronous read per write.
    if(typeof navigator!=='undefined'&&navigator.locks?.request)
      await navigator.locks.request(journalStorageKey,commit);
    else commit();
  }catch(e){
    refreshJournalUI();
    const message=e.message||'本机笔记保存失败。';
    if(noteSaving&&$('note-dialog').open)$('note-visibility').textContent=message;
    toast(message);return false;
  }
  refreshJournalUI();return true;
}
$('note-form').addEventListener('submit',async event=>{
  event.preventDefault();if(!noteDraft||noteSaving)return;
  const body=$('note-body').value.trim();if(!body){$('note-body').focus();return}
  if(noteDraft._isPublic)return;
  const draft={...noteDraft};let record;
  noteSaving=true;syncNoteVisibility();$('note-save').disabled=true;
  try{
    const saved=await changeJournal(latest=>{
      const existing=draft.id?latest.find(n=>n.id===draft.id):null;
      if(draft.id)assertCurrentNote(existing,draft);
      const now=new Date().toISOString();
      record={...draft,_isPublic:false,body,id:existing?.id||crypto.randomUUID?.()||String(Date.now())+'-'+Math.random().toString(36).slice(2),created:existing?.created||now,updated:now};
      return existing?latest.map(n=>n.id===record.id?record:n):[...latest,record];
    });
    if(!saved)return;
    $('note-dialog').close();noteDraft=null;getSelection()?.removeAllRanges();selectionDraft=null;
    toast('笔记已保存到当前浏览器。');if(data)showStudyNote(record);
  }finally{noteSaving=false;$('note-save').disabled=false}
});
async function deleteNote(note){
  if(note._isPublic)return;
  if(!confirm('确定删除这条笔记？'))return;
  const saved=await changeJournal(latest=>{
    assertCurrentNote(latest.find(n=>n.id===note.id),note);
    return latest.filter(n=>n.id!==note.id);
  });
  if(saved)toast('笔记已删除。');
}
function noteCard(note){
  const box=el('article','journal-entry'+(note._isPublic?' public-entry':''));box.dataset.noteId=note.id;box.dataset.visibility=note._isPublic?'public':'private';box.dataset.noteKey=noteKey(note);
  let top=el('div','note-top'),ident=el('div','note-identity'),ops=el('div','note-card-ops');
  ident.append(el('strong','note-author',note._isPublic?'YanLvLab':localNoteName()));
  top.append(ident);
  if(!note._isPublic){ops.append(button('编辑',()=>openNote(note)),button('删除',()=>deleteNote(note)));top.append(ops)}
  const meta=el('div','note-meta',(note._isPublic?'公开札记':'本机笔记')+' · '+new Date(note.updated).toLocaleDateString('zh-CN'));
  const ref=button(referenceFor(note),()=>{navigate(note.page,'read',0,note.verse);closeStudyPanel()},'study-ref');
  box.append(top,meta,ref,el('blockquote','',note.quote),el('div','journal-body',note.body));return box;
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
    backup.append(button('导出备份',exportLocalJournal),button('导入备份',()=>$('note-import').click()));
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
    if(!isPublic){
      let ops=el('div','note-ops');ops.append(button('编辑',()=>openNote(j)),button('删除',()=>deleteNote(j)));row.append(ops);
    }n.append(row)
  });
}
function exportLocalJournal(){
  if(!syncJournalFromStorage())return;
  const blob=new Blob([JSON.stringify({schema:'bible-scroll.notes.v1',notes:journal},null,2)],{type:'application/json'}),a=el('a');
  a.href=URL.createObjectURL(blob);a.download='圣经画卷-读经笔记.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  toast('已导出 '+journal.length+' 条本机笔记。');
}
$('quick-note-export').onclick=exportLocalJournal;
$('quick-note-import').onclick=()=>$('note-import').click();
$('note-import').onchange=async()=>{
  const input=$('note-import'),f=input.files[0];if(!f)return;
  try{
    if(f.size>8*1024*1024)throw Error('备份文件过大');
    let j=JSON.parse(await f.text());
    if(j.schema!=='bible-scroll.notes.v1'||!Array.isArray(j.notes)||!j.notes.every(n=>n&&typeof n.id==='string'&&typeof n.body==='string'&&typeof n.quote==='string'&&typeof n.source==='string'&&typeof n.created==='string'&&typeof n.updated==='string'&&Number.isInteger(n.page)&&n.page>0&&n.body.length<=20000&&n.quote.length<=5000))throw Error('不是有效的笔记备份');
    const saved=await changeJournal(latest=>{
      const map=new Map(latest.map(n=>[n.id,n]));
      j.notes.forEach(n=>{if(!map.has(n.id)||n.updated>map.get(n.id).updated)map.set(n.id,{...n,_isPublic:false})});
      return [...map.values()];
    });
    if(saved)toast('笔记备份已合并。')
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
document.addEventListener('keydown',e=>{if(e.key==='Escape')$('context-menu').hidden=true});window.addEventListener('hashchange',()=>{$('context-menu').hidden=true;$('selection-note').hidden=true;if(typeof hideScriptureSelectionTools==='function')hideScriptureSelectionTools();getSelection()?.removeAllRanges()});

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
      relatedNotes(chapter,verse,versePage).forEach(j=>{if(!renderedNotes.has(studyGroupKey(j))){verseRow.append(studyNoteMarker(j));renderedNotes.add(studyGroupKey(j))}});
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
          if(kind==='marker'){span.setAttribute('role','button');span.tabIndex=0;span.title='查看 PDF '+n+' 页注释';const click=()=>showStudyFootnote(n,s[0]);span.onclick=click;span.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();click()}}}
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
  composedNotes().filter(j=>j.source===data.source.sha256&&j.book===chapter.book.id&&j.chapter===chapter.chapter&&!renderedNotes.has(studyGroupKey(j))).forEach(j=>{
    if(renderedNotes.has(studyGroupKey(j)))return;renderedNotes.add(studyGroupKey(j));
    const row=[...flow.querySelectorAll('.verse-row')].find(r=>Number(r.dataset.page)===j.page&&Number(r.dataset.verse)<=j.verse&&Number(r.dataset.verseEnd)>=j.verse)
      ||[...flow.querySelectorAll('.preface,.chapter-subtitle,.verse-row')].find(r=>Number(r.dataset.page)===j.page);
    (row||flow).append(studyNoteMarker(j));
  });
  if(prefs.comics)scenes.filter(s=>!renderedScenes.has(s.episode+'-'+s.page)).forEach(s=>{let fig=createScene(s,chapter);if(fig)flow.append(fig)});
  flow.append(appendix);return flow;
}
function syncPageJournal(n,section){
  const seen=new Set();
  composedNotes().filter(j=>j.source===data.source.sha256&&j.page===n).forEach(j=>{
    if(seen.has(studyGroupKey(j)))return;seen.add(studyGroupKey(j));
    const marker=section.querySelector('[id="verse-'+n+'-'+Number(j.verse)+'"]');
    (marker?.parentElement||section).append(studyNoteMarker(j));
  });
}

/* The reading rail follows the visible PDF page; personal and public notes
   share numbered verse markers, without including labels in copied scripture. */
let studyPage=0,studyScope='',studyRows=[],studyFrame=0,studySig='',studyFocus='',studyLastVisible=0;
let studySequence=new Map(),studyFootnoteFocus='',footnoteSource=null,footnoteIndex=null;
const localNoteName=()=>String(readLocal('note-author','')||'我（本机）').trim().slice(0,50)||'我（本机）';
function studyRecords(){
  if(!data)return [];
  const e=pageIndex[page];
  return composedNotes().filter(n=>n.source===data.source.sha256&&(mode==='source'||!e?.chapter?n.page===page:n.book===e.book.id&&n.chapter===e.chapter))
    .sort((a,b)=>a.page-b.page||a.verse-b.verse||String(a.created).localeCompare(String(b.created))||noteKey(a).localeCompare(noteKey(b)));
}
const studyGroupKey=n=>[n.source,n.book,n.chapter,n.verse>0&&n.chapter>0?'v'+n.verse:'p'+n.page].join(':');
function studyGroups(records=studyRecords()){
  const groups=new Map();
  records.forEach(n=>{const key=studyGroupKey(n);if(!groups.has(key))groups.set(key,{key,notes:[]});groups.get(key).notes.push(n)});
  return [...groups.values()];
}
function numberStudyNotes(){
  studySequence=new Map(studyGroups().map((g,i)=>[g.key,i+1]));
}
function studyNoteMarker(note){
  const key=studyGroupKey(note),serial=studySequence.get(key)||1;
  const b=button(String(serial),()=>showStudyNote(note),'study-marker'+(note._isPublic?' public-marker':''));
  b.title='查看此处读经札记 '+serial;b.setAttribute('aria-label','查看读经笔记 '+serial);
  b.dataset.noteKey=key;return b;
}
function groupedNoteCard(group,serial){
  const isPublic=group.notes.every(n=>n._isPublic),box=el('aside','journal-note'+(isPublic?' journal-public':''));
  box.dataset.noteKey=group.key;box.dataset.visibility=isPublic?'public':group.notes.every(n=>!n._isPublic)?'private':'mixed';
  const title=el('div','study-group-title');title.append(el('span','note-serial',String(serial)),el('strong','','经文札记'),el('small','',group.notes.length+' 条'));
  box.append(title);group.notes.forEach(n=>box.append(noteCard(n)));return box;
}
const originalFootnoteLabel=text=>String(text||'').match(/^\s*([①-⑳㉑-㉟㊱-㊿❶-❿➀-➉])/u)?.[1]||'';
function buildFootnoteIndex(source){
  // A numbered entry begins at its own original PDF marker. Paragraphs
  // without a new marker continue it, including on consecutive PDF pages.
  const byPage=new Map();let current=null,id=0;
  source.pages.forEach((p,idx)=>{
    const n=idx+1;let hadNotes=false;
    p.blocks.forEach(block=>{
      const spans=block.flat().filter(x=>x[1]==='note');
      if(!spans.length||!spans.some(x=>x[0].trim()))return;
      hadNotes=true;const label=originalFootnoteLabel(spans.map(x=>x[0]).join(''));
      if(label||!current){current={id:++id,label,start:n,end:n,paragraphs:[]}}
      current.end=n;current.paragraphs.push({page:n,spans});
      if(!byPage.has(n))byPage.set(n,[]);
      const groups=byPage.get(n);if(groups.at(-1)!==current)groups.push(current);
    });
    if(!hadNotes)current=null;
  });return byPage;
}
function footnotesFor(n){
  if(footnoteSource!==data){footnoteSource=data;footnoteIndex=buildFootnoteIndex(data)}
  return footnoteIndex?.get(n)||[];
}
function scrollStudyCard(selector,key){
  requestAnimationFrame(()=>{
    const box=$('study-body'),card=[...box.querySelectorAll(selector)].find(c=>c.dataset.noteKey===String(key));
    if(card)box.scrollTop+=card.getBoundingClientRect().top-box.getBoundingClientRect().top-10;
  });
}
function openStudyPanel(){
  $('related').classList.add('study-open');$('study-toggle').setAttribute('aria-expanded','true');
}
function closeStudyPanel(){
  $('related').classList.remove('study-open');$('study-toggle').setAttribute('aria-expanded','false');
}
function showStudyFootnote(n,label=''){
  studyPage=n;studyFocus='';studyLastVisible=visibleStudyPage();
  const mark=originalFootnoteLabel(label);
  const group=mark&&footnotesFor(n).find(g=>g.start===n&&g.label===mark);
  studyFootnoteFocus=group?String(group.id):'';studySig='';renderStudyPanel();openStudyPanel();
  if(group)scrollStudyCard('.study-footnote',group.id);
}
function showStudyNote(note){
  studyPage=note.page;studyLastVisible=visibleStudyPage();studyFocus=studyGroupKey(note);studyFootnoteFocus='';studySig='';renderStudyPanel();openStudyPanel();
  scrollStudyCard('.journal-note',studyFocus);
}
$('study-toggle').onclick=()=>{$('related').classList.contains('study-open')?closeStudyPanel():openStudyPanel()};
$('study-close').onclick=closeStudyPanel;
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeStudyPanel()});
function visibleStudyPage(){
  if(!data||mode==='source'||!studyRows.length)return page;
  const threshold=$('main').querySelector('.reading-toolbar').getBoundingClientRect().bottom+72;
  let low=0,high=studyRows.length-1,best=0;
  while(low<=high){let mid=(low+high)>>1;if(studyRows[mid].getBoundingClientRect().top<=threshold){best=mid;low=mid+1}else high=mid-1}
  const node=studyRows[best];return Number(node.dataset.page)||Number(node.id.replace('page-',''))||page;
}
window.addEventListener('scroll',()=>{
  if(studyFrame)return;
  studyFrame=requestAnimationFrame(()=>{studyFrame=0;if(!data)return;
    let n=visibleStudyPage();if(n!==studyLastVisible){studyLastVisible=n;studyPage=n;studyFocus='';studyFootnoteFocus='';renderStudyPanel()}
  });
},{passive:true});
function renderStudyPanel(){
  const body=$('study-body'),context=$('study-context');
  if(!data){context.textContent='等待经文加载';return}
  let e=pageIndex[page],scope=mode==='source'||!e?.chapter?'p'+page:'c'+e.book.id+'-'+e.chapter;
  studyRows=[...$('content').querySelectorAll('.verse-row,.preface,.chapter-subtitle,section.page')];
  if(scope!==studyScope){studyScope=scope;studyPage=page;studyLastVisible=page;studyFocus='';studyFootnoteFocus='';studySig=''}
  if(!studyPage)studyPage=page;
  const entries=studyRecords(),groups=studyGroups(entries);
  const noteGroups=prefs.notes?footnotesFor(studyPage):[];
  const sig=JSON.stringify([data.source.sha256,studyScope,studyPage,studyFootnoteFocus,studyFocus,prefs.notes,localNoteName(),entries.map(n=>[noteKey(n),n.updated,n.rev,n.body])]);
  if(studySig===sig)return;studySig=sig;body.replaceChildren();context.replaceChildren();body.scrollTop=0;
  context.append(el('strong','', 'PDF '+studyPage+' 页'),el('span','',noteGroups.length+' 脚注 · '+entries.length+' 笔记'));
  const controls=el('div','study-page-controls');
  const min=mode==='source'||!e?.chapter?page:e.start,max=mode==='source'||!e?.chapter?page:e.end;
  const prev=button('‹',()=>showStudyFootnote(studyPage-1)),next=button('›',()=>showStudyFootnote(studyPage+1));
  prev.disabled=studyPage<=min;next.disabled=studyPage>=max;prev.setAttribute('aria-label','上一页注解');next.setAttribute('aria-label','下一页注解');
  controls.append(prev,button('原页 ↗',()=>{navigate(studyPage,'source');closeStudyPanel()}),next);body.append(controls);
  const nickname=el('label','study-nickname');nickname.append(el('span','','本机署名'));
  const name=el('input');name.type='text';name.maxLength=50;name.placeholder='我（本机）';name.value=readLocal('note-author','');name.setAttribute('aria-label','本机笔记署名');
  name.addEventListener('change',()=>{saveLocal('note-author',name.value.trim().slice(0,50));studySig='';renderStudyPanel()});
  nickname.append(name);body.append(nickname);
  // Unified feed: notes at the current reading page, the complete original
  // annotations for that page, then other saved notes of this chapter.
  // Clicking either kind of marker focuses its card without hiding the other kind.
  const focused=groups.filter(g=>g.notes.some(n=>n.page===studyPage)||g.key===studyFocus);
  const appendNote=g=>{const card=groupedNoteCard(g,groups.indexOf(g)+1);if(g.key===studyFocus)card.classList.add('study-active');body.append(card)};
  focused.forEach(appendNote);
  noteGroups.forEach(group=>{
    const card=el('section','study-footnote');card.dataset.noteKey=String(group.id);
    if(String(group.id)===studyFootnoteFocus)card.classList.add('study-active');
    const header=el('div','footnote-group-header');
    header.append(el('span','',group.label?'原文脚注 '+group.label:'承前脚注'),el('small','','PDF '+group.start+(group.end!==group.start?'–'+group.end:'')));
    card.append(header);
    group.paragraphs.forEach(({page:n,spans})=>{const para=el('p','');const sourcePage=data.pages[n-1];spans.forEach(span=>para.append(makeSpan(sourcePage,span)));card.append(para)});
    body.append(card);
  });
  const other=groups.filter(g=>!focused.includes(g));
  if(other.length){
    body.append(el('p','study-other-label','本章其他札记'));
    other.forEach(appendNote);
  }
  if(!noteGroups.length&&!groups.length)body.append(el('p','empty','此处暂无脚注或札记。点击节号、选中文字或右键经文即可添加笔记。'));
  if(!prefs.notes)body.append(el('p','study-footnote-hint','原文脚注已在阅读设置中隐藏。'));
  if(!publicNotebook.state().ready&&publicNotebook.state().problem)body.append(el('p','empty',publicNotebook.state().problem));
}
