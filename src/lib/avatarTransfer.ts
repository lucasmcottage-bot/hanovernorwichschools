import {authClient} from './auth';
const url=import.meta.env.VITE_SUPABASE_URL+'/functions/v1/avatar-transfer';
const publicKey='sb_publishable_RbScKTvgbIN0mc_5kPTXgA_CcAchinM';
async function hash(token:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)))).map(x=>x.toString(16).padStart(2,'0')).join('');}
export async function transfer(action:string,token?:string,image?:string){
 if(action==='upload'){
  const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',apikey:publicKey,Authorization:'Bearer '+publicKey},body:JSON.stringify({action,token,image}),signal:AbortSignal.timeout(15000)});
  const result=await res.json().catch(()=>null);if(!res.ok||!result)throw Error(result?.error||'Transfer failed ('+res.status+').');return result;
 }
 if(!authClient)throw Error('Accounts unavailable.');
 const {data:{user},error}=await authClient.auth.getUser();
 if(error||!user)throw Error('Sign in first.');
 const table=authClient.from('nexus_avatar_transfers');
 if(action==='create'){
  const fresh=Array.from(crypto.getRandomValues(new Uint8Array(32))).map(x=>x.toString(16).padStart(2,'0')).join('');
  await table.delete().eq('owner_id',user.id).lt('expires_at',new Date().toISOString());
  const {error:err}=await table.insert({token_hash:await hash(fresh),owner_id:user.id});
  if(err)throw Error('Could not create transfer: '+err.message);
  return {token:fresh,expiresIn:300};
 }
 if(!token||! /^[a-f0-9]{64}$/.test(token))throw Error('Invalid code');
 const digest=await hash(token);
 if(action==='cancel'){
  const {error:err}=await table.delete().eq('owner_id',user.id).eq('token_hash',digest);
  if(err)throw Error(err.message);return {ok:true};
 }
 if(action==='poll'){
  const {data,error:err}=await table.select('image').eq('owner_id',user.id).eq('token_hash',digest).gt('expires_at',new Date().toISOString()).maybeSingle();
  if(err)throw Error(err.message);if(!data)throw Error('Code expired');return {image:data.image};
 }
 throw Error('Invalid action');
}
