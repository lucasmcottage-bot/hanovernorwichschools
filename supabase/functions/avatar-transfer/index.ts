Deno.serve(async(req)=>{
 const origin=req.headers.get('origin')||'';
 const cors={'Access-Control-Allow-Origin':'https://hanovernorwichschools.vercel.app','Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store','Content-Type':'application/json'};
 const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:cors});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 if(req.method!=='POST')return reply(405,{error:'Method not allowed'});
 if(origin&&origin!==cors['Access-Control-Allow-Origin'])return reply(403,{error:'Invalid origin'});
 const base=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if(!base||!key)return reply(503,{error:'Transfer unavailable'});
 const headers={apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json',Prefer:'return=representation'};
 const table=base+'/rest/v1/nexus_avatar_transfers';
 try{
  const raw=await req.text();if(raw.length>182000)return reply(413,{error:'Image too large'});
  const data=JSON.parse(raw);
  const hash=async(token:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)))).map(x=>x.toString(16).padStart(2,'0')).join('');
  const tokenValid=(t:unknown):t is string=>typeof t==='string'&&/^[a-f0-9]{64}$/.test(t);
  const now=new Date().toISOString();
  if(data.action==='upload'){
   if(!tokenValid(data.token)||typeof data.image!=='string'||data.image.length>180000||!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(data.image))return reply(400,{error:'Invalid upload'});
   const filter='?token_hash=eq.'+await hash(data.token)+'&expires_at=gt.'+encodeURIComponent(now)+'&image=is.null';
   const res=await fetch(table+filter,{method:'PATCH',headers,body:JSON.stringify({image:data.image})});
   if(!res.ok)return reply(503,{error:'Transfer unavailable'});
   const rows=await res.json();return rows.length===1?reply(200,{ok:true}):reply(410,{error:'Code expired or already used'});
  }
  const bearer=typeof data.sessionToken==='string'&&data.sessionToken.length<8192?'Bearer '+data.sessionToken:req.headers.get('Authorization')||'';
  const jwt=bearer.replace(/^Bearer\s+/i,'');
  if(!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(jwt))return reply(401,{error:'Account session missing. Refresh the page and try again.'});
  const userRes=await fetch(base+'/auth/v1/user',{headers:{apikey:Deno.env.get('SUPABASE_ANON_KEY')||'',Authorization:'Bearer '+jwt}});
  if(!userRes.ok)return reply(401,{error:'Account session rejected. Sign in again.'});
  const user=await userRes.json();if(!/^[a-f0-9-]{36}$/i.test(user.id||''))return reply(401,{error:'Sign in first'});
  const own='&owner_id=eq.'+user.id;
  if(data.action==='create'){
   const bucket='avatar-transfer:'+user.id;
   const limit=await fetch(base+'/rest/v1/rpc/consume_gemini_rate_limit',{method:'POST',headers,body:JSON.stringify({p_bucket:bucket,p_limit:10,p_window_seconds:300})});
   if(!limit.ok||await limit.json()!==true)return reply(429,{error:'Please try again in a few minutes'});
   await fetch(table+'?expires_at=lt.'+encodeURIComponent(now),{method:'DELETE',headers});
   const token=Array.from(crypto.getRandomValues(new Uint8Array(32))).map(x=>x.toString(16).padStart(2,'0')).join('');
   const result=await fetch(table,{method:'POST',headers,body:JSON.stringify({token_hash:await hash(token),owner_id:user.id})});
   if(!result.ok)return reply(503,{error:'Could not create transfer'});
   return reply(200,{token,expiresIn:300});
  }
  if(!tokenValid(data.token))return reply(400,{error:'Invalid code'});
  const filter='?token_hash=eq.'+await hash(data.token)+own;
  if(data.action==='cancel'){
   const res=await fetch(table+filter,{method:'DELETE',headers});
   return reply(res.ok?200:503,{ok:res.ok});
  }
  if(data.action==='poll'){
   const res=await fetch(table+filter+'&expires_at=gt.'+encodeURIComponent(now)+'&select=image',{headers});
   if(!res.ok)return reply(503,{error:'Transfer unavailable'});
   const rows=await res.json();if(!rows.length)return reply(410,{error:'Code expired'});
   return reply(200,{image:rows[0].image});
  }
  return reply(400,{error:'Invalid action'});
 }catch{return reply(503,{error:'Transfer unavailable'});}
});