// real recordings (Mixkit) + our own rendered drone and drums; everything decodes after the first tap
export class Sound{
  constructor(files,muted){this.files=files;this.b={};this.on=!muted;this.last={};this.log=null}
  async start(){if(this.x){this.x.resume();return}const x=this.x=new (window.AudioContext||window.webkitAudioContext)();this.g=x.createGain();this.g.gain.value=this.on?.9:0;const c=x.createDynamicsCompressor();c.threshold.value=-14;c.ratio.value=5;this.g.connect(c).connect(x.destination)
    await Promise.all(Object.entries(this.files).map(async([k,f])=>{try{this.b[k]=await x.decodeAudioData(await f())}catch{}}));this.loop('amb',.5);this.loop('fire',.16);if(this.want)this.war(this.want)}
  loop(k,v){if(!this.b[k])return;const s=this.x.createBufferSource(),g=this.x.createGain();s.buffer=this.b[k];s.loop=true;g.gain.value=v;s.connect(g).connect(this.g);s.start();return g}
  war(v){this.want=v;if(!this.x)return;if(!this.w)this.w=this.loop('war',0);this.w&&this.w.gain.setTargetAtTime(v*.42,this.x.currentTime,v?1.2:.8)}
  play(k,v=1,r=1,pan=0,at=0){if(this.log)this.log.push([k,v,r]);if(!this.x||!this.b[k])return;const t=this.x.currentTime;if(t-(this.last[k]||-1)<.035)return;this.last[k]=t;const s=this.x.createBufferSource(),g=this.x.createGain(),p=this.x.createStereoPanner?.();s.buffer=this.b[k];s.playbackRate.value=r*(.95+Math.random()*.1);g.gain.value=v;s.connect(g);if(p){p.pan.value=Math.max(-.7,Math.min(.7,pan));g.connect(p).connect(this.g)}else g.connect(this.g);s.start(t+at)}
  mute(m){this.on=!m;if(this.g)this.g.gain.setTargetAtTime(m?0:.9,this.x.currentTime,.05)}
  react(e){const p=(e.x||0)/12
    switch(e.k){
      case'swing':this.play(['sw1','sw2','sw3'][e.c],.42,[1.05,.98,.82][e.c]);break
      case'hit':if(e.kind==='trail')break;if(e.boss)this.play(e.big?'hit3':e.crit?'hit2':'hit1',e.big?.75:.5,e.big?.86:1,p);else{this.play('flesh',.5,1.05,p);if(e.big)this.play('hit2',.45,.95,p)}break
      case'dash':this.play('dash',.4,1.15);break
      case'dodge':case'cover':this.play('heal',.3,1.5);break
      case'hurt':this.play('hurt',.8,.85);this.play('hit2',.35,.7);break
      case'heal':this.play('heal',.45);break
      case'rise':this.play('growl',.16,1.35,p);break
      case'wind':this.play('growl',.22,1.6,p);break
      case'kill':this.play('die',.26,1.2,p);break
      case'slam':this.play('slam',.95,.92,p);break
      case'sweep':this.play('sw3',.8,.55,p);break
      case'toll':this.play('toll',.95,.82,p);break
      case'charge':this.play('growl',.6,.55,p);break
      case'wall':case'pillar':this.play('pillar',e.hp?.35:.75,e.hp?1.2:.9,p);break
      case'break':this.play('boom',.8);this.play('toll',.5,1.35);break
      case'light':this.play('light',.6,1,p);break
      case'snuffed':this.play('snuff',.6,.8,p);break
      case'flareBurst':this.play('flare',.9);break
      case'roar':case'phase':this.play('roar',e.k==='roar'?.7:.0,.72);break
      case'gate':this.play('boom',.7,.8);break
      case'won':this.play('boom',1,.8);this.play('toll',.8,.6);break
      case'lost':this.play('toll',.7,.5);break
    }}
}
