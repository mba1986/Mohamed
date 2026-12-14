// Dafati V6 beta, first-party REST only; no service secrets or third-party scripts.
const BASE="https://htiwjholtwesipaelewe.supabase.co", KEY="sb_publishable_Pized1ixuqlIBBs06qJlZA_-FBBuzy9";
let session=null;
const json=(v)=>JSON.stringify(v);
async function request(path,{method='GET',body,token=null,headers={},binary=false}={}){
 const h={apikey:KEY,...headers};
 if(token)h.Authorization='Bearer '+token;
 if(body!==undefined&&!(body instanceof Blob)){h['Content-Type']='application/json';body=json(body)}
 const r=await fetch(BASE+path,{method,headers:h,body,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
 if(!r.ok){const err=new Error('Request failed ('+r.status+')');err.status=r.status;throw err}
 if(binary)return r.blob();
 const t=await r.text();return t?JSON.parse(t):null;
}
function auth(path,method='GET',body,token){return request('/auth/v1/'+path,{method,body,token})}
function rest(path,method='GET',body,token,headers){return request('/rest/v1/'+path,{method,body,token,headers})}
function one(a){if(!Array.isArray(a)||a.length!==1)throw Error('Unexpected result');return a[0]}
function active(expected){if(!session||session.id!==expected)throw Error('Account changed');return session}
async function who(token){
 const u=await auth('user','GET',undefined,token);
 const p=one(await rest('dafati_profiles?select=user_id,role,enabled,approved_at&user_id=eq.'+encodeURIComponent(u.id),'GET',undefined,token));
 return {id:u.id,email:u.email,role:p.role,enabled:p.enabled,approved:p.approved_at};
}
const docPath=(id,file)=>{if(!/^[a-zA-Z0-9_-]{1,100}$/.test(file))throw Error('Invalid document ID');return id+'/'+file};
const redirect=()=>location.origin+location.pathname;
window.dafatiCloud={
 async mode(){return one(await rest('dafati_settings?select=registration_mode&id=eq.1')).registration_mode},
 async register(email,password){return auth('signup?redirect_to='+encodeURIComponent(redirect()),'POST',{email,password})},
 async reset(email){return auth('recover?redirect_to='+encodeURIComponent(redirect()),'POST',{email})},
 async recover(token,password){await auth('user','GET',undefined,token);await auth('user','PUT',{password},token);await auth('logout','POST',undefined,token).catch(()=>{})},
 async login(email,password){
  if(session)throw Error('Sign out first');
  const a=await auth('token?grant_type=password','POST',{email,password});
  const p=await who(a.access_token);
  if(!p.enabled){await auth('logout','POST',undefined,a.access_token).catch(()=>{});return p}
  session={...p,token:a.access_token};return p;
 },
 async logout(){const old=session;session=null;if(old)await auth('logout','POST',undefined,old.token).catch(()=>{})},
 async load(id){const a=active(id);const rows=await rest('dafati_catalogs?select=catalog,revision&user_id=eq.'+encodeURIComponent(id),'GET',undefined,a.token);if(rows.length>1)throw Error('Unexpected catalog');return rows[0]||null},
 async save(id,catalog,revision){
  const a=active(id);const h={Prefer:'return=representation'};
  const rows=revision===null?await rest('dafati_catalogs?select=revision','POST',{user_id:id,catalog},a.token,h):await rest('dafati_catalogs?select=revision&user_id=eq.'+encodeURIComponent(id)+'&revision=eq.'+encodeURIComponent(revision),'PATCH',{catalog},a.token,h);
  return one(rows).revision;
 },
 async upload(id,file,blob){const a=active(id);return request('/storage/v1/object/dafati-documents/'+docPath(id,file),{method:'POST',body:blob,token:a.token,headers:{'Content-Type':blob.type,'x-upsert':'false'}})},
 async download(id,file){const a=active(id);return request('/storage/v1/object/authenticated/dafati-documents/'+docPath(id,file),{token:a.token,binary:true})},
 async remove(id,files){const a=active(id);return request('/storage/v1/object/dafati-documents',{method:'DELETE',body:{prefixes:files.map(f=>docPath(id,f))},token:a.token})},
 async users(id){const a=active(id);return rest('dafati_profiles?select=user_id,role,enabled,approved_at,created_at&order=created_at.desc','GET',undefined,a.token)},
 async setMode(id,mode){const a=active(id);return one(await rest('dafati_settings?id=eq.1','PATCH',{registration_mode:mode},a.token,{Prefer:'return=representation'}))},
 async setEnabled(id,target,enabled){const a=active(id);return rest('rpc/dafati_set_user_enabled','POST',{target,active:enabled},a.token)},
 async feedback(id){const a=active(id);return rest('dafati_feedback?select=id,user_id,category,title,body,status,created_at,ai_review_consent&order=created_at.desc&limit=100','GET',undefined,a.token)},
 async submitFeedback(id,record){const a=active(id);return one(await rest('dafati_feedback','POST',{...record,user_id:id},a.token,{Prefer:'return=representation'}))},
 async uploadFeedback(id,feedbackId,blob){const a=active(id);const ext={'image/png':'png','image/jpeg':'jpg','image/webp':'webp'}[blob.type];if(!ext||blob.size>5242880)throw Error('Invalid image');return request('/storage/v1/object/dafati-feedback-images/'+docPath(id,feedbackId)+'/image.'+ext,{method:'POST',body:blob,token:a.token,headers:{'Content-Type':blob.type,'x-upsert':'false'}})},
 async feedbackImage(id,author,record){
  const a=active(id);
  if(!/^[0-9a-f-]{36}$/i.test(author)||!/^[0-9a-f-]{36}$/i.test(record))throw Error('Invalid feedback ID');
  for(const ext of ['png','jpg','webp']){
   try{return await request('/storage/v1/object/authenticated/dafati-feedback-images/'+author+'/'+record+'/image.'+ext,{token:a.token,binary:true})}
   catch(e){if(![400,404].includes(e.status))throw e}
  }
  return null;
 },
 async feedbackStatus(id,record,status){const a=active(id);return one(await rest('dafati_feedback?id=eq.'+encodeURIComponent(record),'PATCH',{status},a.token,{Prefer:'return=representation'}))}
};
