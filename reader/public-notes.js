/*
 * Public notebook: reading is anonymous and same-origin; only YanLvLab may
 * write through GitHub's Contents API. Credentials live solely in this closure
 * for the current tab, never in any storage, URL, payload, or console.
 */
const publicNotebook = (() => {
  'use strict';
  const OWNER='YanLvLab', REPO='bible-scroll', BRANCH='main', OWNER_ID=154962813;
  const SCHEMA='bible-scroll.public-notes.v1', API='https://api.github.com';
  const PATH='/repos/'+OWNER+'/'+REPO+'/contents/reader/public-notes.json';
  const MAX_BYTES=750*1024;
  let token='', notes=[], ready=false, problem='', busy=false, generation=0;

  const empty=()=>({schema:SCHEMA,author:OWNER,notes:[]});
  const uuid=()=>crypto.randomUUID?.()||String(Date.now())+'-'+Math.random().toString(36).slice(2);
  const isDate=v=>typeof v==='string'&&Number.isFinite(Date.parse(v));
  const number=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
  function validNote(n){
    return n&&typeof n.id==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(n.id)
      &&typeof n.rev==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(n.rev)
      &&typeof n.source==='string'&&/^[0-9a-f]{64}$/i.test(n.source)
      &&number(n.book,0,73)&&number(n.chapter,0,500)&&number(n.verse,0,1000)
      &&number(n.page,1,1000000)&&typeof n.verseLabel==='string'&&n.verseLabel.length<=32
      &&typeof n.quote==='string'&&n.quote.length<=5000&&typeof n.body==='string'
      &&n.body.trim()&&n.body.length<=20000&&isDate(n.created)&&isDate(n.updated);
  }
  function cleanNote(n){
    return {id:n.id,rev:n.rev,source:n.source,book:n.book,chapter:n.chapter,verse:n.verse,
      verseLabel:n.verseLabel,page:n.page,quote:n.quote,body:n.body,created:n.created,updated:n.updated};
  }
  function check(doc){
    if(!doc||doc.schema!==SCHEMA||doc.author!==OWNER||!Array.isArray(doc.notes)||
      !doc.notes.every(validNote)||new Set(doc.notes.map(n=>n.id)).size!==doc.notes.length)
      throw Error('公开笔记资料格式不正确，未进行覆盖。');
    return {...empty(),notes:doc.notes.map(cleanNote)};
  }
  function asText(doc){return JSON.stringify(check(doc),null,2)+'\n'}
  function b64(text){
    let bytes=new TextEncoder().encode(text);
    if(bytes.length>MAX_BYTES)throw Error('公开笔记文件已接近大小上限，需先整理或分卷；本次未上传。');
    let code='';for(let i=0;i<bytes.length;i+=16384)code+=String.fromCharCode(...bytes.subarray(i,i+16384));
    return btoa(code);
  }
  function unb64(str){
    if(typeof str!=='string'||str.length>MAX_BYTES*2)throw Error('公开笔记文件体积或编码异常。');
    const raw=atob(str.replace(/\s/g,''));
    return new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(raw,x=>x.charCodeAt(0)));
  }
  function set(doc){
    notes=check(doc).notes;ready=true;problem='';
    generation++;return notes;
  }
  async function api(key,path,{method='GET',body,signal}={}){
    let response;
    try{
      response=await fetch(API+path,{method,credentials:'omit',cache:'no-store',redirect:'error',signal,
        headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+key,'X-GitHub-Api-Version':'2022-11-28',
          ...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
    }catch{throw Error('无法连接 GitHub API，请检查网络后重试。')}
    if(!response.ok){
      const status=response.status;
      const message=status===401?'GitHub 令牌无效或已过期。':status===403?'令牌缺少权限、请求受限或仓库规则不允许写入。':status===404?'未找到指定仓库或公开笔记文件，请检查令牌权限。':status===409||status===422?'GitHub 文件版本发生变化，请重新读取后再试。':'GitHub API 暂不可用，请稍后再试。';
      throw Object.assign(Error(message),{status});
    }
    try{return await response.json()}catch{throw Error('GitHub 返回资料格式异常。')}
  }
  async function readRepo(key){
    const r=await api(key,PATH+'?ref='+BRANCH);
    if(r.type!=='file'||r.encoding!=='base64'||typeof r.sha!=='string'||!r.sha)throw Error('GitHub 已有公开笔记文件格式异常，未进行覆盖。');
    let doc;try{doc=check(JSON.parse(unb64(r.content)))}catch{throw Error('GitHub 公开笔记文件损坏或格式不符合要求，未进行覆盖。')}
    return {doc,sha:r.sha};
  }
  async function load(){
    // Never let an older anonymous Pages response overwrite current API data.
    const request=++generation;
    try{
      let r=await fetch('public-notes.json',{credentials:'omit',cache:'no-store',redirect:'error'});
      if(!r.ok)throw Error('公开笔记暂时不可用。');
      let doc=check(await r.json());
      if(request!==generation||token)return;
      set(doc);
    }catch{
      if(request!==generation||token)return;
      ready=false;problem='公开笔记暂时不可用，可稍后刷新；你的本地笔记不受影响。';
    }
    refresh();
  }
  async function connect(key){
    if(busy)throw Error('请等待当前操作完成。');
    if(!key||typeof key!=='string'||!/^github_pat_[A-Za-z0-9_]+$/.test(key))throw Error('请输入细粒度 GitHub 个人访问令牌（github_pat_…）。');
    busy=true;refresh();
    try{
      let user=await api(key,'/user');
      if(String(user.login).toLowerCase()!==OWNER.toLowerCase()||user.id!==OWNER_ID)throw Error('此 GitHub 账号不是画卷馆主。');
      let repo=await api(key,'/repos/'+OWNER+'/'+REPO);
      if(String(repo.full_name).toLowerCase()!==(OWNER+'/'+REPO).toLowerCase()||repo.owner?.id!==OWNER_ID||repo.private!==false||repo.default_branch!==BRANCH||repo.permissions?.push!==true)
        throw Error('未确认此账号对指定公开仓库 main 分支的写入权限。');
      const remote=await readRepo(key);
      token=key;set(remote.doc);
    }finally{busy=false;refresh()}
  }
  function disconnect(){
    if(busy)return false;
    token='';generation++;
    // Last confirmed public snapshot remains visible; credentials are dropped.
    refresh();return true;
  }
  function normalize(draft,body,old){
    const now=new Date().toISOString();
    const n={id:old?.id||uuid(),rev:uuid(),source:draft.source,book:draft.book,chapter:draft.chapter,verse:draft.verse,
      verseLabel:String(draft.verseLabel??draft.verse??0),page:draft.page,quote:String(draft.quote||''),
      body:body.trim(),created:old?.created||now,updated:now};
    if(!validNote(n))throw Error('这条笔记的经节位置或内容不符合公开笔记格式。');
    return n;
  }
  function apply(doc,op){
    let next=doc.notes.slice(),at=next.findIndex(n=>n.id===op.id);
    if(op.type==='create'){
      if(at!==-1)throw Error('该公开笔记编号已存在，未重复发布。');
      next.push(op.note);
    }else{
      // No snapshot merge: operation is conditional on this individual note
      // still existing at the exact revision displayed when the user opened it.
      // A stale edit cannot recreate a deleted entry.
      if(at===-1||next[at].rev!==op.rev)throw Error('此笔记已被其他设备编辑或删除。请复制当前草稿，重新打开最新记录后再编辑。');
      if(op.type==='delete')next.splice(at,1);else next[at]=op.note;
    }
    return {...empty(),notes:next};
  }
  async function mutate(op){
    if(!token)throw Error('请先连接馆主 GitHub 账号。');
    if(busy)throw Error('请等待上一个公开笔记同步完成。');
    busy=true;refresh();
    // Keep one operation in flight. A failed PUT with unknown outcome is never
    // retried blindly. Only a server-declared optimistic conflict is reread.
    try{
      for(let attempt=0;attempt<3;attempt++){
        const r=await readRepo(token);set(r.doc);
        let next=apply(r.doc,op),encoded=b64(asText(next));
        try{
          await api(token,PATH,{method:'PUT',body:{message:op.type==='delete'?'删除一条公开读经笔记':op.type==='edit'?'更新一条公开读经笔记':'新增一条公开读经笔记',
            content:encoded,sha:r.sha,branch:BRANCH}});
          // Re-read the accepted file. If another device wrote after this one,
          // display their latest remote state too.
          try{set((await readRepo(token)).doc)}catch{set(next)}
          return op.note||null;
        }catch(e){
          if(e.status===409||e.status===422){
            // Re-read to distinguish a real SHA conflict from a write rule or
            // validation rejection. Never retry an unchanged rejected version.
            const latest=await readRepo(token);set(latest.doc);
            if(latest.sha===r.sha||attempt===2)throw e;
            continue;
          }
          if(!e.status){
            // A transport error can hide a successful write. Check the exact
            // operation before returning; never send it again automatically.
            try{
              const latest=await readRepo(token);set(latest.doc);
              const seen=latest.doc.notes.find(n=>n.id===op.id);
              if(op.type==='delete'?!seen:seen?.rev===op.note.rev)return op.note||null;
              throw Error('本次同步未确认，请重新连接检查对应公开笔记后再重试。');
            }catch{throw Error('本次同步结果尚未确认，请断开后重新连接，先检查公开笔记是否已出现，不要重复发布。')}
          }
          throw e;
        }
      }
    }finally{busy=false;refresh()}
  }
  async function publish(draft,body,editing){
    const n=normalize(draft,body,editing?draft:null);
    return mutate({type:editing?'edit':'create',id:n.id,rev:editing?draft.rev:null,note:n});
  }
  async function remove(n){return mutate({type:'delete',id:n.id,rev:n.rev})}
  function all(){return notes.map(n=>({...n,_isPublic:true}))}
  function state(){return {connected:!!token,busy,ready,problem,count:notes.length}}
  function refresh(){
    if(typeof refreshPublicNotebookUI==='function')refreshPublicNotebookUI();
  }
  return {load,connect,disconnect,publish,remove,all,state};
})();
