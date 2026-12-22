(()=>{
// Dafati V6 beta, first-party REST only; no service secrets or third-party scripts.
const BASE="https://htiwjholtwesipaelewe.supabase.co", KEY="sb_publishable_Pized1ixuqlIBBs06qJlZA_-FBBuzy9";
let session=null, refreshJob=null;
const STORE='dafati-v6-session:'+BASE+':'+location.pathname.replace(/index\.html$/,'');
const LOCK=STORE+':lock';
function canRemember(){try{return !!navigator.locks?.request&&!!window.localStorage&&!!crypto.randomUUID}catch{return false}}
function stored(){try{const a=JSON.parse(localStorage.getItem(STORE)||'null');return a&&typeof a.id==='string'&&typeof a.marker==='string'&&typeof a.refresh==='string'?a:null}catch{return null}}
function forget(){localStorage.removeItem(STORE)}
function persist(a){localStorage.setItem(STORE,json({id:a.id,marker:a.marker,refresh:a.refresh}))}
function guarded(fn){return canRemember()?navigator.locks.request(LOCK,fn):fn()}
function validateTokens(a){if(typeof a?.access_token!=='string'||typeof a.refresh_token!=='string'||!Number.isFinite(Number(a.expires_in))||Number(a.expires_in)<=0)throw Error('Invalid auth session')}
function buildSession(p,a,remember,marker){validateTokens(a);return {...p,token:a.access_token,refresh:a.refresh_token,expires:Date.now()+Number(a.expires_in)*1000,remember,marker}}
async function renewed(refresh,expected,remember,marker){
 const a=await auth('token?grant_type=refresh_token','POST',{refresh_token:refresh});
 validateTokens(a);
 const p=await who(a.access_token);
 if(p.id!==expected||!p.enabled)throw Object.assign(Error('Account unavailable'),{status:403});
 return buildSession(p,a,remember,marker);
}
function publicIdentity(a){return {id:a.id,email:a.email,role:a.role,enabled:a.enabled,approved:a.approved,remember:a.remember}}

const json=(v)=>JSON.stringify(v);
// First-party daily analytics: random browser ID rotates daily; no account or content in anonymous events.
let dailyBrowser=null;
function analyticsDay(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Qatar',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}
function browserDayId(){
 const day=analyticsDay();if(dailyBrowser?.day===day)return dailyBrowser.id;
 let id;try{const saved=JSON.parse(localStorage.getItem('dafati-analytics-day')||'null');if(saved?.day===day&&/^[0-9a-f-]{36}$/i.test(saved.id))id=saved.id}catch{}
 id=id||crypto.randomUUID();dailyBrowser={day,id};try{localStorage.setItem('dafati-analytics-day',json(dailyBrowser))}catch{}return id;
}
let sentEvents=new Set(), sentDay='';
async function telemetry(kind,token=null,accountId=''){
 try{
  const day=analyticsDay();if(sentDay!==day){sentEvents.clear();sentDay=day}
  const key=kind+':'+accountId;if(sentEvents.has(key))return;sentEvents.add(key);
  const h={apikey:KEY,'Content-Type':'application/json'};if(token)h.Authorization='Bearer '+token;
  const r=await fetch(BASE+'/rest/v1/rpc/dafati_record_analytics',{method:'POST',headers:h,body:json({event_kind:kind,browser_id:kind==='active'?null:browserDayId()}),cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
  if(!r.ok)sentEvents.delete(key);
 }catch{sentEvents.delete(kind+':'+accountId)}
}
async function request(path,{method='GET',body,token=null,headers={},binary=false}={}){
 const h={apikey:KEY,...headers};
 if(token)h.Authorization='Bearer '+token;
 if(body!==undefined&&!(body instanceof Blob)){h['Content-Type']='application/json';body=json(body)}
 let r;try{r=await fetch(BASE+path,{method,headers:h,body,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'})}catch(e){void telemetry('cloud_error');throw e}
 if(r.status>=500)void telemetry('cloud_error');
 if(!r.ok){const err=new Error('Request failed ('+r.status+')');err.status=r.status;try{const data=await r.json();if(typeof data?.error_code==='string')err.code=data.error_code;else if(typeof data?.code==='string')err.code=data.code}catch{}throw err}
 if(binary)return r.blob();
 const t=await r.text();return t?JSON.parse(t):null;
}
function auth(path,method='GET',body,token){return request('/auth/v1/'+path,{method,body,token})}
function rest(path,method='GET',body,token,headers){return request('/rest/v1/'+path,{method,body,token,headers})}
function one(a){if(!Array.isArray(a)||a.length!==1)throw Error('Unexpected result');return a[0]}
async function active(expected){
 if(!session||session.id!==expected)throw Error('Account changed');
 const old=session;
 if(old.remember&&stored()?.marker!==old.marker)throw Error('Remembered session changed');
 if(Date.now()+60000<old.expires)return old;
 if(!refreshJob)refreshJob=guarded(async()=>{
  if(session!==old)throw Error('Account changed');
  const rec=old.remember?stored():null;
  if(old.remember&&(rec?.marker!==old.marker||rec.id!==expected))throw Error('Remembered session changed');
  const next=await renewed(rec?.refresh||old.refresh,expected,old.remember,old.marker);
  if(session!==old)throw Error('Account changed');
  if(next.remember)persist(next);
  session=next;return next;
 }).finally(()=>{refreshJob=null});
 const next=await refreshJob;
 if(next.id!==expected)throw Error('Account changed');
 return next;
}
async function who(token){
 const u=await auth('user','GET',undefined,token);
 const p=one(await rest('dafati_profiles?select=user_id,role,enabled,approved_at&user_id=eq.'+encodeURIComponent(u.id),'GET',undefined,token));
 return {id:u.id,email:u.email,role:p.role,enabled:p.enabled,approved:p.approved_at};
}
const docPath=(id,file)=>{if(!/^[a-zA-Z0-9_-]{1,100}$/.test(file))throw Error('Invalid document ID');return id+'/'+file};
const redirect=()=>location.origin+location.pathname;
window.dafatiCloud={
 visit(){return telemetry('visit')},
 async activity(id){try{const a=await active(id);await telemetry('active',a.token,id)}catch{}},
 async publicReleases(){return rest('dafati_releases?select=version,title_ar,title_en,notes_ar,notes_en,active,updated_at&active=eq.true&limit=100')},
 async backupList20(id){const a=await active(id);return rest('rpc/dafati_backup_list','POST',{},a.token)},
 async backupPreference20(id,enabled){const a=await active(id);return rest('rpc/dafati_backup_preference','POST',{p_enabled:!!enabled},a.token)},
 async backupCatalog20(id,snapshot){const a=await active(id);return rest('rpc/dafati_backup_catalog','POST',{p_snapshot:snapshot},a.token)},
 async backupFile20(id,snapshot,doc){const a=await active(id);return request('/functions/v1/dafati-backup-worker',{method:'POST',body:{action:'restore',snapshot,doc},token:a.token,binary:true})},
 async backupOwner20(id){const a=await active(id);return rest('rpc/dafati_backup_owner_status','POST',{},a.token)},
 async ownerReleases(id){const a=await active(id);return rest('dafati_releases?select=version,title_ar,title_en,notes_ar,notes_en,source_notes_ar,source_notes_en,active,archived,updated_at&limit=100','GET',undefined,a.token)},
 async saveRelease(id,record,exists){const a=await active(id),{version,...fields}=record;return one(exists?await rest('dafati_releases?version=eq.'+encodeURIComponent(version),'PATCH',{...fields,updated_at:new Date().toISOString()},a.token,{Prefer:'return=representation'}):await rest('dafati_releases','POST',{version,...fields,updated_at:new Date().toISOString()},a.token,{Prefer:'return=representation'}))},
 async ownerNotices(id){const a=await active(id);return rest('dafati_notices?select=*&order=updated_at.desc&limit=100','GET',undefined,a.token)},
 async noticeCounts(id){const a=await active(id);return rest('rpc/dafati_notice_counts','POST',{},a.token)},
 async saveNotice(id,record){const a=await active(id),{id:notice,...fields}=record;return one(await rest(notice?'dafati_notices?id=eq.'+encodeURIComponent(notice):'dafati_notices',notice?'PATCH':'POST',{...fields,updated_at:new Date().toISOString()},a.token,{Prefer:'return=representation'}))},
 async activeNotices(id){const a=await active(id),now=encodeURIComponent(new Date().toISOString());const rows=await rest('dafati_notices?select=id,template,title,body,starts_at,ends_at,active&active=eq.true&starts_at=lte.'+now+'&ends_at=gt.'+now+'&order=starts_at.desc&limit=100','GET',undefined,a.token);if(!rows.length)return [];const ids=rows.map(x=>x.id).join(',');const seen=await rest('dafati_notice_views?select=notice_id&user_id=eq.'+encodeURIComponent(id)+'&notice_id=in.('+encodeURIComponent(ids)+')','GET',undefined,a.token);const viewed=new Set(seen.map(x=>x.notice_id));return rows.filter(x=>!viewed.has(x.id))},
 async markNotice(id,notice){const a=await active(id);try{await rest('dafati_notice_views','POST',{notice_id:notice},a.token,{Prefer:'return=minimal'})}catch(e){if(e.code!=='23505')throw e}},
 async personalProfile(id){const a=await active(id),rows=await rest('dafati_personal_profiles?select=display_name,phone,avatar&user_id=eq.'+encodeURIComponent(id),'GET',undefined,a.token);return rows[0]||null},
 async savePersonalProfile(id,record,exists){const a=await active(id);const fields={display_name:record.display_name,phone:record.phone,avatar:record.avatar,updated_at:new Date().toISOString()};return one(await rest(exists?'dafati_personal_profiles?user_id=eq.'+encodeURIComponent(id):'dafati_personal_profiles',exists?'PATCH':'POST',fields,a.token,{Prefer:'return=representation'}))},
 async changeEmail(id,email){const a=await active(id);return auth('user?redirect_to='+encodeURIComponent(redirect()),'PUT',{email},a.token)},
 async noticeHistory(id){const a=await active(id);const views=await rest('dafati_notice_views?select=notice_id&user_id=eq.'+encodeURIComponent(id)+'&order=viewed_at.desc&limit=100','GET',undefined,a.token);if(!views.length)return [];return rest('dafati_notices?select=id,template,title,body,starts_at,ends_at,active&id=in.('+encodeURIComponent(views.map(x=>x.notice_id).join(','))+')&order=starts_at.desc&limit=100','GET',undefined,a.token)},
 async recordVersion(id,version){const a=await active(id),fields={version,seen_at:new Date().toISOString()},filter='dafati_account_versions?user_id=eq.'+encodeURIComponent(id);const rows=await rest(filter,'PATCH',fields,a.token,{Prefer:'return=representation'});if(rows.length)return;try{await rest('dafati_account_versions','POST',fields,a.token,{Prefer:'return=minimal'})}catch(e){if(e.code!=='23505')throw e;await rest(filter,'PATCH',fields,a.token,{Prefer:'return=minimal'})}},
 async versionCounts(id){const a=await active(id);return rest('rpc/dafati_version_counts','POST',{},a.token)},
 async adminEvents(id){const a=await active(id);return rest('dafati_admin_events?select=happened_at,action,target,state&order=id.desc&limit=100','GET',undefined,a.token)},
 async ownerDashboard27(id){const a=await active(id);return rest('rpc/dafati_owner_dashboard27','POST',{},a.token)},
 async ownerStats(id){const a=await active(id);return rest('rpc/dafati_owner_stats','POST',{},a.token)},
 async mode(){return one(await rest('dafati_settings?select=registration_mode&id=eq.1')).registration_mode},
 async register(email,password){return auth('signup?redirect_to='+encodeURIComponent(redirect()),'POST',{email,password})},
 async resend(email){return auth('resend?redirect_to='+encodeURIComponent(redirect()),'POST',{type:'signup',email})},
 async reset(email){return auth('recover?redirect_to='+encodeURIComponent(redirect()),'POST',{email})},
 async recover(token,password){await auth('user','GET',undefined,token);await auth('user','PUT',{password},token);await auth('logout','POST',undefined,token).catch(()=>{})},
 canRemember,
 hasRemembered(){return canRemember()&&!!stored()},
 async login(email,password,remember=false){
  if(session)throw Error('Sign out first');
  if(remember&&!canRemember())throw Error('Remembering is unavailable');
  return guarded(async()=>{
   const a=await auth('token?grant_type=password','POST',{email,password});
   const p=await who(a.access_token);
   if(!p.enabled){await auth('logout','POST',undefined,a.access_token).catch(()=>{});return p}
   const next=buildSession(p,a,remember,crypto.randomUUID());
   // Explicit login replaces any previous remembered account on this browser.
   if(remember)persist(next);else if(stored())forget();
   session=next;return publicIdentity(next);
  })
 },
 async restore(){
  if(session||!canRemember())return null;
  return guarded(async()=>{
   const rec=stored();if(!rec)return null;
   try{const next=await renewed(rec.refresh,rec.id,true,rec.marker);persist(next);session=next;return publicIdentity(next)}
   catch(e){if([400,401,403].includes(e.status))forget();throw e}
  })
 },
 async setRemember(id,on){
  if(on&&!canRemember())throw Error('Remembering is unavailable');
  return guarded(async()=>{
   if(!session||session.id!==id)throw Error('Account changed');
   const old=session;
   if(old.remember){const rec=stored();if(rec?.marker!==old.marker||rec.id!==id)throw Error('Remembered session changed');session={...old,refresh:rec.refresh}}
   const next={...session,remember:Boolean(on)};
   if(on)persist(next);else if(stored()?.marker===old.marker)forget();
   session=next;return publicIdentity(next);
  })
 },
 async logout(){
  return guarded(async()=>{
   const old=session;session=null;
   if(old?.remember&&stored()?.marker===old.marker)forget();
   if(old)await auth('logout?scope=local','POST',undefined,old.token).catch(()=>{});
  })
 },
 invalidateRemembered(){
  if(session?.remember&&stored()?.marker!==session.marker){session=null;return true}
  return false
 },
 async load(id){const a=await active(id);const rows=await rest('dafati_catalogs?select=catalog,revision&user_id=eq.'+encodeURIComponent(id),'GET',undefined,a.token);if(rows.length>1)throw Error('Unexpected catalog');return rows[0]||null},
 async save(id,catalog,revision){
  const a=await active(id);const h={Prefer:'return=representation'};
  const rows=revision===null?await rest('dafati_catalogs?select=revision','POST',{user_id:id,catalog},a.token,h):await rest('dafati_catalogs?select=revision&user_id=eq.'+encodeURIComponent(id)+'&revision=eq.'+encodeURIComponent(revision),'PATCH',{catalog},a.token,h);
  return one(rows).revision;
 },
 async upload(id,file,blob){const a=await active(id);return request('/storage/v1/object/dafati-documents/'+docPath(id,file),{method:'POST',body:blob,token:a.token,headers:{'Content-Type':blob.type,'x-upsert':'false'}})},
 async download(id,file){const a=await active(id);return request('/storage/v1/object/authenticated/dafati-documents/'+docPath(id,file),{token:a.token,binary:true})},
 async remove(id,files){const a=await active(id);return request('/storage/v1/object/dafati-documents',{method:'DELETE',body:{prefixes:files.map(f=>docPath(id,f))},token:a.token})},
 async brand22(){const rows=await rest('dafati_brand22?select=stamp,invite_ar,invite_en,guide_version&id=eq.1');return rows[0]||null},
 async uploadBrand22(id,stamp,name,blob){const a=await active(id);if(!/^[a-f0-9-]{36}$/.test(stamp)||!['bouali.jpg','national-2026.jpg','guide-ar.pdf','invite.jpg'].includes(name))throw Error('Invalid asset');return request('/storage/v1/object/dafati-brand-public/'+stamp+'/'+name,{method:'POST',body:blob,token:a.token,headers:{'Content-Type':blob.type,'x-upsert':'false'}})},
 async sharePreview22(id,blob){const a=await active(id);return request('/storage/v1/object/dafati-brand-public/share/invite.jpg',{method:'POST',body:blob,token:a.token,headers:{'Content-Type':'image/jpeg','x-upsert':'true'}})},
 async saveBrand22(id,record){const a=await active(id);return one(await rest('dafati_brand22?id=eq.1','PATCH',{stamp:record.stamp,invite_ar:record.invite_ar,invite_en:record.invite_en,guide_version:record.guide_version,updated_at:new Date().toISOString()},a.token,{Prefer:'return=representation'}))},
 async deleteBrand22(id,stamp,names){const a=await active(id);if(!/^[a-f0-9-]{36}$/.test(stamp)||names.some(n=>!['bouali.jpg','national-2026.jpg','guide-ar.pdf','invite.jpg'].includes(n)))throw Error('Invalid asset');return request('/storage/v1/object/dafati-brand-public',{method:'DELETE',body:{prefixes:names.map(n=>stamp+'/'+n)},token:a.token})},
 async ownerMeta22(id){const a=await active(id);return rest('rpc/dafati_owner_meta22','POST',{},a.token)},
 async saveOwnerMeta22(id,target,category,note){const a=await active(id);return rest('rpc/dafati_owner_meta_save22','POST',{p_user:target,p_category:category,p_note:note},a.token)},
 async setOwnerStatus22(id,target,enabled,reason){const a=await active(id);return rest('rpc/dafati_owner_status22','POST',{p_user:target,p_enabled:enabled,p_reason:reason},a.token)},
 async ownerUsers21(id){const a=await active(id);return rest('rpc/dafati_owner_users21','POST',{},a.token)},
 async users(id){const a=await active(id);return rest('dafati_profiles?select=user_id,role,enabled,approved_at,created_at&order=created_at.desc','GET',undefined,a.token)},
 async setMode(id,mode){const a=await active(id);return one(await rest('dafati_settings?id=eq.1','PATCH',{registration_mode:mode},a.token,{Prefer:'return=representation'}))},
 async setEnabled(id,target,enabled){const a=await active(id);return rest('rpc/dafati_set_user_enabled','POST',{target,active:enabled},a.token)},
 async feedback(id){const a=await active(id);return rest('dafati_feedback?select=id,user_id,category,title,body,status,created_at,ai_review_consent&order=created_at.desc&limit=100','GET',undefined,a.token)},
 async submitFeedback(id,record){const a=await active(id);return one(await rest('dafati_feedback','POST',{...record,user_id:id},a.token,{Prefer:'return=representation'}))},
 async uploadFeedback(id,feedbackId,blob){const a=await active(id);const ext={'image/png':'png','image/jpeg':'jpg','image/webp':'webp'}[blob.type];if(!ext||blob.size>5242880)throw Error('Invalid image');return request('/storage/v1/object/dafati-feedback-images/'+docPath(id,feedbackId)+'/image.'+ext,{method:'POST',body:blob,token:a.token,headers:{'Content-Type':blob.type,'x-upsert':'false'}})},
 async feedbackImage(id,author,record){
  const a=await active(id);
  if(!/^[0-9a-f-]{36}$/i.test(author)||!/^[0-9a-f-]{36}$/i.test(record))throw Error('Invalid feedback ID');
  for(const ext of ['png','jpg','webp']){
   try{return await request('/storage/v1/object/authenticated/dafati-feedback-images/'+author+'/'+record+'/image.'+ext,{token:a.token,binary:true})}
   catch(e){if(![400,404].includes(e.status))throw e}
  }
  return null;
 },
 async feedbackStatus(id,record,status){const a=await active(id);return one(await rest('dafati_feedback?id=eq.'+encodeURIComponent(record),'PATCH',{status},a.token,{Prefer:'return=representation'}))}
};

})();
