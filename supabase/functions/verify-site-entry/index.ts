const cors={"Access-Control-Allow-Origin":"https://hanovernorwichschools.vercel.app","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"content-type","Cache-Control":"no-store"};
const reply=(status:number,body:Record<string,unknown>)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return reply(405,{error:"Method not allowed"});
 const password=Deno.env.get("SITE_PASSWORD"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),url=Deno.env.get("SUPABASE_URL");
 if(!password||!key||!url)return reply(503,{error:"Access verification unavailable"});
 try{
  const body=await req.text();if(body.length>2048)return reply(400,{error:"Invalid request"});
  const data=JSON.parse(body);
  const enc=new TextEncoder();
  const hmac=await crypto.subtle.importKey("raw",enc.encode(key),{name:"HMAC",hash:"SHA-256"},false,["sign","verify"]);
  const ip=req.headers.get("cf-connecting-ip")||req.headers.get("x-real-ip")||"unknown";
  const hash=Array.from(new Uint8Array(await crypto.subtle.sign("HMAC",hmac,enc.encode(ip)))).map(b=>b.toString(16).padStart(2,"0")).join("");
  const consume=async(bucket:string,limit:number,seconds:number)=>{
   const response=await fetch(url+"/rest/v1/rpc/consume_gemini_rate_limit",{method:"POST",headers:{"Content-Type":"application/json",apikey:key,Authorization:"Bearer "+key},body:JSON.stringify({p_bucket:bucket,p_limit:limit,p_window_seconds:seconds})});
   if(!response.ok)throw Error("Rate limiting unavailable");
   return (await response.json())===true;
  };
  const hex=(b:ArrayBuffer)=>Array.from(new Uint8Array(b)).map(x=>x.toString(16).padStart(2,"0")).join("");
  const sign=async(payload:string)=>hex(await crypto.subtle.sign("HMAC",hmac,enc.encode("nexus-entry:v1:"+password+":"+payload)));
  const equal=async(a:string,b:string)=>{const sig=await crypto.subtle.sign("HMAC",hmac,enc.encode(a));return crypto.subtle.verify("HMAC",hmac,sig,enc.encode(b));};
  if(typeof data.token==="string"){
   const [expires,nonce,sig,...rest]=data.token.split(".");
   if(rest.length||!/^\d{13}$/.test(expires)||!/^[-\w]{36}$/.test(nonce)||!(/^[a-f0-9]{64}$/.test(sig||""))||Number(expires)<=Date.now()||Number(expires)>Date.now()+86400000)return reply(401,{ok:false});
   return await equal(sig,await sign(expires+"."+nonce))?reply(200,{ok:true}):reply(401,{ok:false});
  }
  if(typeof data.password!=="string"||data.password.length>256)return reply(400,{error:"Invalid request"});
  if(!await consume("site-entry:ip:"+hash,5,300)||!await consume("site-entry:global:v1:all",40,300))return reply(429,{error:"Too many attempts. Try again in a few minutes."});
  if(!await equal(data.password,password))return reply(401,{ok:false});
  const payload=(Date.now()+86400000)+"."+crypto.randomUUID();
  return reply(200,{ok:true,token:payload+"."+await sign(payload)});
 }catch{return reply(503,{error:"Access verification unavailable"});}
});
