import {defaults,schema,validPath} from './model.js';
const $=s=>document.querySelector(s);
function node(tag,text){const el=document.createElement(tag);if(text!=null)el.textContent=text;return el}
function apply(data,preview){
 const f=defaults(document);
 for(const [key,,sel,max] of schema){
  const v=data.fields?.[key];
  if(typeof v!=='string'||!v.trim()||v.length>max)continue;
  f[key]=v;
  if(sel){
   const target=$(sel);
   target.replaceChildren(...v.split('\n').flatMap((line,i)=>i?[node('br'),line]:[line]));
  }
 }
 $('.hero h1').replaceChildren(f.lead,node('br'),f.second+' ',node('span',f.accent));
 $('#about p+p').textContent='대표이사 '+f.ceo+' · '+f.founded;
 $('.details dd').textContent='주식회사 에스에프컴퍼니 / '+f.ceo;
 $('.stat b').textContent='허가 '+f.license;
 $('.foot div').replaceChildren('㈜에스에프컴퍼니 · SPECIAL FORCE COMPANY',node('br'),f.footer);
 if(data.fields?.address)$('#contact a[target]').href='https://map.naver.com/p/search/'+encodeURIComponent(f.address);
 $('.nav .btn').textContent=$('.phone').textContent=f.phone;
 document.querySelectorAll('a[href^="tel:"]').forEach(a=>a.href='tel:'+f.phone.replace(/\D/g,''));
 $('.formnote').textContent='작성 내용은 온라인으로 전송되지 않습니다. 작성 후 출력하거나 PDF로 저장하여 팩스('+f.fax+')로 전달해 주세요. 문의: '+f.phone+'.';
 $('p.printonly').textContent='㈜에스에프컴퍼니 | 대표전화 '+f.phone+' | 팩스 '+f.fax;
 if(f.service6!=='행사기획'){
  const option=$('#inquiry option:nth-child(5)');option.value='행사기획';option.textContent=f.service6;
 }
 const source=p=>validPath(p)?'/api/'+p:p;
 const albums=(data.events||[]).filter(e=>e.photos?.length&&e.photos.every(p=>validPath(p)||(preview&&p.startsWith('data:image/jpeg;base64,'))));
 if(!albums.length)return;
 $('#events').hidden=$('#gallery-link').hidden=false;
 const dialog=$('#lightbox'), more=$('#more-events');
 let selected,pos,count=0;
 function display(dir){
  const {photos,title,description,date,place}=selected;
  pos=(pos+dir+photos.length)%photos.length;
  $('#album-title').textContent=title;
  $('#lightbox img').src=source(photos[pos]);$('#lightbox img').alt=title+' 현장 사진 '+(pos+1);
  $('#lightbox span').textContent=(pos+1)+' / '+photos.length;
  $('#lightbox p').textContent=[[date,place].filter(Boolean).join(' · '),description].filter(Boolean).join('\n');
  $('.prev').disabled=$('.next').disabled=photos.length===1;
 }
 $('.dismiss').onclick=()=>dialog.close();
 $('.prev').onclick=()=>display(-1);$('.next').onclick=()=>display(1);
 dialog.onkeydown=e=>{if(e.key==='ArrowLeft')display(-1);if(e.key==='ArrowRight')display(1)};
 function add(){
  for(const album of albums.slice(count,count+6)){
   const card=node('button'),cover=node('div'),img=node('img');
   card.className='album';img.loading='lazy';img.src=source(album.photos[0]);img.alt='';
   cover.append(img,node('b',album.photos.length+'장'));
   card.append(cover,node('small',[album.date,album.place].filter(Boolean).join(' · ')),node('strong',album.title),node('p',album.description));
   card.onclick=()=>{selected=album;pos=0;display(0);dialog.showModal()};
   $('#albums').append(card);count++;
  }
  more.hidden=count>=albums.length;
 }
 more.onclick=add;add();
 if(location.hash==='#events')$('#events').scrollIntoView();
}
if(window.parent!==window&&location.search==='?preview'){
 window.addEventListener('message',function receive(e){
  if(e.origin!==location.origin||e.source!==parent||e.data?.type!=='sfc-preview')return;
  window.removeEventListener('message',receive);apply(e.data.content,true);
 });
 parent.postMessage({type:'sfc-ready'},location.origin);
}else{
 fetch('/api/page',{cache:'no-store'}).then(r=>r.json()).then(data=>apply(data.content,false)).catch(err=>console.warn(err,'기본 홈페이지를 표시합니다.'));
}
