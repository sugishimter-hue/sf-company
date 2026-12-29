// The existing HTML remains the fallback and the source of field defaults.
export const groups=[
 ['첫 화면',[
  ['lead','제목 첫 줄',null,32,'안전에는 타협 없이,'],
  ['second','제목 둘째 줄',null,32,'신뢰에는'],
  ['accent','강조 문구',null,24,'한결같이.'],
  ['intro','소개 문구','.hero .wrap p',300],
  ['action','상담 버튼','.hero .actions a',22],
  ['more','사업영역 버튼','.hero .actions a:last-child',22],
  ['stat2','운영 특징','.stat:nth-child(2) b',30],
  ['stat2desc','운영 설명','.stat:nth-child(2) span',50],
  ['stat3','활동 지역','.stat:nth-child(3) b',30],
  ['stat3desc','지역 설명','.stat:nth-child(3) span',50]
 ]],
 ['회사소개',[
  ['aboutTitle','제목','#about h2',70],
  ['bio','회사 소개글','#about p',800],
  ['ceo','대표이사',null,24,'김영수'],
  ['founded','설립 안내',null,50,'2026년 3월 17일 설립'],
  ...Array.from({length:4},(_,i)=>['tag'+i,'핵심 가치 '+(i+1),'#about .tag:nth-of-type('+(i+1)+')',20])
 ]],
 ['사업영역',[
  ['services','제목','#services h2',70],
  ['serviceIntro','안내 문구','#services .sectionhead p',300],
  ...Array.from({length:7},(_,i)=>[['service'+i,(i+1)+'. 서비스명','.service:nth-child('+(i+1)+') h3',36],['description'+i,'서비스 설명','.service:nth-child('+(i+1)+') p',250]]).flat()
 ]],
 ['운영체계',[
  ['system','제목','#system h2',70],['process','안내 문구','#system .sectionhead p',300],
  ...Array.from({length:4},(_,i)=>[['step'+i,(i+1)+'단계 제목','.step:nth-child('+(i+1)+') h3',36],['detail'+i,'단계 설명','.step:nth-child('+(i+1)+') p',200]]).flat()
 ]],
 ['사업 경험',[
  ['projects','제목','#projects h2',70],['past','안내 문구','#projects .sectionhead p',250],
  ...Array.from({length:9},(_,i)=>['project'+i,'현장 '+(i+1),'.project:nth-child('+(i+1)+') h3',70]),
  ['note','실적 안내','#projects .note',250],['gallery','사진첩 제목','#events h2',50]
 ]],
 ['상담·연락처',[
  ['contact','제목','#contact h2',80],['contactText','상담 안내','#contact .split p',240],
  ['address','본사 주소','.details dd:nth-of-type(2)',120],
  ['phone','대표전화','.details dd:nth-of-type(3)',20],['fax','팩스','.details dd:nth-of-type(4)',20],
  ['license','허가번호','.details dd:nth-of-type(5)',28],
  ['inquiry','요청서 안내','#inquiry p',180],
  ['footer','하단 회사 설명',null,140,'경호 · 경비 · 혼잡교통유도 · 행사기획 · 건물종합관리 전문기업']
 ]]
];
export const schema=groups.flatMap(g=>g[1]);
export function defaults(doc){
 return Object.fromEntries(schema.map(([key,,sel,,initial])=>[key,initial??[...doc.querySelector(sel).childNodes].map(n=>n.nodeName==='BR'?'\n':n.textContent).join('')]));
}
export const validPath=s=>/^events\/[a-f0-9-]{36}\.jpg$/.test(s);
