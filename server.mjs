import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {randomBytes,scryptSync,timingSafeEqual} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {render,loginPage} from './views.mjs'

const hosted=process.env.RENDER==='true'||Boolean(process.env.RENDER_EXTERNAL_HOSTNAME)
const password=process.env.DEMO_PASSWORD
if(hosted&&(!process.env.RENDER_EXTERNAL_HOSTNAME||!password||password.length<20)){
 throw new Error('Render requires a hostname and DEMO_PASSWORD of at least 20 characters.')
}
const previews=new Map()
const loginScript=readFileSync('login.js')
const db=new DatabaseSync(process.env.SHABA_DB || 'shaba.sqlite')
const run=(sql,...a)=>db.prepare(sql).run(...a)
const get=(sql,...a)=>db.prepare(sql).get(...a)
const all=(sql,...a)=>db.prepare(sql).all(...a)
const token=()=>randomBytes(32).toString('hex')
const hash=(password,salt)=>scryptSync(password,salt,64)
db.exec(`
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT,email TEXT UNIQUE,role TEXT,salt TEXT,password BLOB);
CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,uid INTEGER,expires INTEGER);
CREATE TABLE IF NOT EXISTS categories(id INTEGER PRIMARY KEY,name TEXT UNIQUE COLLATE NOCASE,fee INTEGER,stage INTEGER DEFAULT 0,winner INTEGER);
CREATE TABLE IF NOT EXISTS entries(id INTEGER PRIMARY KEY,owner INTEGER,category INTEGER,person TEXT,salon TEXT,kind TEXT,paid INTEGER DEFAULT 0,shortlisted INTEGER DEFAULT 0,judge INTEGER,statement TEXT,photo BLOB,mime TEXT,UNIQUE(category,person,salon));
CREATE TABLE IF NOT EXISTS votes(category INTEGER,email TEXT,entry INTEGER,PRIMARY KEY(category,email));
CREATE TABLE IF NOT EXISTS scores(entry INTEGER PRIMARY KEY,judge INTEGER,skill INTEGER,creativity INTEGER,finish INTEGER,notes TEXT);
`)
if(!get('SELECT id FROM users')){
 db.exec(`BEGIN;
 INSERT INTO users(name,role) VALUES ('Isla Reid','Contestant'),('Anna Scott','Judge'),('SHABA Office','Admin'),('Studio Demo','Contestant');
 INSERT INTO categories(name,fee,stage) VALUES ('Hairdresser of the Year',3500,0),('Bridal Hair',3000,1),('Nail Artist of the Year',3000,2),('Makeup Artist of the Year',3500,3);
 INSERT INTO entries(owner,category,person,salon,kind,paid,shortlisted,judge) VALUES
 (1,1,'Isla Reid','Studio North','Self',0,0,NULL),(1,2,'Isla Reid','Studio North','Self',1,0,NULL),(4,2,'Mia Bell','House of Bell','Self',1,0,NULL),(1,3,'Eva Ross','Studio North','Staff',1,1,2),(4,4,'Rosa King','Atelier Rose','Self',1,1,2);
 UPDATE entries SET statement='A soft evening look with a luminous base and hand-blended bronze tones. Sample written submission.' WHERE id=5;
 COMMIT;`)
}
const categories=()=>all('SELECT * FROM categories')
const entries=()=>all(`SELECT e.id,owner,category,person,salon,kind,paid,shortlisted,e.judge,statement,photo IS NOT NULL AS image,
 (SELECT count(*) FROM votes WHERE entry=e.id) votes,skill,creativity,finish,notes,skill+creativity+finish AS total
 FROM entries e LEFT JOIN scores s ON s.entry=e.id ORDER BY total DESC,votes DESC,e.id`)
function check(ok,message='Action unavailable for this account or stage.'){
 if(!ok)throw new Error(message,{cause:400})
}
function act(path,f,u,sid){
 const field=(key,max=100)=>{
  const v=f.get(key)
  check(typeof v==='string' && v.trim() && v.length<=max,'Check '+key+' and try again.')
  return v.trim()
 }
 const number=(key,min=1,max=1e8)=>{
  const n=Number(field(key))
  check(Number.isInteger(n)&&n>=min&&n<=max,'Invalid '+key)
  return n
 }
 const email=()=>{
  const v=field('email',254).toLowerCase()
  check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),'Enter a valid email.')
  return v
 }
 const login=id=>{
  const key=token()
  run('DELETE FROM sessions WHERE id=? OR expires<?',sid,Date.now())
  run('INSERT INTO sessions VALUES(?,?,?)',key,id,Date.now()+86400000)
  return {cookie:key}
 }
 if(path==='/logout'){run('DELETE FROM sessions WHERE id=?',sid);return {cookie:''}}
 if(path==='/demo')return login(number('id',1,3))
 if(path==='/register'||path==='/login'||path==='/judge'){
  if(path==='/judge')check(u?.role==='Admin')
  const mail=email(),pass=field('password',200)
  const user=get('SELECT * FROM users WHERE email=?',mail)
  if(path==='/login'){
   check(user&&timingSafeEqual(user.password,hash(pass,user.salt)),'Incorrect email or password.')
   return login(user.id)
  }
  check(!user&&pass.length>=10,'Use a new email and at least 10 password characters.')
  const salt=token()
  const id=run('INSERT INTO users(name,email,role,salt,password) VALUES(?,?,?,?,?)',field('name'),mail,path==='/judge'?'Judge':'Contestant',salt,hash(pass,salt)).lastInsertRowid
  return path==='/judge'?{msg:'Judge added'}:login(id)
 }
 if(path==='/category'){
  check(u?.role==='Admin')
  run('INSERT INTO categories(name,fee) VALUES(?,?)',field('name'),number('pence',1,1000000))
  return {msg:'Category added'}
 }
 const id=number('id')
 const e=get('SELECT id,owner,category,paid,shortlisted,judge,statement FROM entries WHERE id=?',id)
 const c=get('SELECT * FROM categories WHERE id=?',['/enter','/advance'].includes(path)?id:e?.category??0)
 check(c)
 switch(path){
 case '/enter':
  check(u?.role==='Contestant'&&c.stage===0)
  run('INSERT INTO entries(owner,category,person,salon,kind) VALUES(?,?,?,?,?)',u.id,id,field('person'),field('salon'),field('kind')==='Staff'?'Staff':'Self')
  return {msg:'Entry created. Complete demo payment below.'}
 case '/pay':
  check(u?.id===e.owner&&!e.paid&&c.stage===0)
  run('UPDATE entries SET paid=1 WHERE id=?',id)
  return {msg:'Demo payment recorded. No money was taken.'}
 case '/vote':
  check(c.stage===1&&e.paid)
  run('INSERT INTO votes VALUES(?,?,?)',c.id,email(),id)
  return {url:'/vote',msg:'Vote recorded for '+c.name}
 case '/shortlist':
  check(u?.role==='Admin'&&c.stage===2&&e.paid)
  const judge=number('judge')
  check(get("SELECT id FROM users WHERE role='Judge' AND id=?",judge))
  run('UPDATE entries SET shortlisted=1,judge=? WHERE id=?',judge,id)
  break
 case '/submit':
  check(u?.id===e.owner&&e.shortlisted&&c.stage===2)
  const file=f.get('photo')
  let data=null,mime=null
  if(file?.size){
   data=f.bytes
   check(data?.length<=5242880,'Maximum photo size is 5 MB.')
   const sig=data.subarray(0,8).toString('hex')
   mime=sig==='89504e470d0a1a0a'?'image/png':sig.startsWith('ffd8ff')?'image/jpeg':null
   check(mime,'Use a PNG or JPEG photo.')
  }
  run('UPDATE entries SET statement=?,photo=coalesce(?,photo),mime=coalesce(?,mime) WHERE id=?',field('statement',3000),data,mime,id)
  return {msg:'Portfolio saved'}
 case '/score':
  check(u?.role==='Judge'&&e.judge===u.id&&e.statement&&c.stage===3)
  run('INSERT OR REPLACE INTO scores VALUES(?,?,?,?,?,?)',id,u.id,...['skill','creativity','finish'].map(k=>number(k,1,10)),field('notes',1000))
  return {msg:'Score saved'}
 case '/advance':
  check(u?.role==='Admin'&&c.stage===number('stage',0,2))
  check(get('SELECT id FROM entries WHERE category=? AND paid=1 AND (?<2 OR statement IS NOT NULL)',id,c.stage),'A paid entry is required, with work submitted before judging.')
  run('UPDATE categories SET stage=stage+1 WHERE id=?',id)
  break
 case '/publish':
  check(u?.role==='Admin'&&c.stage===3)
  const pool=entries().filter(x=>x.category===c.id&&x.statement)
  check(pool.length&&pool.every(x=>x.total)&&pool[0].id===id,'Finish scoring first and select the highest score.')
  check(pool[0].total!==pool[1]?.total,'Resolve the tied scores before publishing.')
  run('UPDATE categories SET stage=4,winner=? WHERE id=?',id,c.id)
  break
 default:check(false)
 }
 return {msg:'Updated'}
}
const css=readFileSync('style.css')
export const server=createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
 res.setHeader('Content-Type','text/html; charset=utf-8')
 try{
  const host=req.headers.host
  if(req.url==='/healthz'&&['GET','HEAD'].includes(req.method)){
   get('SELECT 1 FROM categories LIMIT 1')
   return res.end('ok')
  }
  if(hosted)check(host===process.env.RENDER_EXTERNAL_HOSTNAME)
  else check(['localhost','127.0.0.1'].includes(host.split(':')[0])&&Number(host.split(':')[1])===server.address().port)
  const url=new URL(req.url,'http://'+host),path=url.pathname
  const preview=req.headers.cookie?.match(/(?:^|; )__Host-preview=([a-f0-9]{64})/)?.[1]
  const cookieFlags='; Path=/; Secure; HttpOnly; SameSite=Strict'
  if(req.method==='GET'||req.method==='HEAD'){
   if(path==='/style.css'){res.setHeader('Content-Type','text/css');return res.end(css)}
   if(path==='/login.js'){res.setHeader('Content-Type','text/javascript');return res.end(loginScript)}
   if(hosted&&!(previews.get(preview)>Date.now())){
    if(path==='/login'||path==='/')return res.end(loginPage())
    res.writeHead(303,{Location:'/login'})
    return res.end()
   }
  }else check(req.method==='POST')
  if(hosted&&path!=='/preview'&&!(previews.get(preview)>Date.now())){
   res.writeHead(401)
   return res.end(loginPage('Your session expired. Please sign in again.'))
  }
  const sid=req.headers.cookie?.match(/(?:^|; )shaba=([a-f0-9]{64})/)?.[1]||''
  const u=get('SELECT users.id,name,role FROM users JOIN sessions ON uid=users.id WHERE sessions.id=? AND expires>?',sid,Date.now())
  if(req.method==='POST'){
   check(req.headers.origin===(hosted?'https://':'http://')+host)
   const chunks=[]
   let size=0
   for await(const chunk of req){size+=chunk.length;check(size<(path==='/preview'?4096:5500000),'Request too large.');chunks.push(chunk)}
   const f=await new Response(Buffer.concat(chunks),{headers:{'content-type':req.headers['content-type']}}).formData()
   if(hosted&&path==='/preview'){
    const supplied=Buffer.from(String(f.get('password')||''))
    const expected=Buffer.from(password)
    if(f.get('username')!=='shaba'||supplied.length!==expected.length||!timingSafeEqual(supplied,expected)){
     res.writeHead(401)
     return res.end(loginPage('Incorrect username or password. Please try again.'))
    }
    for(const [key,end] of previews)if(end<=Date.now())previews.delete(key)
    previews.delete(preview)
    const key=token()
    previews.set(key,Date.now()+8*3600000)
    res.setHeader('Set-Cookie','__Host-preview='+key+cookieFlags+'; Max-Age=28800')
    res.writeHead(303,{Location:'/'})
    return res.end()
   }
   if(hosted&&path==='/switch'){
    act('/logout',f,u,sid)
    res.setHeader('Set-Cookie','shaba='+cookieFlags+'; Max-Age=0')
    res.writeHead(303,{Location:'/'})
    return res.end()
   }
   if(f.get('photo')?.size)f.bytes=Buffer.from(await f.get('photo').arrayBuffer())
   const result=act(path,f,u,sid)
   if(result.cookie!==undefined)res.setHeader('Set-Cookie','shaba='+result.cookie+'; HttpOnly; SameSite=Strict; Path=/'+(hosted?'; Secure':''))
   if(hosted&&path==='/logout'){
    previews.delete(preview)
    res.setHeader('Set-Cookie',['shaba','__Host-preview'].map(k=>k+'='+cookieFlags+'; Max-Age=0'))
   }
   res.writeHead(303,{Location:(result.url||'/')+(result.msg?'?msg='+encodeURIComponent(result.msg):'')})
   return res.end()
  }
  if(path==='/login'){res.writeHead(303,{Location:'/'});return res.end()}
  if(path.startsWith('/photo/')){
   const e=get('SELECT * FROM entries WHERE id=?',path.slice(7))
   check(e?.photo&&u&&(u.role==='Admin'||u.id===e.owner||u.id===e.judge))
   res.setHeader('Content-Type',e.mime);return res.end(e.photo)
  }
  if(!['/','/vote','/results','/enter'].includes(path)){res.writeHead(404);return res.end('Page unavailable')}
  res.end(render(path,u,categories(),entries(),all("SELECT id,name FROM users WHERE role='Judge'"),url.searchParams.get('msg'),hosted))
 }catch(err){
  const duplicate=err.message.includes('UNIQUE constraint')
  if(!duplicate&&!err.cause)console.error(err)
  res.writeHead(400,{'Content-Type':'text/plain; charset=utf-8'})
  res.end(duplicate?'Duplicate entry, category or email vote. Go back to review.':err.cause===400?err.message:'Request failed.')
 }
})
server.listen(Number(process.env.PORT||4173),hosted?'0.0.0.0':'127.0.0.1',()=>console.log('SHABA listening on port '+server.address().port))

