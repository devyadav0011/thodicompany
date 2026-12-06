const siteRoot='https://thodi-company.feistyboard32.chatgpt.site/';
const pilotCookie='__Host-thodi-pilot';
const restrict='Private rooms require a pilot code. Random chat is available without one.';
const encodePilot=new TextEncoder();
function secretEqual(a,b){
 if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;
 let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
 return diff===0;
}
async function signPilot(secret,payload){
 const key=await crypto.subtle.importKey('raw',encodePilot.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return [...new Uint8Array(await crypto.subtle.sign('HMAC',key,encodePilot.encode(payload)))].map(x=>x.toString(16).padStart(2,'0')).join('');
}
function pilotTest(req,env){return env.THODI_DEV_PILOT==='1'&&['127.0.0.1','localhost','thodi.test'].includes(new URL(req.url).hostname);}
async function hasPilot(req,env){
 if(pilotTest(req,env))return true;
 const secret=env.THODI_PILOT_CODE;
 if(typeof secret!=='string'||secret.length<20)return false;
 const token=req.headers.get('cookie')?.match(new RegExp('(?:^|;\\s*)'+pilotCookie+'=([^;]+)'))?.[1];
 const m=/^(\d{13})\.([0-9a-f]{64})$/.exec(token||'');
 if(!m||+m[1]<=Date.now()||+m[1]>Date.now()+2*86400000)return false;
 return secretEqual(m[2],await signPilot(secret,'pilot:'+m[1]));
}
async function pilotRoute(req,env){
 if(req.method==='GET')return json({allowed:await hasPilot(req,env)});
 if(req.method!=='POST')return fail('BAD',405);
 if(req.headers.get('origin')!==new URL(req.url).origin)return fail('BAD',403);
 const configured=env.THODI_PILOT_CODE;
 if(typeof configured!=='string'||configured.length<20)return json({error:'Pilot access is not accepting codes right now.'},503);
 if(!req.headers.get('content-type')?.startsWith('text/plain')||Number(req.headers.get('content-length')||0)>160)return fail('BAD',415);
 let code='';
 const reader=req.body?.getReader();
 if(!reader)return fail('BAD');
 const decoder=new TextDecoder();
 let count=0;
 for(;;){const {done,value}=await reader.read();if(done)break;count+=value.byteLength;if(count>160){await reader.cancel();return fail('BAD',413)}code+=decoder.decode(value,{stream:true});}
 code+=decoder.decode();
 if(!secretEqual(code.trim(),configured))return json({error:'That pilot code did not work.'},403);
 const expires=Date.now()+2*86400000,payload=expires+'.'+await signPilot(configured,'pilot:'+expires);
 return new Response(JSON.stringify({allowed:true}),{headers:{...RESP,'content-type':'application/json; charset=utf-8','set-cookie':pilotCookie+'='+payload+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=172800'}});
}
function canonicalRoot(env){
 const value=env?.SITE_ORIGIN;
 if(typeof value!=='string')return siteRoot;
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.origin+'/':siteRoot}catch{return siteRoot}
}
function publicAsset(req,env,pathname){
 const root=canonicalRoot(env);
 const allowed=['GET','HEAD'].includes(req.method),isHead=req.method==='HEAD';
 if(!allowed)return new Response('Method not allowed',{status:405,headers:RESP});
 if(pathname==='/robots.txt'||pathname==='/sitemap.xml'){
   const robots=pathname==='/robots.txt';
   const robotsBody='User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: '+root+'sitemap.xml\n';
   const sitemapBody='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>'+root+'</loc></url><url><loc>'+root+'games</loc></url></urlset>\n';
   return new Response(isHead?null:robots?robotsBody:sitemapBody,{headers:{'content-type':robots?'text/plain; charset=utf-8':'application/xml; charset=utf-8','cache-control':'public, max-age=300','x-content-type-options':'nosniff'}});
 }
 if(pathname==='/games/')return Response.redirect(new URL('/games',req.url),301);
 if(pathname==='/index.html')return Response.redirect(root,301);
 const key=pathname==='/'?'/index.html':pathname;
 if(!Object.hasOwn(ASSETS,key))return new Response('Not found',{status:404,headers:RESP});
 const asset=ASSETS[key];
 let body=asset[1];const headers={...RESP,'content-type':asset[0]};
 if(pathname==='/'||pathname==='/games'){
   delete headers['x-robots-tag'];
   if(root!==siteRoot)body=body.replaceAll(siteRoot,root);
 }
 if(pathname==='/'){
   const verification=env?.GOOGLE_SITE_VERIFICATION;
   if(typeof verification==='string'&&/^[a-z0-9_-]{10,160}$/i.test(verification)){
     body=body.replace('</head>','<meta name="google-site-verification" content="'+verification+'"></head>');
   }
 }
 return new Response(isHead?null:body,{headers});
}
