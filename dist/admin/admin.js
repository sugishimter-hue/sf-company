import {groups,schema,defaults,validPath} from '../model.js';
import {connect} from './git.js';
const $=s=>document.querySelector(s);
const el=(tag,txt)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=txt;return n};
function button(text,action){const b=el('button',text);b.type='button';b.onclick=action;return b}
const album=$('#album'), dataKeys=['title','date','place','description'];
let session,base,values,initial,events,current,busy=false,dirty=false,photoMode=true;
const images=new Map();
function status(msg,type=''){
 $('#status').textContent=msg;$('#status').className=type;
 if(type)$('#status').scrollIntoView({block:'center'});
}
function changed(){
 dirty=true;$('#publish').disabled=!session;
 status(session?'변경사항이 있습니다. 미리보기 후 게시해 주세요.':'연습 모드입니다. 변경사항은 저장되거나 게시되지 않습니다.');
}
function lock(flag){busy=flag;$('#desk').inert=flag;$('#logout').disabled=flag}
function error(e){return e instanceof TypeError||e.name==='TimeoutError'?'연결에 실패했습니다. 네트워크와 게시 상태를 확인해 주세요.':e.message}
window.onbeforeunload=e=>{if(dirty||busy){e.preventDefault();e.returnValue=''}};
window.addEventListener('pagehide',()=>{session=null;$('#key').value=''});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
$('#logout').onclick=()=>{
 if(dirty&&!confirm('게시하지 않은 변경사항을 버리고 나갈까요?'))return;
 dirty=false;session=null;location.reload();
};
async function start(key){
 const msg=$('#login-msg');msg.textContent='불러오는 중입니다…';$('#login').inert=true;
 try{
  const home=await fetch('/',{cache:'no-store'}).then(r=>r.text());
  initial=defaults(new DOMParser().parseFromString(home.replaceAll('src="assets/', 'src="/assets/'),'text/html'));
  session=key?await connect(key):null;
  base=session?session.data:await fetch('/content.json',{cache:'no-store'}).then(r=>r.json());
  if(!Array.isArray(base.events)||!base.events.every(e=>e.photos.every(validPath)))throw Error('사진 목록을 확인할 수 없습니다.');
  values={...initial,...base.fields};events=structuredClone(base.events);
  $('#identity').textContent=session?'관리자 · '+session.login:'연습 모드';
  $('#publish').disabled=true;
  groups.forEach(([label],i)=>$('#sections').append(button(label,()=>section(i))));
  section(0);choose(null);
  status(session?'편집 후 ‘변경사항 게시’를 눌러야 홈페이지에 반영됩니다.':'연습 모드입니다. 사진과 문구를 미리 볼 수 있으며 실제 게시와 저장은 차단됩니다.');
  $('#login').hidden=true;$('#desk').hidden=$('#logout').hidden=false;scrollTo(0,0);
 }catch(e){session=null;msg.textContent=error(e)}
 finally{$('#login').inert=false}
}
$('#auth').onsubmit=e=>{
 e.preventDefault();const key=$('#key').value.trim();$('#key').value='';
 if(!['https://sfcompany.co.kr','https://www.sfcompany.co.kr'].includes(location.origin)&&!['localhost','127.0.0.1'].includes(location.hostname)){
  $('#login-msg').textContent='실제 게시 작업은 https://sfcompany.co.kr/admin/ 에서 진행하세요.';return;
 }
 if(!/^github_pat_[a-zA-Z0-9_]+$/.test(key)){$('#login-msg').textContent='GitHub에서 발급한 세분화된 관리 키를 입력하세요.';return}
 start(key);
};
$('#demo').onclick=()=>start('');
function tab(photos){
 photoMode=photos;$('#gallery').hidden=!photos;$('#text').hidden=photos;
 $('#photos').setAttribute('aria-pressed',photos);$('#copy').setAttribute('aria-pressed',!photos);
}
$('#photos').onclick=()=>tab(true);$('#copy').onclick=()=>tab(false);
function section(i){
 [...$('#sections').children].forEach((b,j)=>b.setAttribute('aria-current',i===j));
 const [title,fields]=groups[i];$('#fields').replaceChildren(el('h2',title));
 for(const [key,label,,max] of fields){
  const wrap=el('label',label),input=el(max>=100||initial[key].includes('\n')?'textarea':'input');
  input.value=values[key];input.maxLength=max;input.name=key;input.required=true;
  if(input.tagName==='TEXTAREA')input.rows=max>300?5:3;
  if(['phone','fax'].includes(key))input.type='tel';
  input.oninput=()=>{values[key]=input.value;changed()};
  wrap.append(input);$('#fields').append(wrap);
 }
}
function list(){
 $('#total').textContent=events.length+'건';$('#list').replaceChildren();
 if(!events.length)$('#list').append(el('p','아직 등록한 행사가 없습니다.'));
 for(const e of events){
  const item=button(e.title||'제목 입력 중',()=>{choose(e);$('#editing').scrollIntoView({block:'center'})});
  item.append(el('span',(e.date||'날짜 미정')+' · '+e.photos.length+'장'));item.setAttribute('aria-current',current===e);$('#list').append(item);
 }
}
function choose(e){
 current=e;for(const k of dataKeys)album.elements[k].value=e?.[k]||'';
 $('#editing').textContent=e?'행사 수정':'새 행사 등록';$('#remove').hidden=!e;
 list();thumbs();
}
function ensure(){
 if(!current){
  current={title:'',date:'',place:'',description:'',photos:[]};events.unshift(current);
  $('#editing').textContent='행사 편집';$('#remove').hidden=false;
 }
 return current;
}
album.onsubmit=e=>e.preventDefault();
for(const k of dataKeys)album.elements[k].oninput=e=>{ensure()[k]=e.target.value;list();changed()};
$('#new').onclick=()=>{choose(null);album.elements.title.focus()};
$('#remove').onclick=()=>{
 if(!current||!confirm('이 행사와 사진을 목록에서 뺄까요? 게시하면 홈페이지에서 사라집니다.'))return;
 events.splice(events.indexOf(current),1);choose(null);changed();
};
function source(path){return images.get(path)||'/'+path}
function thumbs(){
 const paths=current?.photos||[];$('#count').textContent=paths.length+' / 20';$('#thumbs').replaceChildren();
 paths.forEach((path,i)=>{
  const box=el('div'),img=el('img'),row=el('div');row.className='row';
  img.alt='행사 사진 '+(i+1);
  img.onerror=async()=>{
   img.onerror=null;
   if(session&&!images.has(path)){
    try{images.set(path,await session.photo(path));img.src=source(path)}
    catch{status('사진을 불러오지 못했습니다. 배포 후 다시 확인하세요.','error')}
   }
  };
  img.src=source(path);
  const cover=button(i?'대표 지정':'대표',()=>{paths.unshift(paths.splice(i,1)[0]);thumbs();changed()});
  cover.disabled=!i;
  const del=button('삭제',()=>{if(confirm('이 사진을 뺄까요?')){paths.splice(i,1);thumbs();list();changed()}});
  const move=button('←',()=>{[paths[i-1],paths[i]]=[paths[i],paths[i-1]];thumbs();changed()});
  move.disabled=i===0;move.setAttribute('aria-label',(i+1)+'번 사진을 한 칸 앞으로 이동');
  row.append(move,cover,del);box.append(img,row);$('#thumbs').append(box);
 });
}
async function resize(file){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>20*1024*1024)throw Error('20MB 이하의 JPG, PNG, WebP 파일을 선택하세요.');
 let bitmap;
 try{bitmap=await createImageBitmap(file,{imageOrientation:'from-image'})}catch{throw Error('사진을 열 수 없습니다. JPG로 저장한 후 다시 시도하세요.')}
 try{
  const canvas=el('canvas'),ctx=canvas.getContext('2d');
  const scale=Math.min(1,1800/Math.max(bitmap.width,bitmap.height));
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  for(const q of [.86,.75,.6,.45,.3]){
   const url=canvas.toDataURL('image/jpeg',q);
   if(url.startsWith('data:image/jpeg;base64,')&&url.length<1250000)return url;
  }
  throw Error('사진을 줄일 수 없습니다. 더 작은 사진을 선택하세요.');
 }finally{bitmap.close()}
}
async function add(files){
 if(!files.length||busy)return;
 lock(true);
 try{
  if(files.length+(current?.photos.length||0)>20)throw Error('한 행사에 사진을 20장까지 등록할 수 있습니다.');
  const batch=[];
  for(const file of files){
   status('사진 준비 중 · '+(batch.length+1)+' / '+files.length);batch.push(await resize(file));
  }
  for(const url of batch){
   const path='events/'+crypto.randomUUID()+'.jpg';images.set(path,url);ensure().photos.push(path);
  }
  thumbs();list();changed();
 }catch(e){status(error(e),'error')}
 finally{lock(false)}
}
$('#files').onchange=e=>{const files=[...e.target.files];e.target.value='';add(files)};
$('#drop').ondragover=e=>e.preventDefault();
$('#drop').ondrop=e=>{e.preventDefault();add([...e.dataTransfer.files])};
function collect(){
 const fields={};
 for(const [key,label] of schema){
  const v=values[key].trim();
  if(!v||(['phone','fax'].includes(key)&&(!/^[0-9() -]+$/.test(v)||!/^\d{8,12}$/.test(v.replace(/\D/g,''))))){
   tab(false);section(groups.findIndex(g=>g[1].some(x=>x[0]===key)));
   $('#fields [name="'+key+'"]').focus();status(label+' 항목을 확인하세요.','error');return;
  }
  if(v!==initial[key])fields[key]=v;
 }
 for(const e of events){
  if(!e.title.trim()||!e.date||!e.photos.length){
   tab(true);choose(e);status('행사명과 행사일을 입력하고 사진을 한 장 이상 선택하세요.','error');return;
  }
 }
 const ordered=structuredClone(events).sort((a,b)=>b.date.localeCompare(a.date));
 return {fields,events:ordered};
}
const viewer=$('#viewer'),frame=$('iframe');
let pending=null;
$('#preview').onclick=()=>{
 const content=collect();if(!content)return;
 for(const e of content.events)e.photos=e.photos.map(path=>images.get(path)||path);
 pending=content;viewer.showModal();frame.src='/?preview'+(photoMode&&events.length?'#events':'');
};
window.addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==frame.contentWindow||e.data?.type!=='sfc-ready'||!pending)return;
 frame.contentWindow.postMessage({type:'sfc-preview',content:pending},location.origin);pending=null;
});
$('#close').onclick=()=>viewer.close();viewer.onclose=()=>{frame.removeAttribute('src');pending=null};
const dialog=$('#confirm');
$('#publish').onclick=()=>{
 if(!session||!dirty)return;
 const content=collect();if(!content)return;
 if(JSON.stringify(content)===JSON.stringify(base)){dirty=false;$('#publish').disabled=true;status('게시할 변경사항이 없습니다.');return}
 $('#summary').textContent='게시 후 행사 '+events.length+'건 · 사진 '+events.flatMap(e=>e.photos).length+'장';
 $('#save').disabled=true;$('#consent').checked=false;dialog.showModal();
};
$('#cancel').onclick=()=>dialog.close();$('#consent').onchange=e=>$('#save').disabled=!e.target.checked;
$('#save').onclick=async()=>{
 if(!session||busy||!$('#consent').checked)return;
 dialog.close();const content=collect();if(!content)return;
 const before=new Set(base.events.flatMap(e=>e.photos)),after=new Set(events.flatMap(e=>e.photos));
 const uploads=[...after].filter(p=>!before.has(p)).map(p=>[p,images.get(p)]);
 const removed=[...before].filter(p=>!after.has(p));
 lock(true);$('#status').scrollIntoView();
 try{
  await session.publish(content,uploads,removed,status);
  base=content;dirty=false;$('#publish').disabled=true;
  events.sort((a,b)=>b.date.localeCompare(a.date));list();
  status('저장소에 반영했습니다. Cloudflare 배포가 끝나면 홈페이지에서 확인할 수 있습니다.','success');
 }catch(e){status(error(e),'error')}
 finally{lock(false)}
};
