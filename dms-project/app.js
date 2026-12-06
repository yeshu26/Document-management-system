/* Document Management System - front-end implementation of the mini project report.
   Data: localStorage (metadata) + IndexedDB (file contents). No server needed. */
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const OK_EXT=['pdf','docx','xlsx','png','jpg','jpeg'],MAX=25*1024*1024,IDLE=20*60e3,PURGE=30*864e5,YEAR=365*864e5,RANK={view:1,edit:2,owner:3};
let db,me=null,view='home',cur=null,query='',auth='login',last=Date.now(),onSubmit=null,filt={from:'',to:''};

/* ---------- storage ---------- */
const save=()=>localStorage.setItem('dms',JSON.stringify(db));
const idb=new Promise((res,rej)=>{const r=indexedDB.open('dms-files',1);r.onupgradeneeded=()=>r.result.createObjectStore('f');r.onsuccess=()=>res(r.result);r.onerror=rej});
const blob=(mode,fn)=>idb.then(d=>new Promise((res,rej)=>{const q=fn(d.transaction('f',mode).objectStore('f'));q.onsuccess=()=>res(q.result);q.onerror=rej}));
async function sha(t){if(!crypto.subtle)return btoa(t);const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('dms:'+t));return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}
const nid=()=>db.seq++,U=id=>db.users.find(u=>u.id===id)||{name:'(deleted)'},F=id=>db.folders.find(f=>f.id===id),D=id=>db.docs.find(d=>d.id===id);
const size=n=>n>1048576?(n/1048576).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB',date=t=>new Date(t).toLocaleString();
const icon=n=>({pdf:'📕',docx:'📘',xlsx:'📗',png:'🖼️',jpg:'🖼️',jpeg:'🖼️'}[n.split('.').pop().toLowerCase()]||'📄');
const toast=m=>{const t=$('#toast');t.textContent=m;t.className='show';setTimeout(()=>t.className='',2500)};
const log=(action,target,to)=>{db.audit.push({id:nid(),user:me.id,action,target,to:to||me.id,at:Date.now()});save()};

/* ---------- permissions (RBAC) ---------- */
function lvl(it,isDoc){ // 0 none, 1 view, 2 edit, 3 owner/admin
  if(me.role==='Admin'||it.owner===me.id)return 3;
  let b=RANK[(it.shares||{})[me.id]]||0,f=F(isDoc?it.folder:it.parent);
  while(f){b=Math.max(b,RANK[(f.shares||{})[me.id]]||0);f=F(f.parent)}
  return b;
}
const vDocs=()=>db.docs.filter(d=>!d.deleted&&lvl(d,1)>0);
const kids=p=>db.folders.filter(f=>f.parent===p&&lvl(f)>0);

/* ---------- init ---------- */
async function init(){
  db=JSON.parse(localStorage.getItem('dms')||'null');
  if(!db){db={seq:10,users:[],folders:[],docs:[],audit:[]};
    for(const[n,e,p,r]of[['Admin User','admin@dms.com','admin123','Admin'],['Mary Manager','manager@dms.com','manager123','Manager'],['Eddy Employee','employee@dms.com','emp123','Employee']])
      db.users.push({id:db.seq++,name:n,email:e,hash:await sha(p),role:r});
    save()}
  const t=Date.now(); // BR-04: purge after 30 days; retain audit 1 year
  for(const d of db.docs.filter(d=>d.deleted&&t-d.deleted>=PURGE))d.versions.forEach(v=>blob('readwrite',s=>s.delete(d.id+':'+v.no)));
  db.docs=db.docs.filter(d=>!d.deleted||t-d.deleted<PURGE);db.audit=db.audit.filter(a=>t-a.at<YEAR);save();
  const s=JSON.parse(sessionStorage.getItem('dms-s')||'null');
  if(s&&t-s.t<IDLE)me=db.users.find(u=>u.id===s.id)||null;
  render();
}
function touch(){last=Date.now();if(me)sessionStorage.setItem('dms-s',JSON.stringify({id:me.id,t:last}))}
function logout(expired){if(me)log('logout','session');me=null;sessionStorage.removeItem('dms-s');view='home';cur=null;if(expired)toast('Session expired (20 min inactivity)');render()}

/* ---------- views ---------- */
function render(){
  if(me&&Date.now()-last>IDLE)return logout(true);
  $('#app').innerHTML=me?shell():authPage();
}
function authPage(){
  const reg=auth==='register';
  return`<div class="auth"><h1>📁 Document Management System</h1><p>${reg?'Create an account (Employee role)':'Sign in to continue'}</p>
  <form data-form="${auth}">${reg?'<label>Full name</label><input name="name" required>':''}
  <label>Email</label><input name="email" type="email" required><label>Password (min 6 chars)</label><input name="password" type="password" minlength="6" required>
  ${reg?'<label>Confirm password</label><input name="confirm" type="password" required>':''}
  <div class="err" id="err"></div><button class="pri">${reg?'Register':'Login'}</button></form>
  <p style="margin-top:14px">${reg?'Have an account? <a data-act="auth" data-id="login">Login</a>':'New here? <a data-act="auth" data-id="register">Register</a>'}</p>
  ${reg?'':'<div class="demo"><b>Demo accounts</b><br>Admin: admin@dms.com / admin123<br>Manager: manager@dms.com / manager123<br>Employee: employee@dms.com / emp123</div>'}</div>`;
}
function shell(){
  const nav=[['home','🏠 Dashboard'],['files','📂 My Files'],['shared','👥 Shared with me'],['trash','🗑 Trash']];
  if(me.role!=='Employee')nav.push(['audit','📜 Audit Log']);if(me.role==='Admin')nav.push(['users','⚙ User Management']);
  const tree=(p,d)=>kids(p).map(f=>`<a data-act="open" data-id="${f.id}" class="${cur===f.id&&view==='files'?'on':''}" style="padding-left:${8+d*14}px">📁 ${esc(f.name)}</a>${tree(f.id,d+1)}`).join('');
  return`<aside><h2>📁 DMS</h2><div class="nav">${nav.map(([v,l])=>`<a data-act="nav" data-id="${v}" class="${view===v?'on':''}">${l}</a>`).join('')}</div>
  <div class="tree"><small>Folders</small>${tree(null,0)||'<div class="mut">No folders yet</div>'}</div></aside>
  <main><header><input id="q" placeholder="🔍 Search by name or tag, press Enter" value="${esc(query)}"><div class="me">${esc(me.name)} <span class="role">${me.role}</span><button data-act="logout">Logout</button></div></header>
  <section>${page()}</section></main>`;
}
function page(){return({home,files,shared,trash,search,audit,users}[view]||home)()}
const tagsH=d=>d.tags.map(t=>`<span class="tag">${esc(t)}</span>`).join('');
function docRow(d,trash){
  const v=d.versions.find(x=>x.no===d.cur),l=lvl(d,1);
  const days=trash?Math.ceil((PURGE-(Date.now()-d.deleted))/864e5):0;
  return`<tr><td>${icon(v.name)} ${trash?esc(d.title):`<a data-act="details" data-id="${d.id}">${esc(d.title)}</a>`} <small class="mut">v${d.cur}</small></td><td>${esc(U(d.owner).name)}</td><td>${tagsH(d)}</td><td>${size(v.size)}</td><td>${date(v.at)}</td>
  <td class="acts">${trash?`<span class="mut">${days}d left</span><button data-act="restore" data-id="${d.id}">Restore</button><button class="danger" data-act="purge" data-id="${d.id}">Delete forever</button>`
  :`<button data-act="dl" data-id="${d.id}" title="Download">⬇</button>${l>=3?`<button data-act="share" data-k="doc" data-id="${d.id}" title="Share">🔗</button>`:''}${l>=2?`<button class="danger" data-act="del" data-id="${d.id}" title="Delete">🗑</button>`:''}`}</td></tr>`;
}
const table=(rows,empty)=>rows?`<table><tr><th>Name</th><th>Owner</th><th>Tags</th><th>Size</th><th>Modified</th><th></th></tr>${rows}</table>`:`<div class="empty">${empty}</div>`;
const latest=d=>d.versions.find(x=>x.no===d.cur).at;
function home(){
  const ds=vDocs(),mine=ds.filter(d=>d.owner===me.id).length;
  return`<h3 class="t">Welcome, ${esc(me.name)} 👋<span class="sp"><button class="pri" data-act="upload">⬆ Upload document</button></span></h3>
  <div class="cards"><div class="stat"><b>${ds.length}</b><span>Accessible documents</span></div><div class="stat"><b>${mine}</b><span>Owned by me</span></div><div class="stat"><b>${db.folders.filter(f=>lvl(f)>0).length}</b><span>Folders</span></div><div class="stat"><b>${ds.filter(d=>d.owner!==me.id).length}</b><span>Shared with me</span></div></div>
  <h3 class="t">Recent documents</h3>${table(ds.sort((a,b)=>latest(b)-latest(a)).slice(0,6).map(d=>docRow(d)).join(''),'No documents yet. Upload your first one!')}`;
}
function files(){
  const ch=[];for(let f=F(cur);f;f=F(f.parent))ch.unshift(f);
  const fl=kids(cur).map(f=>`<tr><td>📁 <a data-act="open" data-id="${f.id}">${esc(f.name)}</a></td><td>${esc(U(f.owner).name)}</td><td></td><td>—</td><td>—</td><td class="acts">${lvl(f)>=2?`<button data-act="renamef" data-id="${f.id}">✏</button>`:''}${lvl(f)>=3?`<button data-act="share" data-k="folder" data-id="${f.id}">🔗</button><button class="danger" data-act="delf" data-id="${f.id}">🗑</button>`:''}</td></tr>`).join('');
  const dl=vDocs().filter(d=>d.folder===cur).map(d=>docRow(d)).join('');
  return`<div class="crumb"><a data-act="open" data-id="">Home</a>${ch.map(f=>` / <a data-act="open" data-id="${f.id}">${esc(f.name)}</a>`).join('')}</div>
  <h3 class="t">${cur?esc(F(cur).name):'My Files'}<span class="sp"><button data-act="newf">📁 New folder</button><button class="pri" data-act="upload">⬆ Upload</button></span></h3>
  ${table(fl+dl,'This folder is empty.')}`;
}
function shared(){return`<h3 class="t">Shared with me</h3>${table(vDocs().filter(d=>d.owner!==me.id).map(d=>docRow(d)).join(''),'Nothing has been shared with you yet.')}`}
function trash(){return`<h3 class="t">Trash <small class="mut">(auto-deleted after 30 days)</small></h3>${table(db.docs.filter(d=>d.deleted&&(me.role==='Admin'||d.owner===me.id)).map(d=>docRow(d,1)).join(''),'Trash is empty.')}`}
function search(){
  const q=query.toLowerCase(),f=filt.from?new Date(filt.from).getTime():0,t=filt.to?new Date(filt.to).getTime()+864e5:Infinity;
  const r=vDocs().filter(d=>(!q||d.title.toLowerCase().includes(q)||d.tags.some(x=>x.toLowerCase().includes(q)))&&d.versions[0].at>=f&&d.versions[0].at<t);
  return`<h3 class="t">Search results for “${esc(query)}”</h3><div class="row" style="max-width:420px;margin-bottom:14px"><div><label>Uploaded from</label><input type="date" id="df" value="${filt.from}"></div><div><label>to</label><input type="date" id="dt" value="${filt.to}"></div></div>${table(r.map(d=>docRow(d)).join(''),'No matching documents.')}`;
}
function audit(){
  const rows=db.audit.filter(a=>me.role==='Admin'||a.user===me.id||a.to===me.id).sort((a,b)=>b.at-a.at).slice(0,200);
  return`<h3 class="t">Audit Log ${me.role==='Manager'?'<small class="mut">(your actions and actions on your documents)</small>':''}</h3>${rows.length?`<table><tr><th>Time</th><th>User</th><th>Action</th><th>Target</th></tr>${rows.map(a=>`<tr><td>${date(a.at)}</td><td>${esc(U(a.user).name)}</td><td><span class="badge">${esc(a.action)}</span></td><td>${esc(a.target)}</td></tr>`).join('')}</table>`:'<div class="empty">No activity yet.</div>'}`;
}
function users(){
  return`<h3 class="t">User Management</h3><table><tr><th>Name</th><th>Email</th><th>Role</th></tr>${db.users.map(u=>`<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td><select data-role="${u.id}" ${u.id===me.id?'disabled':''}>${['Admin','Manager','Employee'].map(r=>`<option ${u.role===r?'selected':''}>${r}</option>`).join('')}</select></td></tr>`).join('')}</table>`;
}

/* ---------- modals ---------- */
function modal(title,body,fn){$('#modal').innerHTML=`<div class="box"><h3>${title}<button type="button" data-act="close">×</button></h3><form>${body}</form></div>`;$('#modal').hidden=false;onSubmit=fn}
const closeM=()=>{$('#modal').hidden=true;onSubmit=null};
function fileErr(f){if(!f||!f.size)return'Please choose a file';const e=f.name.split('.').pop().toLowerCase();if(!OK_EXT.includes(e))return'Allowed types: '+OK_EXT.join(', ').toUpperCase();if(f.size>MAX)return'File is larger than 25 MB'}
const path=f=>{const a=[];for(;f;f=F(f.parent))a.unshift(f.name);return a.join(' / ')};
async function putVersion(d,file){const no=Math.max(0,...d.versions.map(v=>v.no))+1;await blob('readwrite',s=>s.put(file,d.id+':'+no));d.versions.push({no,name:file.name,size:file.size,by:me.id,at:Date.now()});d.cur=no}
function uploadModal(){
  const opts=db.folders.filter(f=>lvl(f)>=2).map(f=>`<option value="${f.id}" ${f.id===cur?'selected':''}>${esc(path(f))}</option>`).join('');
  modal('Upload document',`<label>File (PDF, DOCX, XLSX, PNG, JPG – max 25 MB)</label><input type="file" name="file" required accept=".pdf,.docx,.xlsx,.png,.jpg,.jpeg">
  <label>Title</label><input name="title"><label>Tags (comma separated)</label><input name="tags" placeholder="report, 2026"><label>Folder</label><select name="folder"><option value="">Home (root)</option>${opts}</select>
  <div class="err" id="merr"></div><button class="pri" style="margin-top:12px">Upload</button>`,async fd=>{
    const f=fd.get('file'),e=fileErr(f);if(e)return $('#merr').textContent=e;
    const d={id:nid(),title:(fd.get('title')||f.name).trim(),folder:fd.get('folder')?+fd.get('folder'):null,owner:me.id,tags:fd.get('tags').split(',').map(x=>x.trim()).filter(Boolean),shares:{},deleted:null,versions:[],cur:0};
    await putVersion(d,f);db.docs.push(d);log('upload',d.title);closeM();toast('Uploaded as version 1');render()});
}
function details(id){
  const d=D(id);if(!d||!lvl(d,1))return toast('Access denied');const l=lvl(d,1);
  modal(`${icon(d.versions[0].name)} ${esc(d.title)}`,`<p class="mut">Owner: ${esc(U(d.owner).name)} · Tags: ${tagsH(d)||'none'} · Your access: ${['','view','edit','owner'][l]}</p>
  <table><tr><th>Ver</th><th>File</th><th>Size</th><th>Uploaded</th><th></th></tr>${[...d.versions].reverse().map(v=>`<tr><td>v${v.no} ${v.no===d.cur?'<span class="badge">current</span>':''}</td><td>${esc(v.name)}</td><td>${size(v.size)}</td><td>${date(v.at)}<br><small class="mut">${esc(U(v.by).name)}</small></td>
  <td class="acts"><button type="button" data-act="dl" data-id="${d.id}" data-v="${v.no}">⬇</button>${l>=3&&v.no!==d.cur?`<button type="button" data-act="restorev" data-id="${d.id}" data-v="${v.no}">Restore</button>`:''}</td></tr>`).join('')}</table>
  ${l>=2?`<label>Upload a new version</label><input type="file" name="file" required accept=".pdf,.docx,.xlsx,.png,.jpg,.jpeg"><div class="err" id="merr"></div><button class="pri">Upload new version</button>`:''}`,async fd=>{
    const f=fd.get('file'),e=fileErr(f);if(e)return $('#merr').textContent=e;
    await putVersion(d,f);log('update',`${d.title} (v${d.cur})`,d.owner);toast('New version v'+d.cur+' created');closeM();render()});
}
function shareModal(k,id){
  const it=k==='doc'?D(id):F(id);if(!it||lvl(it,k==='doc')<3)return toast('Only the owner can share');it.shares=it.shares||{};
  const name=k==='doc'?it.title:it.name,cand=db.users.filter(u=>u.id!==it.owner&&u.id!==me.id&&!it.shares[u.id]);
  modal(`Share “${esc(name)}”`,`<div class="row"><div><label>User</label><select name="uid">${cand.map(u=>`<option value="${u.id}">${esc(u.name)} (${u.role})</option>`).join('')||'<option value="">No more users</option>'}</select></div>
  <div><label>Permission</label><select name="lvl"><option>view</option><option>edit</option></select></div><button class="pri">Share</button></div>
  <table>${Object.entries(it.shares).map(([u,l])=>`<tr><td>${esc(U(+u).name)}</td><td><span class="badge">${l}</span></td><td class="acts"><button type="button" class="danger" data-act="unshare" data-k="${k}" data-id="${id}" data-u="${u}">Revoke</button></td></tr>`).join('')||'<tr><td class="mut">Not shared with anyone.</td></tr>'}</table>`,fd=>{
    if(!fd.get('uid'))return;it.shares[fd.get('uid')]=fd.get('lvl');log('share',`${name} → ${U(+fd.get('uid')).name} (${fd.get('lvl')})`,it.owner);shareModal(k,id);render()});
}
function ask(title,label,val,fn){modal(title,`<label>${label}</label><input name="v" value="${esc(val)}" required autofocus><button class="pri" style="margin-top:12px">Save</button>`,fd=>{const v=fd.get('v').trim();if(!/^[^\\\/:*?"<>|]+$/.test(v))return toast('Invalid name');fn(v);closeM();render()})}

/* ---------- actions ---------- */
async function download(id,v){
  const d=D(id);if(!d||!lvl(d,1))return toast('Access denied: you do not have permission');
  const ver=d.versions.find(x=>x.no===(v||d.cur)),b=await blob('readonly',s=>s.get(d.id+':'+ver.no));if(!b)return toast('File content missing');
  const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=ver.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);log('download',`${d.title} (v${ver.no})`,d.owner);render();
}
function delFolder(id){
  const f=F(id),ids=[id];for(let i=0;i<ids.length;i++)db.folders.filter(x=>x.parent===ids[i]).forEach(x=>ids.push(x.id));
  const inside=db.docs.filter(d=>!d.deleted&&ids.includes(d.folder));
  if((ids.length>1||inside.length)&&!confirm('Folder is not empty. Delete it with everything inside? (documents go to Trash)'))return;
  inside.forEach(d=>d.deleted=Date.now());db.folders=db.folders.filter(x=>!ids.includes(x.id));if(ids.includes(cur))cur=null;log('delete folder',f.name);render();toast('Folder deleted');
}
const acts={
  auth:id=>{auth=id;render()},nav:id=>{view=id;if(id==='files')cur=null;query='';render()},open:id=>{view='files';cur=id?+id:null;render()},logout:()=>logout(),close:closeM,
  upload:uploadModal,details:id=>details(+id),dl:(id,e)=>download(+id,+e.dataset.v||0),share:(id,e)=>shareModal(e.dataset.k,+id),
  newf:()=>ask('New folder','Folder name','',v=>{db.folders.push({id:nid(),name:v,parent:cur,owner:me.id,shares:{}});log('create folder',v)}),
  renamef:id=>{const f=F(+id);ask('Rename folder','Folder name',f.name,v=>{log('rename folder',`${f.name} → ${v}`);f.name=v})},delf:id=>delFolder(+id),
  del:id=>{const d=D(+id);if(lvl(d,1)<2)return toast('Permission denied');if(confirm(`Move “${d.title}” to Trash? You can restore it within 30 days.`)){d.deleted=Date.now();log('delete',d.title,d.owner);render()}},
  restore:id=>{const d=D(+id);d.deleted=null;log('restore',d.title);render()},
  purge:id=>{const d=D(+id);if(confirm('Permanently delete? This cannot be undone.')){d.versions.forEach(v=>blob('readwrite',s=>s.delete(d.id+':'+v.no)));db.docs=db.docs.filter(x=>x!==d);log('purge',d.title);render()}},
  restorev:(id,e)=>{const d=D(+id);d.cur=+e.dataset.v;log('restore version',`${d.title} → v${d.cur}`,d.owner);toast('Restored v'+d.cur);details(d.id);render()},
  unshare:(id,e)=>{const it=e.dataset.k==='doc'?D(+id):F(+id);delete it.shares[e.dataset.u];log('unshare',it.title||it.name,it.owner);shareModal(e.dataset.k,+id);render()}
};

/* ---------- events ---------- */
document.addEventListener('click',async e=>{
  touch();const el=e.target.closest('[data-act]');
  if(e.target.id==='modal')return closeM();if(!el)return;e.preventDefault();
  try{await acts[el.dataset.act](el.dataset.id,el);save()}catch(err){console.error(err);toast('Something went wrong')}
});
document.addEventListener('keydown',e=>{touch();if(e.key==='Escape')closeM();if(e.target.id==='q'&&e.key==='Enter'){query=e.target.value.trim();view='search';render();$('#q').focus()}});
document.addEventListener('change',e=>{
  if(e.target.dataset.role){const u=db.users.find(x=>x.id===+e.target.dataset.role);log('change role',`${u.name}: ${u.role} → ${e.target.value}`);u.role=e.target.value;save();toast('Role updated')}
  if(e.target.id==='df'||e.target.id==='dt'){filt.from=$('#df').value;filt.to=$('#dt').value;render()}
});
document.addEventListener('submit',async e=>{
  e.preventDefault();const form=e.target,fd=new FormData(form),t=form.dataset.form,err=m=>{$('#err').textContent=m};
  if(t==='login'){
    const em=fd.get('email').trim().toLowerCase(),u=db.users.find(x=>x.email===em);
    if(!u||u.hash!==await sha(fd.get('password')))return err('Invalid email or password');
    me=u;touch();log('login','session');view='home';return render()}
  if(t==='register'){
    const em=fd.get('email').trim().toLowerCase();
    if(db.users.some(x=>x.email===em))return err('Email already registered');
    if(fd.get('password')!==fd.get('confirm'))return err('Passwords do not match');
    const u={id:nid(),name:fd.get('name').trim(),email:em,hash:await sha(fd.get('password')),role:'Employee'};db.users.push(u);save();
    auth='login';render();return toast('Account created. Please login.')}
  if(onSubmit){try{await onSubmit(fd);save()}catch(x){console.error(x);toast('Something went wrong')}}
});
setInterval(()=>{if(me&&Date.now()-last>IDLE)logout(true)},30e3);
init();
