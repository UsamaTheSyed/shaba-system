const h=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const money=n=>'£'+(n/100).toFixed(2)
const stages=['Entries open','Public vote','Shortlist & work','Judging','Published']
const hidden=(name,value)=>`<input type=hidden name="${name}" value="${value}">`
const input=(label,key,type='text',attrs='')=>`<label>${label}<input required name="${key}" type="${type}" ${attrs}></label>`
const form=(action,label,body='',id='')=>`<form method=post action="/${action}" ${action==='submit'?'enctype="multipart/form-data"':''}>${id?hidden('id',id):''}${body}<button>${label}</button></form>`
const list=(a,fn)=>a.map(fn).join('')
const grid=(a,fn)=>a.length?`<div class="grid">${list(a,fn)}</div>`:'<p>Nothing here yet.</p>'
const auth=input('Email','email','email')+input('Password','password','password','minlength=10 placeholder="10+ characters"')
const name=input('Full name','name')
const title=e=>`<h3>${h(e.person)}</h3><p>${h(e.salon)}</p>`
const work=e=>e.statement?`<blockquote>${h(e.statement)}</blockquote>${e.image?`<a href="/photo/${e.id}" target="_blank"><img alt="Portfolio" src="/photo/${e.id}"></a>`:''}`:''
const tag=s=>`<small>${h(s)}</small>`
export function loginPage(error=''){
 const strands=Array.from({length:42},(_,i)=>
  `<path d="M -50 ${780-i*7} C 210 ${820-i*15} 350 ${390+i*12} 680 ${385-i*6}"/>`).join('')
 return `<!doctype html><html lang="en"><head><meta charset="utf-8">
 <meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Sign in | SHABA</title><link rel="stylesheet" href="/style.css"><script defer src="/login.js"></script></head>
 <body class="signin"><main class="split">
 <div class="silk">
 <svg aria-hidden="true" viewBox="0 0 600 800" preserveAspectRatio="none">
 <defs><linearGradient id="foil"><stop stop-color="#8b673c"/><stop offset=".35" stop-color="#ffe4ae"/><stop offset=".65" stop-color="#836036"/><stop offset="1" stop-color="#efd097"/></linearGradient></defs>
 <g stroke="url(#foil)" fill="none" stroke-width=".8">${strands}<g transform="rotate(180 300 400)">${strands}</g></g></svg>
 <div class="mark"><span>SHABA</span>Scottish Hair &amp; Beauty Awards</div>
 </div>
 <div class="access"><div class="panel">
 <small>2027 &nbsp; / &nbsp; Awards portal</small>
 <h1>Sign in</h1><p>Enter your preview credentials to access the contestant, judge and admin dashboards.</p>
 <form method="post" action="/preview">
 ${error?`<p role="alert">${h(error)}</p>`:''}
 <label for="username">Username</label>
 <input id="username" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required maxlength="100">
 <label for="password">Password</label>
 <div class="secret"><input id="password" name="password" type="password" autocomplete="current-password" required maxlength="512">
 <button type="button" hidden id="toggle" aria-label="Show password">Show</button></div>
 <button class="submit">Sign in <span aria-hidden="true">→</span></button>
 </form>
 <details><summary>Need help signing in?</summary><p>Ask the SHABA organiser for preview access. Your contestant or judge account is available after you enter the portal.</p></details>
 </div></div></main></body></html>`
}
export function render(path,u,cats,entries,judges,msg,hosted=false){
 const cat=e=>cats.find(c=>c.id===e.category)
 const mine=entries.filter(e=>e.owner===u?.id)
 const open=cats.filter(c=>!c.stage)
 let heading='',body='',subtitle='',cta=''
 if(path==='/vote'){
  heading='Cast your vote'
  subtitle='One vote per email address in each open category. Use sample details only.'
  body=list(cats.filter(c=>c.stage===1),c=>`<h2>${h(c.name)}</h2>`+grid(entries.filter(e=>e.category===c.id&&e.paid),e=>`<article>${title(e)}${form('vote','Vote for '+h(e.person),input('Your email','email','email'),e.id)}</article>`))||'<p>Voting is closed.</p>'
 }else if(path==='/results'){
  heading='Award winners'
  subtitle='2027 · Published results'
  body=grid(cats.filter(c=>c.winner),c=>`<article>${tag(c.name)}${title(entries.find(e=>e.id===c.winner))}</article>`)
 }else if(!u){
  heading='Awards portal'
  subtitle='Enter yourself or a member of your team, submit your work and follow your progress.'
  cta='<a class="light" href="#access">Enter the awards ↗</a>'
  body=`<h2>Explore the demo</h2><div class="grid">${list(['Contestant','Judge','Admin'],(role,i)=>`<article>${tag('0'+(i+1))}<h3>${role}</h3><p>${['Manage entries and portfolios.','Review work and award points.','Manage voting, judging and results.'][i]}</p>${form('demo','Open '+role+' →','',i+1)}</article>`)}</div>
  <h2 id="access">Account access</h2><div class="grid"><article><h3>Sign in</h3>${form('login','Sign in',auth)}</article><article><h3>Create contestant account</h3>${form('register','Register',name+auth)}</article></div>`
 }else if(u.role==='Contestant'){
  heading='My entries'
  subtitle=h(u.name)+' · '+mine.length+' entries · '+mine.filter(e=>e.paid).length+' paid'
  cta=open.length?'<a class="light" href="#new">+ New entry</a>':''
  body='<h2>Entry overview</h2>'+grid(mine,e=>{
   const c=cat(e)
   let status=!e.paid?(c.stage?'Payment closed':'Awaiting payment'):c.stage===4?(c.winner===e.id?'Winner':'Results published'):e.statement?'Work submitted':e.shortlisted?'Shortlisted':c.stage===3?'Not shortlisted':stages[c.stage]
   let task=''
   if(!e.paid&&!c.stage)task=form('pay','Simulate payment · '+money(c.fee),'',e.id)
   if(e.shortlisted&&c.stage===2)task=`<details><summary>${e.statement?'Update':'Submit'} work</summary>${form('submit','Save portfolio',`<label>Describe your work<textarea name="statement" required maxlength="3000">${h(e.statement)}</textarea></label><label>Optional JPEG or PNG · 5 MB<input type="file" name="photo" accept="image/png,image/jpeg"></label>`,e.id)}</details>`
   if(c.stage===1&&e.paid)task='<a href="/vote">View voting page →</a>'
   return `<article>${tag(status)}<h3>${h(c.name)}</h3><p>${h(e.person)} · ${e.kind}<br>${h(e.salon)} · #${e.id}</p>${work(e)}${task}</article>`
  })+`<h2 id="new">New entry</h2>`+(open.length?`<article>${form('enter','Create entry',`<div class="grid"><label>Category<select name="id">${list(open,c=>`<option value="${c.id}">${h(c.name)} · ${money(c.fee)}</option>`)}</select></label><label>Entering<select name="kind"><option>Self</option><option>Staff</option></select></label>${input('Contestant name','person')+input('Salon or business','salon')}</div>`)}</article>`:'Entries closed.')
 }else if(u.role==='Judge'){
  const assigned=entries.filter(e=>e.judge===u.id&&cat(e).stage===3&&e.statement)
  heading='Judging room'
  subtitle=h(u.name)+' · '+assigned.filter(e=>e.total).length+' of '+assigned.length+' scored'
  body='<h2>Assigned portfolios</h2>'+grid(assigned,e=>`<article>${tag(cat(e).name)}<h3>Entry #${e.id} ${e.total?'· '+e.total+'/30':''}</h3>${work(e)}${form('score','Save score',list(['skill','creativity','finish'],k=>input(k+' / 10',k,'number',`min="1" max="10" value="${e[k]??''}"`))+`<label>Judge notes<textarea required maxlength="1000" name="notes">${h(e.notes)}</textarea></label>`,e.id)}</article>`)
 }else{
  heading='Awards management'
  subtitle=entries.length+' entries · '+entries.reduce((sum,e)=>sum+e.votes,0)+' votes · '+money(entries.reduce((sum,e)=>sum+e.paid*cat(e).fee,0))+' simulated payments'
  body='<h2>Categories</h2>'+list(cats,c=>{
   const rows=entries.filter(e=>e.category===c.id)
   const ready=rows.filter(e=>e.statement)
   const canPublish=ready.length&&ready.every(e=>e.total)&&ready[0].total!==ready[1]?.total
   const advance=c.stage<3&&rows.some(e=>e.paid&&(c.stage<2||e.statement))
   return `<article class="section">${tag(stages[c.stage])}<h3>${h(c.name)} · ${money(c.fee)}</h3>
   ${list(rows,e=>`<div class="row"><div><b>#${e.id} · ${h(e.person)}</b><p>${h(e.salon)} · ${e.paid?'Paid':'Unpaid'} · ${e.votes} votes ${e.total?'· '+e.total+'/30':''}</p>${e.shortlisted?tag('Judge · '+judges.find(j=>j.id===e.judge).name):''}${e.statement?`<details><summary>View work</summary>${work(e)}${h(e.notes)}</details>`:''}</div>
   ${c.stage===2&&e.paid?form('shortlist',e.shortlisted?'Reassign':'Shortlist',`<select aria-label="Judge" name="judge">${list(judges,j=>`<option value="${j.id}" ${e.judge===j.id?'selected':''}>${h(j.name)}</option>`)}</select>`,e.id):''}${c.winner===e.id?tag('Winner'):''}</div>`)}
   ${advance?`<details><summary>${['Open voting','Close voting & shortlist','Lock work & start judging'][c.stage]} →</summary><p>This closes the current stage. Incomplete entries will be excluded.</p>${form('advance','Confirm change',hidden('stage',c.stage),c.id)}</details>`:''}
   ${c.stage===3?(canPublish?`<details><summary>Publish winner</summary>${form('publish','Confirm '+h(ready[0].person),'',ready[0].id)}</details>`:'Complete scoring and resolve any tie before publishing.'):''}</article>`
  })+`<h2>Setup</h2><div class="grid"><article><h3>Add category</h3>${form('category','Create category',input('Category name','name')+input('Entry fee in pence','pence','number','min=1'))}</article><article><h3>Add judge</h3>${form('judge','Create judge',name+auth)}</article></div>`
 }
 return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${heading} | SHABA</title><link rel="stylesheet" href="/style.css"><body>
 <aside>Private demo · Sample data only · No real charges</aside>
 <header><a class="brand" href="/">SHABA<span>Scottish Hair &amp; Beauty Awards</span></a><nav><a href="/">${u?u.role:'Portal'}</a><a href="/vote">Vote now</a><a href="/results">Results</a>${hosted&&u?form('switch','Switch role'):''}${u||hosted?form('logout','Sign out'):''}</nav></header>
 <main>${msg?`<p role="status">${h(msg)}</p>`:''}<section><div>${tag('SHABA   /   2027')}<h1>${heading}</h1><p>${subtitle}</p>${cta}</div></section>${body}</main><footer>SHABA &nbsp; / &nbsp; Scottish Hair &amp; Beauty Awards</footer></body></html>`
}
