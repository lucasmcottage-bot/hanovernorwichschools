import {authClient} from './auth';
const url=import.meta.env.VITE_SUPABASE_URL+'/functions/v1/avatar-transfer';
export async function transfer(action:string,token?:string,image?:string){
 const headers:Record<string,string>={'Content-Type':'application/json'};
 if(action!=='upload'){
 const {data}=await authClient!.auth.getSession();
 if(!data.session)throw Error('Sign in first.');
 headers.Authorization='Bearer '+data.session.access_token;
 }
 const res=await fetch(url,{method:'POST',headers,body:JSON.stringify({action,token,image}),signal:AbortSignal.timeout(15000)});
 const result=await res.json();if(!res.ok)throw Error(result.error||'Transfer failed');return result;
}
