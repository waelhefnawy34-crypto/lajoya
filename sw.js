const C='lj-app-v52';const PRE=['./','index.html','manifest.json','fonts.css','supabase.js','xlsx.full.min.js','jsQR.js','pdf.min.js','pdf.worker.min.js','html2canvas.min.js','jspdf.umd.min.js','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>Promise.all(PRE.map(u=>c.add(u).catch(()=>0)))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('lj-app-')&&k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);
 if(r.method==='POST'&&u.pathname.endsWith('/share-target')){e.respondWith((async()=>{const fd=await r.formData();const c=await caches.open('lj-share');let i=0;
  for(const f of fd.getAll('files')){if(!(f instanceof File))continue;await c.put('/lj-share/'+Date.now()+'-'+(i++),new Response(f,{headers:{'content-type':f.type||'application/octet-stream','x-name':encodeURIComponent(f.name||'file')}}))}
  return Response.redirect(new URL('./?share=1',self.registration.scope).href,303)})());return}
 if(r.method!=='GET'||u.origin!==location.origin)return;
 if(/(version\.txt|manifest\.txt|sw\.js)$/.test(u.pathname)){e.respondWith(fetch(r,{cache:'no-store'}).catch(()=>new Response('',{status:504})));return}
 const isDoc=r.mode==='navigate'||u.pathname.endsWith('/')||u.pathname.endsWith('.html')||u.pathname.endsWith('manifest.json');
 if(isDoc){e.respondWith(fetch(r).then(res=>{if(res.ok){const cp=res.clone();caches.open(C).then(c=>c.put(r.mode==='navigate'?'index.html':r,cp))}return res}).catch(()=>caches.match(r,{ignoreSearch:true}).then(m=>m||caches.match('index.html'))));return}
 e.respondWith(caches.match(r,{ignoreSearch:true}).then(m=>m||fetch(r).then(res=>{if(res.ok){const cp=res.clone();caches.open(C).then(c=>c.put(r,cp))}return res})))});
