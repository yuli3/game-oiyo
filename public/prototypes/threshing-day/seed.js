'use strict'
// 같은 판 도전: ?seed= 로 단계 구성(이벤트·목표·풍년 박자)을 똑같이 재현한다.
const SEED=(()=>{const q=new URLSearchParams(location.search).get('seed');const n=parseInt(q,10);return Number.isFinite(n)&&n>0?n%1000000:100000+Math.floor(Math.random()*900000)})()
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function stageRng(n){return mulberry32(SEED*131+n*7919)}
