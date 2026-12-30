/* Local, text-range highlighting. Anchors are tied to the imported source
 * fingerprint, source page, verse/paragraph identity and exact selected text.
 * The public notebook is intentionally never involved. */
const HighlightModel=(()=>{
  const colors=['red','yellow','blue','purple','pink','green'];
  const valid=x=>x&&typeof x.source==='string'&&typeof x.key==='string'&&Number.isInteger(x.start)&&Number.isInteger(x.end)&&x.start>=0&&x.end>x.start&&colors.includes(x.color)&&typeof x.quote==='string'&&x.quote.length===x.end-x.start;
  function clean(records){return Array.isArray(records)?records.filter(valid):[]}
  function match(record,target){return record.source===target.source&&record.key===target.key}
  function changes(records,targets,color){
    let next=clean(records).slice();
    for(const t of targets){
      if(!t||!Number.isInteger(t.start)||!Number.isInteger(t.end)||t.start<0||t.end<=t.start||typeof t.quote!=='string'||t.quote.length!==t.end-t.start)continue;
      let remainder=[];
      for(const r of next){
        if(!match(r,t)||r.end<=t.start||r.start>=t.end){remainder.push(r);continue}
        if(r.start<t.start)remainder.push({...r,end:t.start,quote:r.quote.slice(0,t.start-r.start)});
        if(r.end>t.end)remainder.push({...r,start:t.end,quote:r.quote.slice(t.end-r.start)});
      }
      if(colors.includes(color))remainder.push({...t,color});
      next=remainder;
    }
    // Coalesce contiguous highlights of identical color in the same verse.
    next.sort((a,b)=>a.source.localeCompare(b.source)||a.key.localeCompare(b.key)||a.start-b.start);
    const merged=[];
    for(const r of next){let prev=merged.at(-1);if(prev&&match(prev,r)&&prev.color===r.color&&prev.end===r.start){prev.end=r.end;prev.quote+=r.quote}else merged.push({...r})}
    return merged;
  }
  function overlap(records,t){return clean(records).some(r=>match(r,t)&&r.start<t.end&&r.end>t.start)}
  function forText(records,source,key,text){return clean(records).filter(r=>r.source===source&&r.key===key&&r.end<=text.length&&text.slice(r.start,r.end)===r.quote).sort((a,b)=>a.start-b.start)}
  return {colors,clean,changes,overlap,forText};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=HighlightModel;
if(typeof document!=='undefined')(()=>{
  const STORAGE='bible-scroll:highlights:v1';
  const toolbar=$('selection-tools'),copyBtn=$('selection-copy'),noteBtn=$('selection-note'),clearBtn=$('selection-clear');
  let records=[];try{records=HighlightModel.clean(JSON.parse(localStorage.getItem(STORAGE)||'[]'))}catch{}
  let active=null,selectionTimer=null,rendering=false,clickedMark=false;
  function currentSource(){return data?.source?.sha256||''}
  function isReading(){return !!data&&mode!=='source'&&!$('note-dialog').open&&!$('comic-dialog').open&&!$('owner-dialog').open&&!$('prefs').open}
  function assignAnchors(){
    const roots=[...$('content').querySelectorAll('.verse-row .verse-text,.preface .verse-text,.chapter-subtitle,.scripture .para')];
    const seen=new Map();
    roots.forEach(root=>{
      const row=root.closest('.verse-row,.preface,.chapter-subtitle')||root,section=root.closest('.page');
      const n=Number(row.dataset.page)||Number(section?.id?.replace('page-',''))||page;
      const type=row.classList.contains('verse-row')?'v':row.classList.contains('chapter-subtitle')?'h':row.classList.contains('preface')?'p':'para';
      const identity=type==='v'?String(row.dataset.verseLabel||row.dataset.verse||'0'):'0';
      const base=n+':'+type+':'+identity,ordinal=seen.get(base)||0;seen.set(base,ordinal+1);
      root.dataset.highlightAnchor=base+':'+ordinal;
    });return roots;
  }
  function textNodes(root){const nodes=[],walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let node,offset=0;while((node=walker.nextNode())){const len=node.data.length;if(len)nodes.push({node,start:offset,end:offset+len});offset+=len}return nodes}
  function unmark(root){for(const m of root.querySelectorAll('mark.scripture-mark'))m.replaceWith(...m.childNodes);root.normalize()}
  function wrap(root,source){
    unmark(root);const text=root.textContent||'',key=root.dataset.highlightAnchor;
    const ranges=HighlightModel.forText(records,source,key,text);if(!ranges.length)return;
    const nodes=textNodes(root);
    for(const N of nodes){
      const segments=ranges.filter(r=>r.start<N.end&&r.end>N.start).map(r=>({start:Math.max(0,r.start-N.start),end:Math.min(N.end-N.start,r.end-N.start),r})).sort((a,b)=>b.start-a.start);
      let cursor=N.node;
      for(const s of segments){
        if(s.end<cursor.data.length)cursor.splitText(s.end);
        let target=s.start?cursor.splitText(s.start):cursor;
        let mark=document.createElement('mark');mark.className='scripture-mark hl-'+s.r.color;
        mark.dataset.hkey=key;mark.dataset.hstart=s.r.start;mark.dataset.hend=s.r.end;mark.dataset.hcolor=s.r.color;
        mark.title='点击更改颜色或取消高亮';target.parentNode.insertBefore(mark,target);mark.append(target);
        if(s.start===0)break;
      }
    }
  }
  function hide(){toolbar.hidden=true;active=null;clickedMark=false;noteBtn.hidden=false}
  window.hideScriptureSelectionTools=hide;
  window.applyTextHighlights=()=>{hide();if(!data||mode==='source')return;rendering=true;try{assignAnchors().forEach(r=>wrap(r,currentSource()))}finally{rendering=false}};
  function characterOffset(root,container,offset){
    const r=document.createRange();r.selectNodeContents(root);
    try{r.setEnd(container,offset);return r.toString().length}catch{return 0}
  }
  function selectionCapture(){
    if(!isReading())return null;
    const sel=getSelection();if(!sel||sel.isCollapsed||!sel.rangeCount||!sel.toString().trim())return null;
    const r=sel.getRangeAt(0),startEl=r.startContainer.nodeType===1?r.startContainer:r.startContainer.parentElement,endEl=r.endContainer.nodeType===1?r.endContainer:r.endContainer.parentElement;
    if(!startEl?.closest('.chapter-flow,.scripture')||!endEl?.closest('.chapter-flow,.scripture')||startEl.closest('.journal-note,.passage-figure,.chapter-appendix')||endEl.closest('.journal-note,.passage-figure,.chapter-appendix'))return null;
    const segments=[];
    for(const root of assignAnchors()){
      if(!r.intersectsNode(root))continue;
      let txt=root.textContent||'';
      const start=root.contains(r.startContainer)?characterOffset(root,r.startContainer,r.startOffset):0;
      const end=root.contains(r.endContainer)?characterOffset(root,r.endContainer,r.endOffset):txt.length;
      if(end>start&&txt.slice(start,end).trim())segments.push({source:currentSource(),key:root.dataset.highlightAnchor,start,end,quote:txt.slice(start,end)});
    }
    if(!segments.length)return null;
    let note=selectionNoteDraft();if(!note){const root=assignAnchors().find(x=>x.dataset.highlightAnchor===segments[0].key);if(root)note=makeNoteDraft(root,sel.toString())}
    return {segments,copy:sel.toString(),note,rect:r.getBoundingClientRect(),source:currentSource()};
  }
  function position(rect){
    if(!rect||matchMedia('(max-width:720px)').matches){toolbar.style.left='';toolbar.style.top='';toolbar.style.bottom='';toolbar.classList.add('bottom');return}
    toolbar.classList.remove('bottom');toolbar.style.bottom='auto';
    const w=toolbar.offsetWidth,h=toolbar.offsetHeight;
    let x=Math.min(innerWidth-w-8,Math.max(8,rect.left+rect.width/2-w/2)),y=rect.top-h-12;
    if(y<152)y=rect.bottom+10;if(y+h>innerHeight-12||y<80){toolbar.classList.add('bottom');toolbar.style.left='';toolbar.style.top='';toolbar.style.bottom='';return}
    toolbar.style.left=x+'px';toolbar.style.top=y+'px';
  }
  function show(capture,fromMark=false){
    active=capture;clickedMark=fromMark;toolbar.hidden=false;noteBtn.hidden=!capture.note;
    clearBtn.disabled=!capture.segments.some(t=>HighlightModel.overlap(records,t));
    toolbar.querySelectorAll('[data-color]').forEach(b=>{let selected=capture.segments.every(t=>HighlightModel.forText(records,t.source,t.key,anchorText(t.key)).some(r=>r.color===b.dataset.color&&r.start<=t.start&&r.end>=t.end));b.setAttribute('aria-pressed',String(selected))});
    position(capture.rect)
  }
  function anchorText(key){return [...$('content').querySelectorAll('[data-highlight-anchor]')].find(r=>r.dataset.highlightAnchor===key)?.textContent||''}
  function change(color){
    if(!active||active.source!==currentSource())return;
    const next=HighlightModel.changes(records,active.segments,color);
    try{localStorage.setItem(STORAGE,JSON.stringify(next))}catch{toast('本机存储空间不足，高亮未保存。');return}
    records=next;rendering=true;
    try{getSelection()?.removeAllRanges();assignAnchors().forEach(r=>wrap(r,currentSource()));hide()}finally{rendering=false}
    toast(color?'经文高亮已保存':'已取消所选高亮');
  }
  toolbar.addEventListener('pointerdown',e=>{if(e.target.closest('button'))e.preventDefault()});
  toolbar.querySelectorAll('[data-color]').forEach(b=>b.addEventListener('click',()=>change(b.dataset.color)));
  clearBtn.onclick=()=>change(null);
  copyBtn.onclick=async()=>{
    const c=active;if(!c)return;
    try{await navigator.clipboard.writeText(c.copy);toast('经文已复制')}
    catch{let input=document.createElement('textarea');input.value=c.copy;input.setAttribute('readonly','');input.style.position='fixed';input.style.opacity='0';document.body.append(input);input.select();let ok=false;try{ok=document.execCommand('copy')}catch{}input.remove();toast(ok?'经文已复制':'复制未成功，请使用系统复制菜单。')}
    hide();
  }
  noteBtn.onclick=()=>{const d=active?.note;if(d){hide();openNote(d)}};
  document.addEventListener('selectionchange',()=>{
    if(rendering)return;clearTimeout(selectionTimer);
    selectionTimer=setTimeout(()=>{if(rendering)return;const capture=selectionCapture();if(capture)show(capture);else if(!clickedMark)hide()},120);
  });
  $('content').addEventListener('click',event=>{
    if(!isReading()||!getSelection()?.isCollapsed)return;
    let mark=event.target.closest('mark.scripture-mark');if(!mark)return;
    const root=mark.closest('[data-highlight-anchor]');if(!root)return;
    let r=records.find(x=>x.source===currentSource()&&x.key===mark.dataset.hkey&&x.start===+mark.dataset.hstart&&x.end===+mark.dataset.hend);
    if(!r)return;event.preventDefault();event.stopPropagation();
    show({segments:[{source:r.source,key:r.key,start:r.start,end:r.end,quote:r.quote}],copy:r.quote,note:makeNoteDraft(root,r.quote),rect:mark.getBoundingClientRect(),source:currentSource()},true)
  });
  document.addEventListener('pointerdown',e=>{if(!toolbar.contains(e.target)&&!e.target.closest('mark.scripture-mark'))hide()});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')hide()});
  window.addEventListener('hashchange',hide);
  window.addEventListener('resize',()=>{if(active&&!toolbar.hidden)position(active.rect)},{passive:true});
  window.addEventListener('scroll',()=>{if(active&&!toolbar.classList.contains('bottom')){toolbar.classList.add('bottom');toolbar.style.left='';toolbar.style.top='';toolbar.style.bottom=''}},{passive:true});
  window.addEventListener('storage',e=>{if(e.key===STORAGE){try{records=HighlightModel.clean(JSON.parse(e.newValue||'[]'));window.applyTextHighlights()}catch{}}})
})();
