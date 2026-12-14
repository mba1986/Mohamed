// V6 draft adapter. Pass a Supabase JS v2 client configured with a publishable key.
// Never pass a service-role or secret key; do not cache private data across users.
export function createCloud(client) {
 const BUCKET='dafati-documents';
 function ok(result){if(result.error)throw result.error;return result.data}
 async function identity(){
  const {user}=ok(await client.auth.getUser());
  if(!user)throw Error('Sign in required');
  const profile=ok(await client.from('dafati_profiles').select('user_id,role,enabled').eq('user_id',user.id).single());
  if(!profile.enabled)throw Error('Account disabled');
  return {id:user.id,email:user.email,role:profile.role};
 }
 function checkCatalog(c){
  if(!c||c.version!==2||!Array.isArray(c.projects)||!c.projects.length||Object.hasOwn(c,'documents'))throw Error('Invalid catalog');
  const ids=new Set();
  for(const p of c.projects){if(typeof p.id!=='string'||ids.has(p.id)||typeof p.name!=='string'||!p.name.trim()||!Array.isArray(p.data?.items))throw Error('Invalid project');ids.add(p.id)}
  if(!ids.has(c.active))throw Error('Invalid active project');
  if(new TextEncoder().encode(JSON.stringify(c)).length>5000000)throw Error('Catalog too large');
 }
 function documentPath(userId,id){
  if(!/^[a-zA-Z0-9_-]{1,100}$/.test(id))throw Error('Invalid document ID');
  return userId+'/'+id;
 }
 return {
  async register(email,password){return ok(await client.auth.signUp({email,password}))},
  async login(email,password){const data=ok(await client.auth.signInWithPassword({email,password}));try{await identity();return data}catch(e){await client.auth.signOut();throw e}},
  async logout(){ok(await client.auth.signOut())},
  identity,
  async resetPassword(email,redirectTo){return ok(await client.auth.resetPasswordForEmail(email,{redirectTo}))},
  async changePassword(password){return ok(await client.auth.updateUser({password}))},
  async load(){
   const who=await identity();
   const row=ok(await client.from('dafati_catalogs').select('catalog,revision,updated_at').eq('user_id',who.id).maybeSingle());
   if(row)checkCatalog(row.catalog);
   return row;
  },
  async save(catalog,expectedRevision,expectedUserId){
   const who=await identity(); if(who.id!==expectedUserId)throw Error('Account changed; reload before saving');checkCatalog(catalog);
   const snapshot=JSON.parse(JSON.stringify(catalog));
   if(expectedRevision===null){
    // Explicit identity prevents an account-switch race; RLS enforces the same identity.
    return ok(await client.from('dafati_catalogs').insert({user_id:who.id,catalog:snapshot}).select('revision,updated_at').single());
   }
   if(!Number.isSafeInteger(expectedRevision)||expectedRevision<1)throw Error('Invalid revision');
   const row=ok(await client.from('dafati_catalogs').update({catalog:snapshot}).eq('user_id',who.id).eq('revision',expectedRevision).select('revision,updated_at').maybeSingle());
   if(!row)throw Error('Sync conflict: reload or export your unsaved copy; no overwrite performed');
   return row;
  },
  async uploadDocument(id,blob,expectedUserId){
   const who=await identity();if(who.id!==expectedUserId)throw Error('Account changed');
   if(!blob.size||blob.size>15728640)throw Error('File exceeds 15 MB or is empty');
   return ok(await client.storage.from(BUCKET).upload(documentPath(who.id,id),blob,{upsert:false,contentType:blob.type}));
  },
  async downloadDocument(id,expectedUserId){const who=await identity();if(who.id!==expectedUserId)throw Error('Account changed');return ok(await client.storage.from(BUCKET).download(documentPath(who.id,id)))},
  async deleteDocument(id,expectedUserId){const who=await identity();if(who.id!==expectedUserId)throw Error('Account changed');return ok(await client.storage.from(BUCKET).remove([documentPath(who.id,id)]))},
  async listUsers(){await identity();return ok(await client.rpc('dafati_list_users'))},
  async setUserEnabled(id,enabled){await identity();return ok(await client.rpc('dafati_set_user_enabled',{target:id,active:Boolean(enabled)}))}
 };
}
