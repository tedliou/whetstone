for (const [n,p] of [['A new',19600],['B none',19700]]) { const u=`http://127.0.0.1:${p}`;
 const j=(m,x,b,t)=>fetch(u+x,{method:m,headers:{'content-type':'application/json',...(t?{authorization:`Bearer ${t}`}:{})},body:b===undefined?undefined:typeof b==='string'?b:JSON.stringify(b)});
 const s=await (await j('POST','/api/sessions',{email:'admin@example.com',password:'change-me-please'})).json(); const t=s.access_token??s.token;
 const cnt=(a)=>a.reduce((o,x)=>(o[x]=(o[x]??0)+1,o),{});
 for (const k of [60,200]) { let b=Date.now(); let r=await Promise.all(Array.from({length:k},()=>j('GET','/api/users/me',undefined,t).then(x=>x.status))); console.log(n,k,'me',cnt(r),Date.now()-b,'ms'); b=Date.now(); r=await Promise.all(Array.from({length:k},()=>j('GET','/api/posts').then(x=>x.status))); console.log(n,k,'posts',cnt(r),Date.now()-b,'ms'); }
 console.log(n,'surrogate',(await j('POST','/api/sessions','{"email":"\\ud800","password":"x"}')).status,(await j('POST','/api/users','{"email":"\\ud800@x.org","name":"x","password":"0123456789ab"}')).status,(await j('POST','/api/posts','{"title":"x","tags":["\\ud800"]}',t)).status);
 for (const [w,b] of [['div','<div>'.repeat(20000)],['md','!['.repeat(50000)]]) { const q=Date.now(); const r=await j('POST','/api/posts',{title:w,body:b},t); console.log(n,w,r.status,Date.now()-q,'ms'); }
 const q=Date.now(); const r=await fetch(`${u}/api/posts?q=${'a+'.repeat(1500)}`); console.log(n,'1500 words',r.status,Date.now()-q,'ms');
 console.log(n,'kana?',(await (await j('POST','/api/posts',{title:'かな m²',body:'x',status:'published'},t))).status,(await (await fetch(`${u}/api/posts?q=${encodeURIComponent('カナ')}`)).json()).total);
}
