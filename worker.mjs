import {schema,validPath} from './dist/model.js';
import {activationDigest} from './activation.mjs';
const enc=new TextEncoder();
const digest=async s=>new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s)));
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const equal=(a,b)=>a.length===b.length&&crypto.subtle.timingSafeEqual(enc.encode(a),enc.encode(b));
async function derive(proof,salt){
 const key=await crypto.subtle.importKey('raw',enc.encode(proof),'PBKDF2',false,['deriveBits']);
 return hex(await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode(salt),iterations:100000,hash:'SHA-256'},key,256));
}
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const reply=(body,status=200)=>Response.json(body,{status,headers});
const fail=(message,status=400)=>reply({message},status);
const denied=()=>fail('로그인 정보를 확인해 주세요.',401);
const origins=new Set(['https://sfcompany.co.kr','https://www.sfcompany.co.kr']);
export default {
 async fetch(req,env){
  const url=new URL(req.url);
  if(!url.pathname.startsWith('/api/'))return new Response('Not found',{status:404});
  if(req.method!=='GET'&&(!origins.has(url.origin)||req.headers.get('Origin')!==url.origin))return fail('공식 홈페이지에서 로그인하세요.',403);
  const id=env.OFFICE.idFromName('sf-company-production');
  return env.OFFICE.get(id).fetch(req);
 }
};
const limits=new Map(schema.map(([key,,,n])=>[key,n]));
const validText=(s,n)=>typeof s==='string'&&s.length<=n;
function validate(doc){
 if(!doc||typeof doc.fields!=='object'||!doc.fields||Array.isArray(doc.fields)||!Array.isArray(doc.events)||doc.events.length>800)return false;
 for(const [k,v] of Object.entries(doc.fields)){
  if(!limits.has(k)||!validText(v,limits.get(k))||!v.trim())return false;
  if(['phone','fax'].includes(k)&&(!/^[0-9() -]+$/.test(v)||!/^\d{8,12}$/.test(v.replace(/\D/g,''))))return false;
 }
 return doc.events.every(e=>e&&validText(e.title,80)&&e.title.trim()&&validText(e.date,10)&&/^\d{4}-\d\d-\d\d$/.test(e.date)&&validText(e.place,80)&&validText(e.description,400)&&Array.isArray(e.photos)&&e.photos.length&&e.photos.length<=20&&e.photos.every(p=>typeof p==='string'&&validPath(p)));
}
const photos=doc=>new Set(doc.events.flatMap(e=>e.photos));
const isProof=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
export class CompanyOffice {
 constructor(state){
  this.state=state;
  this.sql=state.storage.sql;
  this.sql.exec('CREATE TABLE IF NOT EXISTS configs (k TEXT PRIMARY KEY,v TEXT NOT NULL)');
  this.sql.exec('CREATE TABLE IF NOT EXISTS photos (path TEXT PRIMARY KEY, bytes BLOB NOT NULL, live INTEGER NOT NULL, created INTEGER NOT NULL)');
  this.sql.exec('CREATE TABLE IF NOT EXISTS attempts (id TEXT PRIMARY KEY,n INTEGER,until_ms INTEGER)');
 }
 get(k,fallback=null){
  const row=this.sql.exec('SELECT v FROM configs WHERE k=?',k).toArray()[0];
  return row?JSON.parse(row.v):fallback;
 }
 put(k,v){this.sql.exec('INSERT OR REPLACE INTO configs VALUES(?,?)',k,JSON.stringify(v))}
 current(){return this.get('page',{revision:0,content:{fields:{},events:[]}})}
 allowed(ip,now){
  this.sql.exec('DELETE FROM attempts WHERE until_ms<=?',now);
  for(const [id,max] of [[ip,8],['all',100]]){
   const count=this.sql.exec('SELECT n FROM attempts WHERE id=?',id).toArray()[0]?.n||0;
   if(count>=max)return false;
   this.sql.exec('INSERT INTO attempts VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET n=n+1',id,now+600000);
  }
  return true;
 }
 async authenticate(route,body,ip){
  if(!isProof(body.proof))return denied();
  if(!this.allowed(ip,Date.now()))return fail('로그인 시도가 많습니다. 10분 뒤 다시 시도하세요.',429);
  const prior=this.get('password');
  if(route==='activate'){
   if(prior)return fail('이미 등록됐습니다. 비밀번호로 로그인하세요.',409);
   if(!validText(body.code,100)||!equal(hex(await digest(body.code)),activationDigest))return fail('일회용 등록 코드를 확인하세요.',401);
  }else{
   if(!prior||!equal(await derive(body.proof,prior.salt),prior.verifier))return denied();
   if(route==='change'&&!isProof(body.next))return fail('새 비밀번호를 확인하세요.');
  }
  let next;
  if(route!=='login'){
   const salt=random();
   next={salt,verifier:await derive(route==='activate'?body.proof:body.next,salt)};
  }
  const token=random(),hash=hex(await digest(token));
  if(this.get('password')?.verifier!==prior?.verifier)return denied();
  this.state.storage.transactionSync(()=>{
   if(next)this.put('password',next);
   this.put('session',{hash,expires:Date.now()+4*3600000});
   this.sql.exec('DELETE FROM attempts WHERE id=?',ip);
  });
  return reply({token,...this.current()});
 }
 async fetch(req){
  const route=new URL(req.url).pathname.slice(5);
  if(req.method==='GET'){
   if(route==='page')return reply(this.current());
   if(route==='status')return reply({registered:!!this.get('password')});
   if(validPath(route)){
    const photo=this.sql.exec('SELECT bytes FROM photos WHERE path=? AND live=1',route).toArray()[0];
    if(photo)return new Response(photo.bytes,{headers:{...headers,'Content-Type':'image/jpeg','Cache-Control':'private, no-cache'}});
   }
   return fail('찾을 수 없습니다.',404);
  }
  if(req.method!=='POST')return fail('잘못된 요청입니다.',405);
  const upload=validPath(route),auth=['activate','login','change'].includes(route);
  const max=auth?2048:1000000;
  const type=req.headers.get('content-type')?.split(';')[0];
  if(type!==(upload?'image/jpeg':'application/json'))return fail('지원하지 않는 형식입니다.',415);
  const reader=req.body?.getReader();if(!reader)return fail('내용이 없습니다.');
  let size=0;const chunks=[];
  for(;;){
   const {done,value}=await reader.read();if(done)break;
   size+=value.length;if(size>max){await reader.cancel();return fail('용량이 너무 큽니다.',413)}
   chunks.push(value);
  }
  const bytes=new Uint8Array(size);let offset=0;
  for(const c of chunks){bytes.set(c,offset);offset+=c.length}
  let body;
  if(!upload){try{body=JSON.parse(new TextDecoder().decode(bytes))}catch{return fail('입력 형식 오류')};if(!body)return fail('입력 오류')}
  const bearer=req.headers.get('Authorization')||'';
  if(!auth||route==='change'){
   if(!/^Bearer [a-f0-9]{64}$/.test(bearer))return denied();
   const hash=hex(await digest(bearer.slice(7)));
   const session=this.get('session');
   if(!session||Date.now()>=session.expires||!equal(hash,session.hash))return fail('로그인이 만료되었습니다. 다시 로그인하세요.',401);
  }
  if(auth)return this.authenticate(route,body,req.headers.get('CF-Connecting-IP')||'unknown');
  if(route==='logout'){this.put('session',null);return reply({ok:true})}
  if(upload){
   if(bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes[size-2]!==255||bytes[size-1]!==217)return fail('JPEG 파일을 확인하세요.');
   this.sql.exec('DELETE FROM photos WHERE live=0 AND created<?',Date.now()-86400000);
   this.sql.exec('INSERT OR IGNORE INTO photos VALUES(?,?,0,?)',route,bytes.buffer,Date.now());
   return reply({ok:true});
  }
  if(route!=='publish')return fail('잘못된 요청입니다.',404);
  if(!validate(body.content))return fail('문구와 행사 정보를 확인하세요.');
  const previous=this.current();
  if(previous.revision!==body.revision)return fail('다른 변경이 저장됐습니다. 새로고침 후 다시 편집하세요.',409);
  const old=photos(previous.content),next=photos(body.content);
  const added=[...next].filter(p=>!old.has(p));
  for(const path of added){
   if(!this.sql.exec('SELECT 1 FROM photos WHERE path=?',path).toArray().length)return fail('누락된 사진이 있습니다. 다시 등록하세요.');
  }
  const revision=previous.revision+1;
  this.state.storage.transactionSync(()=>{
   for(const p of added)this.sql.exec('UPDATE photos SET live=1 WHERE path=?',p);
   for(const p of old)if(!next.has(p))this.sql.exec('DELETE FROM photos WHERE path=?',p);
   this.put('page',{revision,content:body.content});
  });
  return reply({revision});
 }
}
