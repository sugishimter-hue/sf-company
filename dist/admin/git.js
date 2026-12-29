// Only GitHub receives the administrator key. No persistent browser storage.
const repo='/repos/sugishimter-hue/sf-company';
export async function connect(key){
 const request=async(path,method='GET',body)=>{
  const result=await fetch('https://api.github.com'+path,{
   headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+key,...(body?{'Content-Type':'application/json'}:{})},
   method,body:body?JSON.stringify(body):undefined,cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(45000)
  });
  if(!result.ok){
   if(result.status===401)throw Error('관리 키가 올바르지 않거나 만료됐습니다.');
   if([403,404].includes(result.status))throw Error('sf-company 저장소 선택 및 Contents 읽기·쓰기 권한과 GitHub 사용 한도를 확인하세요.');
   if([409,422].includes(result.status))throw Error('다른 변경사항이 있거나 게시가 거부됐습니다. 내용을 복사한 뒤 새로고침하여 최신 상태를 확인하세요.');
   throw Error('GitHub 연결 오류 ('+result.status+'). 게시 상태를 확인해 주세요.');
  }
  return result.json();
 };
 const api=(path,...args)=>request(repo+path,...args);
 const [user,info]=await Promise.all([request('/user'),api('')]);
 if(!info.permissions?.push)throw Error('홈페이지 저장소의 쓰기 권한이 필요합니다.');
 const head=async()=>(await api('/git/ref/heads/main')).object.sha;
 let base=await head();
 const read=async path=>{
  const file=await api('/contents/dist/'+path+'?ref='+base);
  if(file.encoding!=='base64')throw Error('파일 크기를 확인해 주세요.');
  return file.content.replace(/\s/g,'');
 };
 const data=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(await read('content.json')),ch=>ch.charCodeAt(0))));
 const photo=async path=>'data:image/jpeg;base64,'+await read(path);
 async function publish(content,uploads,removed,progress){
  if(await head()!==base)throw Error('다른 변경이 먼저 저장됐습니다. 입력한 내용을 복사하고 새로고침한 뒤 다시 편집하세요.');
  const previous=await api('/git/commits/'+base);
  const entry=(path,fields)=>({path:'dist/'+path,mode:'100644',type:'blob',...fields});
  const entries=[entry('content.json',{content:JSON.stringify(content,null,2)+'\n'})];
  let done=0;
  for(const [path,url] of uploads){
   progress('사진 전송 중 · '+(++done)+' / '+uploads.length);
   const blob=await api('/git/blobs','POST',{content:url.split(',')[1],encoding:'base64'});
   entries.push(entry(path,{sha:blob.sha}));
  }
  for(const path of removed)entries.push(entry(path,{sha:null}));
  progress('문구와 사진을 함께 저장하는 중입니다.');
  const tree=await api('/git/trees','POST',{base_tree:previous.tree.sha,tree:entries});
  const commit=await api('/git/commits','POST',{message:'홈페이지 문구 및 행사 앨범 업데이트',tree:tree.sha,parents:[base]});
  // Fast-forward only. A concurrent editor's changes must never be discarded.
  await api('/git/refs/heads/main','PATCH',{sha:commit.sha,force:false});
  base=commit.sha;
 }
 return {login:user.login,data,publish,photo};
}
