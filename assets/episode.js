'use strict';
(()=>{
const list=document.querySelector('.reader');if(!list)return;
const original=[...list.querySelectorAll('img')];if(!original.length)return;
const id=location.pathname.match(/\/(ep\d+)(?:\/|$)/)?.[1];if(!id)return;
const shortNames={ep01:'创世七日',ep02:'人与乐园',ep03:'加音与亚伯尔',ep04:'诺厄方舟',ep05:'巴贝尔塔',ep06:'亚巴郎从命献子',ep07:'井边的相遇'};
const title=shortNames[id]||document.querySelector('.topbar h1').textContent,total=original.length;
const el=(tag,cls,text)=>{let e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
const btn=(text,action,cls)=>{let b=el('button',cls,text);b.type='button';b.onclick=action;return b};
const pad=n=>String(n).padStart(2,'0');let page=1,mode='page',zoomOpen=false,expanded=false,io=null,locked=false,touch=null;
function readProgress(){try{return JSON.parse(localStorage.getItem('bible-scroll:comic-progress')||'{}')||{}}catch{return {}}}
let saved=readProgress()[id];let hash=location.hash.match(/(?:^#|&)page=(\d+)/);page=Math.max(1,Math.min(total,Number(hash?.[1]||saved?.page||1)));if(!Number.isInteger(page))page=1;
function storePage(){try{let p=readProgress();p[id]={page,at:Date.now()};localStorage.setItem('bible-scroll:comic-progress',JSON.stringify(p))}catch{}}
function updateHash(){try{history.replaceState(null,'',location.pathname+location.search+'#page='+page)}catch{}}
const top=document.querySelector('.topbar'),heading=top.querySelector('h1'),back=top.querySelector('.back');heading.textContent=title;back.textContent='← 漫画画廊';const ep=el('span','episode-id','NO. '+pad(parseInt(id.slice(2),10)));const rule=el('span','top-rule');top.insertBefore(rule,heading);top.insertBefore(ep,heading);
const tools=el('div','episode-tools'),pageMode=btn('逐页',()=>setMode('page')),scrollMode=btn('长卷',()=>setMode('scroll'));
pageMode.setAttribute('aria-pressed','true');scrollMode.setAttribute('aria-pressed','false');tools.append(pageMode,scrollMode);top.append(tools);
const companion=document.querySelector('.companion-entry');if(companion)companion.prepend(el('span','companion-tag','SCRIPTURE / 经文'));
const viewer=el('section','viewer');viewer.setAttribute('aria-label','逐页漫画阅读器');
const stage=el('div','viewer-stage'),art=el('div','viewer-art'),photo=el('img');photo.decoding='async';photo.tabIndex=0;photo.onclick=()=>openZoom();photo.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openZoom()}};
const prevStage=btn('‹',()=>go(page-1),'stage-arrow'),nextStage=btn('›',()=>go(page+1),'stage-arrow');
prevStage.setAttribute('aria-label','上一页');nextStage.setAttribute('aria-label','下一页');art.append(photo);stage.append(prevStage,art,nextStage);
const label=el('div','viewer-label'),pageNum=el('div','page-number');pageNum.setAttribute('aria-live','polite');
const actions=el('div','page-actions'),prev=btn('← 上一页',()=>go(page-1)),zoomer=btn('放大阅读',()=>openZoom()),next=btn('下一页 →',()=>go(page+1));actions.append(prev,zoomer,next);label.append(pageNum,actions);
const meter=el('div','page-indicator'),meterFill=el('span');meter.append(meterFill);meter.setAttribute('aria-hidden','true');
const thCaption=el('div','thumbnail-caption');thCaption.append(el('span','','PAGE INDEX / 页码导览'),el('span','','点击缩略图跳页 · ← → 翻页'));
const strip=el('nav','thumb-strip');strip.setAttribute('aria-label','漫画页码索引');
const thumbnails=original.map((img,i)=>{let tile=btn('',()=>go(i+1),'thumb-tile');tile.setAttribute('aria-label','第 '+(i+1)+' 页');let thumb=el('span','thumb-art',pad(i+1));thumb.setAttribute('aria-hidden','true');tile.append(thumb,el('span','',pad(i+1)));strip.append(tile);return {tile,thumb}});
viewer.append(stage,label,meter,thCaption,strip);list.before(viewer);list.hidden=true;
const sprite=new Image();sprite.onload=()=>{const resize=()=>{thumbnails.forEach(({thumb},i)=>{let w=thumb.clientWidth,h=thumb.clientHeight;if(!w||!h)return;thumb.classList.add('has-sprite');thumb.style.backgroundImage='url("'+sprite.src+'")';thumb.style.backgroundSize=(w*total)+'px '+h+'px';thumb.style.backgroundPosition=(-w*i)+'px 0'})};resize();window.addEventListener('resize',resize,{passive:true})};sprite.src='../pages/'+id+'/thumbs.webp';
const dialog=el('dialog','episode-zoom');dialog.setAttribute('aria-label','漫画放大查看器');const zh=el('div','zoom-head'),zt=el('span'),zControls=el('div'),zToggle=btn('放大至宽度',()=>{expanded=!expanded;zInner.classList.toggle('expanded',expanded);zToggle.textContent=expanded?'适应屏幕':'放大至宽度'}),zClose=btn('关闭 ×',()=>dialog.close());zControls.append(zToggle,zClose);zh.append(zt,zControls);const zInner=el('div','zoom-inner'),zImg=el('img');zInner.append(zImg);dialog.append(zh,zInner);document.body.append(dialog);dialog.addEventListener('close',()=>{zoomOpen=false});
function openZoom(){if(mode!=='page')return;expanded=false;zInner.classList.remove('expanded');zToggle.textContent='放大至宽度';zImg.src=original[page-1].src;zImg.alt=title+' 第 '+page+' 页';zt.textContent=title+' · '+page+' / '+total;zoomOpen=true;dialog.showModal()}
function sync(){
 const src=original[page-1];photo.src=src.src;photo.alt=title+' 第 '+page+' 页，点击放大';photo.width=src.width||1080;photo.height=src.height||1920;
 pageNum.replaceChildren(document.createTextNode(pad(page)+' / '+pad(total)),el('small','','READING PAGE'));
 prev.disabled=prevStage.disabled=page===1;next.disabled=nextStage.disabled=page===total;meterFill.style.width=(page/total*100)+'%';
 thumbnails.forEach(({tile},i)=>tile.setAttribute('aria-current',String(page===i+1)));let current=thumbnails[page-1]?.tile;if(current&&strip.clientWidth){let delta=current.offsetLeft-strip.offsetLeft-strip.scrollLeft;if(delta<0)strip.scrollLeft+=delta;else if(delta+current.offsetWidth>strip.clientWidth)strip.scrollLeft+=delta+current.offsetWidth-strip.clientWidth}
 if(zoomOpen){zImg.src=src.src;zImg.alt=photo.alt;zt.textContent=title+' · '+page+' / '+total;zInner.scrollTop=0}
 // Load one adjacent page quietly without fetching every original as a thumbnail.
 if(page<total){let preload=new Image();preload.src=original[page].src}
 storePage();updateHash()
}
function go(n){if(!Number.isInteger(n)||n<1||n>total)return;page=n;sync();if(mode==='scroll'){locked=true;original[page-1].scrollIntoView({block:'start',behavior:'instant'});setTimeout(()=>locked=false,300)}}
function setMode(value){
 if(mode===value)return;mode=value;pageMode.setAttribute('aria-pressed',String(mode==='page'));scrollMode.setAttribute('aria-pressed',String(mode==='scroll'));
 list.hidden=mode==='page';viewer.hidden=mode==='scroll';
 if(mode==='page'){io?.disconnect();sync();window.scrollTo({top:0,behavior:'instant'})}
 else {locked=true;original[page-1].scrollIntoView({block:'start',behavior:'instant'});setTimeout(()=>locked=false,300);io?.disconnect();io=new IntersectionObserver(entries=>{if(locked||mode!=='scroll')return;let visible=entries.filter(e=>e.isIntersecting).sort((a,b)=>b.intersectionRatio-a.intersectionRatio)[0];if(visible){let i=original.indexOf(visible.target);if(i>=0&&i+1!==page){page=i+1;storePage();updateHash()}}},{rootMargin:'-60px 0px -32% 0px',threshold:[0,.15,.35,.6]});original.forEach(img=>io.observe(img))}
}
document.addEventListener('keydown',e=>{if(e.ctrlKey||e.altKey||e.metaKey||['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName))return;if(mode==='page'&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){e.preventDefault();go(page+(e.key==='ArrowRight'?1:-1))}});
stage.addEventListener('touchstart',e=>{let t=e.changedTouches[0];if(touch===null)touch={x:t.clientX,y:t.clientY}},{passive:true});
stage.addEventListener('touchend',e=>{if(!touch)return;let t=e.changedTouches[0],dx=t.clientX-touch.x,dy=t.clientY-touch.y;touch=null;if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.5)go(page+(dx<0?1:-1))},{passive:true});
stage.addEventListener('touchcancel',()=>touch=null,{passive:true});
window.addEventListener('hashchange',()=>{let m=location.hash.match(/(?:^#|&)page=(\d+)/);if(m)go(Number(m[1]))});
sync();
})();
