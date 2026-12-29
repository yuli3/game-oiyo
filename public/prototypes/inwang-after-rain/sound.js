'use strict'
const $=s=>document.querySelector(s)
function pref(k,v){
 try{
  if(v===undefined)return localStorage.getItem('inwang.'+k)
  localStorage.setItem('inwang.'+k,v)
 }catch{}
}
let muted=pref('mute')==='1',vibOff=pref('vib')==='0',audioCtx,master,wind=0
const samples=new Map()
async function loadSamples(){
 // file: blocks fetch, so package the same recordings for offline play (2026-12-28).
 if(location.protocol==='file:'){
  const script=document.createElement('script')
  script.src='sfx/local.js'
  await new Promise(resolve=>{script.onload=script.onerror=resolve;document.head.append(script)})
 }
 for(const name of 'bgm wind0 wind1 wind2 fog-close perfect reveal miss combo clear fail drone shutter tap era future fantasy silly wormhole'.split(' ')){
  (async()=>{
   const data=window.localAudio?Uint8Array.from(atob(localAudio[name]),c=>c.charCodeAt(0)).buffer:await (await fetch('sfx/'+name+'.mp3')).arrayBuffer()
   samples.set(name,await audioCtx.decodeAudioData(data))
  })().catch(()=>{})
 }
}
function unlock(){
 if(!window.AudioContext)return
 if(!audioCtx){
  audioCtx=new AudioContext()
  const compressor=audioCtx.createDynamicsCompressor()
  compressor.threshold.value=-15;compressor.ratio.value=8;compressor.knee.value=10
  compressor.attack.value=.002;compressor.release.value=.15
  master=audioCtx.createGain();master.gain.value=muted?0:1
  master.connect(compressor).connect(audioCtx.destination)
  loadSamples()
 }
 if(audioCtx.state==='suspended')audioCtx.resume()
}
function play(name,volume=.48){
 if(muted||!samples.has(name))return
 const s=audioCtx.createBufferSource(),g=audioCtx.createGain()
 s.buffer=samples.get(name);g.gain.value=volume;s.connect(g).connect(master);s.start()
}
function tone(f,end,duration,level,attack=.005,delay=0,type='sine'){
 const t=audioCtx.currentTime+delay,o=audioCtx.createOscillator(),g=audioCtx.createGain()
 o.type=type;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(end,t+duration*.55)
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(level,t+attack);g.gain.exponentialRampToValueAtTime(.0001,t+duration)
 o.connect(g).connect(master);o.start(t);o.stop(t+duration)
}
function rhythm(n,stage,combo){
 if(!master||muted)return
 // 곡이 돌면 곡이 장단을 맡고, 박마다 가벼운 딱따기만 얹는다
 if(music){tone(1500,1100,.05,n%4?.02:.035,.002);return}
 tone(n%4?151:185,60,.4,.43)
 tone(310,110,.08,.08)
 if(n%4===0){
  tone(196,195,3.5,.065,.58,0,'triangle')
  if(stage>2||combo>=3)tone(294,296,3.2,.045,.66)
 }
 tone(950+Math.random()*540,2100,.105,.025,.004,.22)
 if(stage>5||combo>=2)tone(235,120,.16,.09,.004,.313)
}
function buzz(ms){if(!vibOff)navigator.vibrate?.(ms)}
function toggles(){
 $('#sound').setAttribute('aria-pressed',!muted)
 $('#vib').setAttribute('aria-pressed',!vibOff)
}
$('#sound').onclick=()=>{
 muted=!muted;pref('mute',+muted);unlock()
 if(master)master.gain.value=muted?0:1
 play('tap');toggles()
}
$('#vib').onclick=()=>{vibOff=!vibOff;pref('vib',+!vibOff);buzz(25);toggles()}
toggles()
// 배경음(2026-12-29): 보관함의 Flow 연주곡 little-parade 을 마디 단위로 반복. 박자 판정도 이 곡의 시계를 따른다.
const MUSIC={offset:1.8605,period:.57697,loopStart:12.246,loopEnd:21.4775,volume:.34}
let music=null,musicT0=0,musicGain=null
function startMusic(){
 if(music||!audioCtx||audioCtx.state!=='running'||!samples.has('bgm'))return
 const s=audioCtx.createBufferSource()
 s.buffer=samples.get('bgm');s.loop=true;s.loopStart=MUSIC.loopStart;s.loopEnd=MUSIC.loopEnd
 musicGain=audioCtx.createGain();musicGain.gain.value=MUSIC.volume
 s.connect(musicGain).connect(master)
 musicT0=audioCtx.currentTime+.05;s.start(musicT0);music=s
}
function musicLevel(v){if(musicGain)musicGain.gain.setTargetAtTime(v*MUSIC.volume,audioCtx.currentTime,.25)}
// 곡이 돌면 곡의 박 시계(출력 지연 보정), 아니면 단계 시계
function beatClock(fallback){
 if(!music||audioCtx.state!=='running')return fallback
 return audioCtx.currentTime-(audioCtx.outputLatency||audioCtx.baseLatency||0)-musicT0-MUSIC.offset
}
