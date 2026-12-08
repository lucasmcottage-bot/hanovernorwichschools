import {authClient} from './auth';
const url=import.meta.env.VITE_SUPABASE_URL+'/functions/v1/avatar-transfer';
export async function transfer(action:string,token?:string,image?:string){
 const headers:Record<string,string>={'Content-Type':'application/json'};
 let sessionToken:string|undefined;
 if(action!=='upload'){
 const {data}=await authClient!.auth.getSession();
 if(!data.session)throw Error('Sign in first.');
 sessionToken=data.session.access_token;
 }
 const res=await fetch(url,{method:'POST',headers,body:JSON.stringify({action,token,image,sessionToken}),signal:AbortSignal.timeout(15000)});
 const result=await res.json().catch(()=>null);if(!res.ok||!result)throw Error(result?.error||`Transfer failed (${res.status}). Try again.`);return result;
}
