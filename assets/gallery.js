'use strict';
const $=id=>document.getElementById(id);
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
const display={
  ep01:{name:'创世七日',summary:'从混沌无序到天地万物，从创造的六日到安息的第七日。',aliases:'创造 天地 世界的第一页'},
  ep02:{name:'人与乐园',summary:'人在伊甸园中领受生命，也在自由与选择中走向失落。',aliases:'亚当 厄娃 伊甸园 蛇'},
  ep03:{name:'加音与亚伯尔',summary:'两兄弟的献祭之后，嫉妒在心中生根。',aliases:'谋杀 兄弟 献祭'},
  ep04:{name:'诺厄方舟',summary:'洪水、方舟与彩虹之约，展开关于审判与新生的故事。',aliases:'洪水 方舟 彩虹 诺厄'},
  ep05:{name:'巴贝尔塔',summary:'同一种语言，一座高塔，却迎来分散的结局。',aliases:'巴别塔 高塔 语言'},
  ep06:{name:'亚巴郎从命献子',summary:'亚巴郎带着依撒格前往摩黎雅山，迎来关于信赖的考验。',aliases:'亚巴郎 依撒格 献祭'},
  ep07:{name:'井边的相遇',summary:'一位远道而来的仆人，一位出城汲水的少女。在井旁展开的相遇，成为圣祖故事的下一章。',aliases:'黎贝加 依撒格 亚巴郎 井边'}
};
const fallbackRefs={ep01:[1,1,2,4],ep02:[2,4,3,24],ep03:[4,1,4,16],ep04:[6,1,9,17],ep05:[11,1,11,9],ep06:[22,1,22,19],ep07:[24,1,24,67]};
const groups=[['primeval','I','太古史','创世纪 · 1–11 章'],['patriarchs','II','圣祖史','创世纪 · 12–50 章'],['other','III','其他书卷','圣经故事 · 持续更新'],['unmapped','—','新收录','待完善经文索引']];
let episodes=[],active='all',sort='story';
function pad(n){return String(n).padStart(2,'0')}
function roman(n){if(n<1||n>30)return pad(n);return 'X'.repeat(Math.floor(n/10))+['','I','II','III','IV','V','VI','VII','VIII','IX'][n%10]}
function getProgress(){try{let p=JSON.parse(localStorage.getItem('bible-scroll:comic-progress')||'{}');return p&&typeof p==='object'?p:{}}catch{return {}}}
function refFor(e,anchors){
 const scenes=anchors.filter(s=>s.episode===e.id).sort((a,b)=>a.book-b.book||a.chapter-b.chapter||a.from-b.from);
 let first=scenes[0],last=scenes.at(-1),book,range,url,group='unmapped';
 if(first&&last&&first.book===1&&last.book===1){const [c1,v1,c2,v2]=[first.chapter,first.from,last.chapter,last.to];book='创世纪';range=c1+':'+v1+'–'+(c1===c2?'':c2+':')+v2;url='reader/#c='+c1;group=c1<=11?'primeval':'patriarchs'}
 else if(fallbackRefs[e.id]){const [c1,v1,c2,v2]=fallbackRefs[e.id];book='创世纪';range=c1+':'+v1+'–'+(c1===c2?'':c2+':')+v2;url='reader/#c='+c1;group=c1<=11?'primeval':'patriarchs'}
 else if(first){book=e.book_name||'经文索引';range=String(first.chapter)+(first.from?':'+first.from:'');group='other';if(Number.isInteger(e.source_page))url='reader/#p='+e.source_page}
 return {book,range,url,group,label:book?book+' '+range:'经文索引待补充'};
}
function normalizeEntry(e,anchors){const label=display[e.id]||{},reference=refFor(e,anchors);return {...e,name:label.name||e.title,summary:label.summary||'进入画卷，探索这段圣经故事。',aliases:label.aliases||'',reference}}
function link(text,href,cls){const a=el('a',cls,text);a.href=href;return a}
function feature(e){
 $('feature-title').textContent=e.name;$('feature-description').textContent=e.summary;
 $('feature-index').textContent='NO. '+pad(e.story_order)+' / LATEST';
 $('feature-reference').textContent=e.reference.book?'旧约 · '+e.reference.label:'最新展映';
 $('feature-read').href=e.id+'/';$('feature-image-link').href=e.id+'/';
 $('feature-scripture').href=e.reference.url||'reader/';$('feature-scripture').firstChild.textContent=e.reference.url?'对应经文 ':'圣言阅读室 ';
 $('feature-image').src=e.cover;$('feature-image').alt=e.name+' 封面';
 if(e.page_sizes?.[0]){$('feature-image').width=720;$('feature-image').height=Math.round(720*e.page_sizes[0][1]/e.page_sizes[0][0])}
 $('feature-page-label').textContent=e.pages.length+' PAGES';$('feature-caption').textContent='《'+e.name+'》 · 漫画封面';$('feature-roman').textContent=roman(e.story_order);
}
function createCard(e,p){
 const article=el('article','art-card'),frame=link('',e.id+'/','card-frame'),img=el('img');img.src=e.cover;img.alt=e.name+' 封面';img.loading='lazy';img.decoding='async';if(e.page_sizes?.[0]){img.width=720;img.height=Math.round(720*e.page_sizes[0][1]/e.page_sizes[0][0])}frame.append(img);
 const annotation=el('div','card-annotation');annotation.append(el('span','','NO. '+pad(e.story_order)),el('span','',e.pages.length+' 页'));
 const title=link('',e.id+'/','card-title');title.title=e.title;title.append(el('h4','',e.name));
 const actions=el('div','card-actions');let saved=p[e.id],last=Number(saved?.page);let resume=Number.isInteger(last)&&last>1&&last<=e.pages.length;actions.append(link(resume?'续读第 '+last+' 页 ↗':'阅读画卷 ↗',e.id+'/'+(resume?'#page='+last:'')));if(e.reference.url)actions.append(link('对应经文 →',e.reference.url));else actions.append(link('圣言阅读室 →','reader/'));
 article.append(frame,annotation,title,el('p','card-reference',e.reference.label),actions);
 if(resume){let bar=el('div','card-progress'),line=el('div');line.style.width=Math.min(100,last/e.pages.length*100)+'%';bar.setAttribute('aria-label','已阅读 '+last+' / '+e.pages.length+' 页');bar.append(line);article.append(bar)}
 return article;
}
function render(){
 let query=$('gallery-search').value.trim().toLowerCase().replace(/\s+/g,'');
 let found=episodes.filter(e=>(active==='all'||e.reference.group===active)&&(!query||(e.name+e.title+e.aliases+e.reference.label).toLowerCase().replace(/\s+/g,'').includes(query)));
 const catalog=$('catalog');catalog.replaceChildren();const p=getProgress();
 $('result-status').textContent='共找到 '+found.length+' 个故事';
 if(!found.length){catalog.append(el('p','empty','未找到匹配的画卷。试试故事名称或经文章节。'));return}
 if(sort==='recent'){let g=el('section','chapter-group'),head=el('header','group-head'),meta=el('div');meta.append(el('h3','','最近更新'),el('p','','按发布日期排列'));head.append(el('span','group-number','↟'),meta);let grid=el('div','art-grid');found.sort((a,b)=>Date.parse(b.posted_at)-Date.parse(a.posted_at)).forEach(e=>grid.append(createCard(e,p)));g.append(head,grid);catalog.append(g);return}
 groups.forEach(([key,num,name,scope])=>{let list=found.filter(e=>e.reference.group===key).sort((a,b)=>a.story_order-b.story_order);if(!list.length)return;let g=el('section','chapter-group'),head=el('header','group-head'),meta=el('div');meta.append(el('h3','',name),el('p','',scope));head.append(el('span','group-number',num),meta);let grid=el('div','art-grid');list.forEach(e=>grid.append(createCard(e,p)));g.append(head,grid);catalog.append(g)});
}
function install(){
 $('count-episodes').textContent=pad(episodes.length);$('collection-count').textContent=pad(episodes.length);$('count-pages').textContent=pad(episodes.reduce((n,e)=>n+e.pages.length,0));$('count-series').textContent=pad(new Set(episodes.map(e=>e.reference.group)).size);
 const newest=[...episodes].sort((a,b)=>Date.parse(b.posted_at)-Date.parse(a.posted_at))[0];if(newest)feature(newest);
 const filters=$('filters');filters.replaceChildren();[['all','全部'],...groups.filter(g=>episodes.some(e=>e.reference.group===g[0])).map(g=>[g[0],g[2]])].forEach(([key,label])=>{let b=el('button','filter'+(active===key?' active':''),label);b.type='button';b.dataset.filter=key;b.setAttribute('aria-pressed',String(active===key));b.addEventListener('click',()=>{active=key;filters.querySelectorAll('.filter').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',String(x===b))});render()});filters.append(b)});
 const progress=getProgress(),last=Object.entries(progress).filter(([id,v])=>episodes.some(e=>e.id===id)&&Number(v?.page)>0).sort((a,b)=>(b[1].at||0)-(a[1].at||0))[0];
 if(last){let e=episodes.find(e=>e.id===last[0]),n=Math.min(e.pages.length,Math.max(1,Number(last[1].page)||1));$('resume-title').textContent=e.name+' · 第 '+n+' / '+e.pages.length+' 页';$('resume-link').href=e.id+'/#page='+n;$('resume').hidden=false}
 $('gallery-search').addEventListener('input',render);$('sort').addEventListener('change',e=>{sort=e.target.value;render()});render();
}
(async()=>{try{const [r,m]=await Promise.all([fetch('episodes.json'),fetch('reader/comic-anchors.json')]);if(!r.ok)throw Error('archive unavailable');const d=await r.json(),anchors=m.ok?(await m.json()).scenes||[]:[];episodes=d.episodes.filter(e=>/^ep\d+$/.test(e.id)&&Array.isArray(e.pages)&&e.pages.length).map(e=>normalizeEntry(e,anchors));if(episodes.length)install()}catch(e){$('filters').hidden=true;$('gallery-search').disabled=true;$('sort').disabled=true}})();
