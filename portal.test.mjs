import test from 'node:test'
import assert from 'node:assert/strict'

import {once} from 'node:events'
import {request} from 'node:http'
import {randomBytes} from 'node:crypto'

test('Render preview gate, health check and HTTPS origin',async t=>{
 const host='test-shaba.onrender.com'
 const password=randomBytes(24).toString('hex')
 Object.assign(process.env,{SHABA_DB:':memory:',PORT:'0',RENDER:'true',RENDER_EXTERNAL_HOSTNAME:host,DEMO_PASSWORD:password})
 const {server}=await import('./server.mjs?preview')
 if(!server.listening)await once(server,'listening')
 t.after(()=>server.close())
 const origin='https://'+host
 function probe(path,cookie='',source='',body='id=3'){
  return new Promise((resolve,reject)=>{
   const req=request({hostname:'127.0.0.1',port:server.address().port,path,method:source?'POST':'GET',
    headers:{host,cookie,origin:source,'content-type':'application/x-www-form-urlencoded'}},res=>{
     res.body=''
     res.on('data',chunk=>res.body+=chunk)
     res.on('end',()=>resolve(res))
    })
   req.on('error',reject)
   req.end(source?body:'')
  })
 }
 assert.equal((await probe('/healthz')).statusCode,200)
 for(const path of ['/','/login']){
  const page=await probe(path)
  assert.equal(page.statusCode,200)
  assert.match(page.body,/autocomplete="current-password"/)
  assert.doesNotMatch(page.body,/Open Admin/)
  assert.equal(page.headers['www-authenticate'],undefined)
 }
 assert.equal((await probe('/vote')).headers.location,'/login')
 assert.equal((await probe('/demo','',origin)).statusCode,401)
 assert.equal((await probe('/preview','',origin,'username=shaba&password=wrong')).statusCode,401)
 const credentials='username=shaba&password='+password
 assert.equal((await probe('/preview','','http://'+host,credentials)).statusCode,400)
 const login=await probe('/preview','',origin,credentials)
 assert.equal(login.statusCode,303)
 const cookie=login.headers['set-cookie'][0]
 assert.match(cookie,/Secure; HttpOnly; SameSite=Strict/)
 const gate=cookie.split(';')[0]
 assert.match((await probe('/',gate)).body,/Open Admin/)
 const role=await probe('/demo',gate,origin)
 const both=gate+'; '+role.headers['set-cookie'][0].split(';')[0]
 assert.match((await probe('/',both)).body,/Awards management/)
 await probe('/switch',both,origin)
 assert.match((await probe('/',both)).body,/Open Admin/)
 await probe('/logout',gate,origin)
 assert.match((await probe('/',gate)).body,/current-password/)
})

test('SHABA lifecycle',async t=>{
 delete process.env.RENDER
 delete process.env.RENDER_EXTERNAL_HOSTNAME
 process.env.SHABA_DB=':memory:'; process.env.PORT='0'
 const {server}=await import('./server.mjs')
 if(!server.listening)await once(server,'listening')
 t.after(()=>server.close())
 const origin='http://127.0.0.1:'+server.address().port
 function session(){
  let cookie=''
  return async(path,data,status=data?303:200)=>{
   const r=await fetch(origin+'/'+path,{method:data?'POST':'GET',headers:{origin,cookie},body:data instanceof FormData?data:data?new URLSearchParams(data):undefined,redirect:'manual'})
   if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
   const text=await r.text()
   assert.equal(r.status,status,path+' '+text.slice(0,150))
   return text
  }
 }
 const admin=session(),judge=session(),entrant=session(),guest=session()
 const user={name:'Test User',email:'hello@example.test',password:'test-password'}
 await t.test('accounts and role checks',async()=>{
  await guest('')
  await guest('category',{name:'Bad',pence:100},400)
  await entrant('register',user)
  await entrant('logout',{})
  await entrant('login',{...user,password:'invalidpass'},400)
  await entrant('login',user)
  await admin('demo',{id:3})
  await admin('judge',{...user,email:'judge@example.test'})
  await judge('login',{...user,email:'judge@example.test'})
  await admin('category',{name:'Colour',pence:2000})
  assert.match(await admin(''),/Colour/)
 })
 const id=6
 await t.test('staff entry and payment gating',async()=>{
  await entrant('enter',{id:5,person:'Robin',salon:'Studio',kind:'Staff'})
  assert.match(await entrant(''),/Robin/)
  await admin('advance',{id:5,stage:0},400)
  await judge('pay',{id},400)
  await entrant('pay',{id})
  await entrant('pay',{id},400)
  await admin('advance',{id:5,stage:0})
 })
 await t.test('public ballot and duplicate protection',async()=>{
  assert.match(await guest('vote'),/Robin/)
  await guest('vote',{id,email:'Vote@example.test'})
  await guest('vote',{id,email:'vote@example.test'},400)
  await admin('advance',{id:5,stage:1})
  await guest('vote',{id,email:'new@example.test'},400)
 })
 await t.test('shortlist and private portfolio',async()=>{
  await entrant('submit',{id,statement:'Test'},400)
  await admin('shortlist',{id,judge:6})
  const f=new FormData()
  f.set('statement','Sample <script>')
  f.set('id',id)
  f.set('photo',new Blob(['text']),'bad.png')
  await entrant('submit',f,400)
  f.set('photo',new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64')]),'example.png')
  await entrant('submit',f)
  await guest('photo/6',null,400)
  await judge('photo/6')
  await admin('advance',{id:5,stage:2})
  await entrant('submit',f,400)
  assert.match(await judge(''),/Sample &lt;script&gt;/)
 })
 await t.test('judging, publication and locking',async()=>{
  const score={id,skill:9,creativity:7,finish:10,notes:'Test'}
  await admin('publish',{id},400)
  await entrant('score',score,400)
  await judge('score',{...score,skill:11},400)
  await judge('score',score)
  assert.match(await admin(''),/26\/30/)
  await admin('publish',{id})
  assert.match(await guest('results'),/Robin/)
  await judge('score',score,400)
 })
})

