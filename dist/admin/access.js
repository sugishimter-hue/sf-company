const enc=new TextEncoder();
async function proof(password){
 const key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
 const result=await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode('sfcompany.co.kr/office/v1'),iterations:600000,hash:'SHA-256'},key,256);
 return Array.from(new Uint8Array(result),x=>x.toString(16).padStart(2,'0')).join('');
}
async function request(route,data,token){
 const img=data instanceof Blob;
 const res=await fetch('/api/'+route,{
  method:'POST',credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(60000),
  headers:{'Content-Type':img?'image/jpeg':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
  body:img?data:JSON.stringify(data)
 });
 const result=await res.json().catch(()=>({}));
 if(!res.ok||!Object.keys(result).length)throw Error(result.message||'서버에 연결되지 않았습니다. 잠시 후 다시 시도해 주세요.');
 return result;
}
export async function connect({password,code}){
 let {token,revision,content}=await request(code?'activate':'login',{proof:await proof(password),code});
 password=code=null;
 if(!token)throw Error('로그인 상태를 확인하세요.');
 return {
  data:content,
  async logout(){await request('logout',{},token);token=null},
  async change(current,next){
   const result=await request('change',{proof:await proof(current),next:await proof(next)},token);
   token=result.token;
  },
  async publish(content,uploads,progress){
   let count=0;
   for(const [path,url] of uploads){
    progress('사진 전송 중 · '+(++count)+' / '+uploads.length);
    const bytes=Uint8Array.from(atob(url.split(',')[1]),c=>c.charCodeAt(0));
    await request(path,new Blob([bytes],{type:'image/jpeg'}),token);
   }
   progress('홈페이지에 반영 중입니다.');
   revision=(await request('publish',{content,revision},token)).revision;
  }
 };
}
