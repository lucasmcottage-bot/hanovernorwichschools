import { Credentials, Translator } from "npm:@translated/lara@1.16.1";
const cors={"Access-Control-Allow-Origin":"https://hanovernorwichschools.vercel.app","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"content-type, apikey, authorization","Cache-Control":"no-store","Content-Type":"application/json"};
const reply=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers:cors});
let client:Translator|undefined;
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return reply(405,{error:"Method not allowed"});
 try{
 const raw=await req.text();if(raw.length>35000)return reply(413,{error:"Text too long"});
 const data=JSON.parse(raw);
 const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),password=Deno.env.get("SITE_PASSWORD"),id=Deno.env.get("LARA_ACCESS_KEY_ID"),secret=Deno.env.get("LARA_ACCESS_KEY_SECRET");
 if(!url||!key||!password||!id||!secret)return reply(503,{error:"Translation service is not configured"});
 const parts=typeof data.entryToken==="string"?data.entryToken.split("."):[];
 if(parts.length!==3||!/^\d{13}$/.test(parts[0])||!/^[-\w]{36}$/.test(parts[1])||! /^[a-f0-9]{64}$/.test(parts[2])||Number(parts[0])<=Date.now()||Number(parts[0])>Date.now()+86400000)return reply(401,{error:"Reopen Nexus to renew site access."});
 const enc=new TextEncoder(),hmac=await crypto.subtle.importKey("raw",enc.encode(key),{name:"HMAC",hash:"SHA-256"},false,["verify"]);
 const sig=Uint8Array.from(parts[2].match(/../g)!,x=>parseInt(x,16));
 if(!await crypto.subtle.verify("HMAC",hmac,sig,enc.encode("nexus-entry:v1:"+password+":"+parts[0]+"."+parts[1])))return reply(401,{error:"Reopen Nexus to renew site access."});
 if(data.action==="usage"){
  const month=new Date().toISOString().slice(0,7);
  const response=await fetch(url+"/rest/v1/nexus_lara_quota?select=chars&month=eq."+month,{headers:{apikey:key,Authorization:"Bearer "+key}});
  if(!response.ok)return reply(503,{error:"Usage unavailable"});
  const rows=await response.json();
  const used=Number(rows[0]?.chars??0);
  return reply(200,{month,used,limit:10000,remaining:Math.max(0,10000-used)});
 }
 if(typeof data.text!=="string"||!data.text.trim()||data.text.length>5000||typeof data.target!=="string"||! /^[a-z]{2,3}(?:-[a-zA-Z0-9]{2,8}){0,3}$/.test(data.target)||typeof data.source!=="string"||! /^(auto|[a-z]{2,3}(?:-[a-zA-Z0-9]{2,8}){0,3})$/.test(data.source))return reply(400,{error:"Invalid text or language"});
 // Separate global quota, never increments Gemini usage. Reserve characters before requesting Lara.
 const month=new Date().toISOString().slice(0,7);
 const reserve=await fetch(url+"/rest/v1/rpc/reserve_lara_characters",{method:"POST",headers:{"Content-Type":"application/json",apikey:key,Authorization:"Bearer "+key},body:JSON.stringify({p_month:month,p_chars:data.text.length})});
 if(!reserve.ok)return reply(503,{error:"Translation quota check unavailable"});
 if(await reserve.json()!==true)return reply(429,{error:"Monthly translation allowance reached."});
 client??=new Translator(new Credentials(id,secret));
 const result=await client.translate(data.text,data.source==="auto"?undefined:data.source,data.target);
 if(typeof result.translation!=="string")return reply(502,{error:"Invalid translation response"});
 return reply(200,{translation:result.translation,detected:result.source??data.source});
 }catch(e){const status=(e as {statusCode?:number}).statusCode;return reply(status===429||status===402?429:502,{error:status===429||status===402?"Lara translation quota reached.":status===401||status===403?"Lara credentials rejected.":"Lara translation unavailable. Try again."});}
});