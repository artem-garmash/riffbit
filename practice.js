'use strict';
// Spectral-flux onset detection, using overlapping 512-sample Hann windows.
// A local flux peak must clear an adaptive noise threshold and RMS gate.
class OnsetDetector{
 constructor(sr,sensitivity,minGap,emit){this.sr=sr;this.sensitivity=sensitivity;this.minGap=minGap;this.emit=emit;this.n=512;this.hop=128;this.ring=new Float32Array(this.n);this.win=Float32Array.from({length:this.n},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(this.n-1)));this.re=new Float32Array(this.n);this.im=new Float32Array(this.n);this.prev=new Float32Array(this.n/2);this.rev=new Uint16Array(this.n);for(let i=0;i<this.n;i++){let x=i,r=0;for(let j=0;j<9;j++){r=(r<<1)|(x&1);x>>=1}this.rev[i]=r}this.pos=0;this.samples=0;this.mean=.002;this.dev=.002;this.prevFlux=0;this.candidate=null;this.last=-Infinity;this.levelTime=-Infinity;this.initialized=false;}
 push(data,t){for(let i=0;i<data.length;i++){this.ring[this.pos]=data[i];this.pos=(this.pos+1)%this.n;this.samples++;if(this.samples>=this.n&&(this.samples-this.n)%this.hop===0)this.frame(t+(i+1-this.n/2)/this.sr);}}
 frame(time){let sum=0;for(let i=0;i<this.n;i++){let v=this.ring[(this.pos+i)%this.n];sum+=v*v;this.re[this.rev[i]]=v*this.win[i];this.im[this.rev[i]]=0}let rms=Math.sqrt(sum/this.n);for(let len=2;len<=this.n;len*=2){let ang=-2*Math.PI/len,half=len/2;for(let j=0;j<half;j++){let wr=Math.cos(ang*j),wi=Math.sin(ang*j);for(let i=j;i<this.n;i+=len){let k=i+half,rr=this.re[k]*wr-this.im[k]*wi,ii=this.re[k]*wi+this.im[k]*wr;this.re[k]=this.re[i]-rr;this.im[k]=this.im[i]-ii;this.re[i]+=rr;this.im[i]+=ii}}}let flux=0,bins=0;for(let k=Math.max(1,Math.ceil(80*this.n/this.sr));k<=Math.min(this.n/2-1,Math.floor(6500*this.n/this.sr));k++){let mag=Math.log1p(1500*Math.hypot(this.re[k],this.im[k])/this.n);flux+=Math.max(0,mag-this.prev[k]);this.prev[k]=mag;bins++}flux/=Math.max(1,bins);if(!this.initialized){this.initialized=true;flux=0}let s=this.sensitivity,threshold=Math.max(.006+(10-s)*.002,this.mean+(3.8-.27*s)*this.dev),gate=.00065*Math.pow(1.33,10-s);let candidate=this.candidate;if(candidate&&candidate.flux>=flux&&candidate.flux>this.prevFlux&&candidate.flux>candidate.threshold&&candidate.rms>gate&&candidate.time-this.last>=this.minGap){this.last=candidate.time;this.emit({type:'onset',time:candidate.time,strength:candidate.flux})}this.prevFlux=candidate?candidate.flux:0;this.candidate={flux,threshold,rms,time};let clipped=Math.min(flux,this.mean+3*this.dev+.012),delta=clipped-this.mean;this.mean+=.025*delta;this.dev+=.025*(Math.abs(delta)-this.dev);if(time-this.levelTime>.05){this.levelTime=time;this.emit({type:'level',rms})}}
}
function metrics(times,target,tolerance,subdivision){let intervals=times.slice(1).map((t,i)=>({ms:(t-times[i])*1000,error:((t-times[i])-target)*1000}));let n=intervals.length,ok=intervals.filter(x=>Math.abs(x.error)<=tolerance).length,sorted=intervals.map(x=>x.ms).sort((a,b)=>a-b),mid=n?(sorted[(n-1)>>1]+sorted[n>>1])/2:0;return {intervals,accuracy:n?ok/n*100:null,mae:n?intervals.reduce((a,x)=>a+Math.abs(x.error),0)/n:null,bpm:mid>0?60000/(mid*subdivision):null};}
const $=id=>document.getElementById(id);let state=null;
function validRecord(r){return r&&typeof r.id==='string'&&typeof r.lick==='string'&&r.lick.length<=80&&typeof r.date==='string'&&Number.isFinite(Date.parse(r.date))&&Number.isInteger(r.bpm)&&r.bpm>=30&&r.bpm<=240&&[1,2,3,4,6].includes(r.sub)&&[3,4].includes(r.beats)&&Number.isInteger(r.bars)&&r.bars>=1&&r.bars<=64&&typeof r.complete==='boolean'&&typeof r.clean==='boolean'&&Number.isInteger(r.detected)&&r.detected>=0&&Number.isInteger(r.expected)&&r.expected>=0&&(r.accuracy===null||(Number.isFinite(r.accuracy)&&r.accuracy>=0&&r.accuracy<=100))&&Number.isInteger(r.nextBpm)&&r.nextBpm>=30&&r.nextBpm<=240;}
const subdivisionLabels={1:'Quarter',2:'Eighth',3:'Triplet',4:'Sixteenth',6:'Sextuplet'};
function visualCue(t,beat,mode){let p=t<0?0:t/beat,i=Math.floor(p),f=p-i,position=20+260*(i%2===0?f:1-f);$('ballGroup').classList.toggle('hidden',mode!=='bounce');$('sweepGroup').classList.toggle('hidden',mode!=='sweep');$('visualBall').setAttribute('cx',position);$('visualBall').setAttribute('cy',84-72*4*f*(1-f));$('sweepFill').setAttribute('width',260*f);$('sweepMarker').setAttribute('x',18+260*f); }
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
function dots(n,active){let root=$('dots');if(root.children.length!==n){root.replaceChildren();for(let i=0;i<n;i++){let el=document.createElement('span');el.className='dot';el.textContent=i+1;root.appendChild(el)}}[...root.children].forEach((el,i)=>{el.classList.toggle('first',i===0);el.classList.toggle('active',i===active)})}
function click(ctx,output,when,accent,vol){const oscillator=ctx.createOscillator(),gain=ctx.createGain();oscillator.type='sine';oscillator.frequency.value=accent?1450:1050;gain.gain.setValueAtTime(.0001,when);gain.gain.exponentialRampToValueAtTime(Math.max(.0001,vol*.25),when+.002);gain.gain.exponentialRampToValueAtTime(.0001,when+.065);oscillator.connect(gain);gain.connect(output);oscillator.start(when);oscillator.stop(when+.07)}
async function detectorNode(ctx,source,s,onEvent){let silent=ctx.createGain();silent.gain.value=0;silent.connect(ctx.destination);const minGap=attackGap(s);if(ctx.audioWorklet&&window.AudioWorkletNode){try{await ctx.audioWorklet.addModule('./onset-worklet.js');let node=new AudioWorkletNode(ctx,'riffbit-detector',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],processorOptions:{sensitivity:s.sensitivity,minGap}});s.setGap=gap=>node.port.postMessage(gap);node.port.onmessage=e=>onEvent(e.data);source.connect(node);node.connect(silent);return node}catch(e){console.warn('AudioWorklet unavailable, using local fallback',e)}}let node=ctx.createScriptProcessor(1024,1,1),detector=new OnsetDetector(ctx.sampleRate,s.sensitivity,minGap,onEvent);s.setGap=gap=>detector.minGap=gap;node.onaudioprocess=e=>detector.push(e.inputBuffer.getChannelData(0),e.playbackTime-e.inputBuffer.length/ctx.sampleRate);source.connect(node);node.connect(silent);return node;}
async function start(){if(state)return;const s={};prepareAttempt(s);state=s;lock(true);$('error').textContent='';$('results').classList.add('hidden');$('status').textContent='Requesting microphone…';$('detected').textContent='0 attacks';$('micHint').textContent='Allow microphone access when prompted.';$('progress').style.width='0%';$('playPanel').scrollIntoView({behavior:'smooth',block:'center'});try{if(!navigator.mediaDevices?.getUserMedia)throw Error('Microphone access is unavailable. Open the HTTPS address in Safari or Chrome, rather than a downloaded file or preview.');let Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw Error('Web Audio is not supported in this browser.');s.ctx=new Audio({latencyHint:'interactive'});// Request both APIs directly from the Start gesture (important on mobile Safari).
const resumed=s.ctx.resume();resumed.catch(()=>{});s.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false,channelCount:1}});if(state!==s){s.stream.getTracks().forEach(t=>t.stop());return}let timeoutId;try{await Promise.race([resumed,new Promise((_,reject)=>{timeoutId=setTimeout(()=>reject(Error('Audio engine did not start. Tap Start again and allow microphone access.')),5000)})])}finally{clearTimeout(timeoutId)}if(state!==s)return;let src=s.ctx.createMediaStreamSource(s.stream);s.node=await detectorNode(s.ctx,src,s,m=>{if(state!==s)return;if(m.type==='level'){$('micLevel').style.width=`${Math.min(100,Math.sqrt(m.rms)*280)}%`;return}if(m.type==='onset'&&m.time>=s.start-Math.min(.12,s.step*.35)&&m.time<s.end-Math.min(.10,s.step*.25)){s.times.push(m.time);$('detected').textContent=`${s.times.length} attacks`;}});if(state!==s)return;await s.ctx.resume();if(state!==s)return;s.output=s.ctx.createGain();s.output.connect(s.ctx.destination);s.stream.getAudioTracks().forEach(track=>track.onended=()=>{if(state===s){$('error').textContent='Microphone disconnected.';finish(false)}});beginAttempt(s,.75);}catch(e){if(state!==s)return;$('error').textContent=e.name==='NotAllowedError'?'Microphone permission was denied. Allow access in your browser and try again.':e.message;cleanup(s);$('micHint').textContent='Microphone is off.'}}
function tick(s){if(state!==s)return;let t=s.ctx.currentTime;visualCue(t>=s.end?0:t-s.countStart,s.beat,s.visual);if(t<s.countStart){$('status').textContent='Get ready…';$('counter').textContent='–';$('sessionLabel').textContent='Count-in starts shortly';dots(s.beats,-1)}else if(t<s.start){let b=Math.floor((t-s.countStart)/s.beat);$('status').textContent='Count-in';$('counter').textContent=String(b+1);$('sessionLabel').textContent='Start after the count-in';dots(s.beats,b)}else if(t<s.end){let b=Math.floor((t-s.start)/s.beat);$('status').textContent='Playing · listening';$('counter').textContent=`${Math.floor(b/s.beats)+1} / ${s.bars}`;$('sessionLabel').textContent=`Bar · beat ${b%s.beats+1} of ${s.beats}`;dots(s.beats,b%s.beats);$('progress').style.width=`${clamp((t-s.start)/s.duration*100,0,100)}%`}else{$('progress').style.width='100%';$('status').textContent='Analyzing…';dots(s.beats,-1);if(t>=s.end+.22){finish(true);return}}s.raf=requestAnimationFrame(()=>tick(s))}
function cleanup(s){clearTimeout(s.timer);$("rest").hidden=true;if(state===s)state=null;cancelAnimationFrame(s.raf);if(s.output)try{s.output.disconnect()}catch{}if(s.node)try{s.node.disconnect()}catch{}if(s.stream)s.stream.getTracks().forEach(t=>t.stop());if(s.ctx&&s.ctx.state!=='closed')s.ctx.close().catch(()=>{});lock(false);visualCue(0,s.beat,s.visual);$('micLevel').style.width='0%';dots(s.beats,-1);$('micHint').textContent='Microphone off · ready for another session.'}
function attackGap(s){
 return clamp(s.step*.52,.036,.11)
}
function prepareAttempt(s){
 Object.assign(s,settings())
 s.beat=60/s.bpm
 s.step=s.beat/s.sub
 s.total=s.bars*s.beats
 s.duration=s.total*s.beat
 s.times=[]
 s.start=s.end=Infinity
}
function beginAttempt(s,delay){
 $('activeBpm').textContent=s.bpm
 s.setGap?.(attackGap(s))
 s.countStart=s.ctx.currentTime+delay
 s.start=s.countStart+s.beats*s.beat
 s.end=s.start+s.duration
 for(let i=0;i<s.clicks;i++){
  click(s.ctx,s.output,s.countStart+i*s.beat,i%s.beats===0,s.volume)
 }
 $('detected').textContent='0 attacks'
 $('progress').style.width='0%'
 $('micHint').textContent=s.sound?'Listening for guitar attacks · use headphones':'Listening for guitar attacks · silent metronome'
 tick(s)
}
function finish(complete){
 const s=state
 if(!s)return
 cancelAnimationFrame(s.raf)
 const elapsed=Number.isFinite(s.start)?clamp(s.ctx.currentTime-s.start,0,s.duration):0
 if(!complete){
  cleanup(s)
  if(elapsed>0)renderReport(s,false,elapsed)
  return
 }
 renderReport(s,true,elapsed)
 // Keep the audio graph alive, but exclude all input until the next playing window.
 prepareAttempt(s)
 $('playPanel').hidden=true
 $('rest').hidden=false
 const deadline=performance.now()+4000
 function countdown(){
  if(state!==s)return
  const remaining=Math.ceil((deadline-performance.now())/1000)
  if(remaining>0){
   $('countdown').textContent='Next · '+s.bpm+' BPM · count-in in '+remaining+'s'
   s.timer=setTimeout(countdown,Math.max(1,deadline-performance.now()-(remaining-1)*1000))
   return
  }
  $('rest').hidden=true
  $('results').classList.add('hidden')
  $('playPanel').hidden=false
  beginAttempt(s,.1)
 }
 countdown()
}
$('endLoop').onclick=()=>finish(false)
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&state)finish(false)
})
$('start').onclick=start;$('stopPlay').onclick=()=>finish(false);window.addEventListener('pagehide',()=>{if(state)cleanup(state)});
// Offline capability is only claimed once the worker has installed and activated.
if('serviceWorker' in navigator&&location.protocol!=='file:'){
 const workers=navigator.serviceWorker
 const previous=workers.controller
 workers.addEventListener('controllerchange',()=>{
  if(previous && workers.controller!==previous && !state && !$('home').hidden && !$('preferences').open){
   location.reload()
  }
 })
 workers.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(registration=>{
  const check=()=>registration.update().catch(()=>{})
  window.addEventListener('online',check)
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()})
  return workers.ready
 }).then(()=>{$('offlineStatus').textContent='Offline ready';}).catch(()=>{$('offlineStatus').textContent='Online mode';});
}else{$('offlineStatus').textContent='Offline cache unavailable';}

const key='riffbit-library-v1'
const defaults={lick:'My practice',bpm:100,bars:4,beats:4,sub:1,auto:true,threshold:90,increase:5,ceiling:240}
const uid=()=>Date.now()+'-'+Math.random().toString(36).slice(2)
let exercises=[],runs=[],current=null
const globalFields=['clickMode','visualMode','volume','sensitivity']
function preferences(){
 return Object.fromEntries(globalFields.map(id=>[id,$(id).value]))
}
function save(){
 try{
  localStorage.setItem(key,JSON.stringify({version:2,exercises,history:runs,preferences:preferences()}))
  $('storageStatus').textContent=''
 }catch{
  $('storageStatus').textContent='Changes are in memory only. Export a backup before closing.'
 }
}
function validExercise(x){
 return x && typeof x.id==='string' && x.id && typeof x.lick==='string' && x.lick.trim() && x.lick.length<=80 &&
 Number.isInteger(x.bpm)&&x.bpm>=30&&x.bpm<=240&&Number.isInteger(x.bars)&&x.bars>=1&&x.bars<=64&&
 [3,4].includes(x.beats)&&[1,2,3,4,6].includes(x.sub)&&typeof x.auto==='boolean'&&
 (x.threshold===undefined||(Number.isInteger(x.threshold)&&x.threshold>=1&&x.threshold<=100))&&
 [1,2,5,10].includes(x.increase)&&Number.isInteger(x.ceiling)&&x.ceiling>=30&&x.ceiling<=240
}
function merge(data){
 if(![1,2].includes(data.version)||!Array.isArray(data.history)||!data.history.every(validRecord))throw Error('Invalid progress backup.')
 const known=new Set(runs.map(r=>r.id))
 if(data.version===2){
  if(!Array.isArray(data.exercises)||!data.exercises.every(validExercise))throw Error('Invalid exercises.')
  const ids=new Set(data.exercises.map(x=>x.id))
  if(ids.size!==data.exercises.length||!data.history.every(r=>ids.has(r.exerciseId)))throw Error('Invalid exercise links.')
  for(const x of data.exercises)if(!exercises.some(e=>e.id===x.id))exercises.push({threshold:90,...x})
  for(const id of globalFields){
   const value=data.preferences?.[id]
   if(typeof value==='string' && ($(id).type==='range'||Array.from($(id).options).some(o=>o.value===value)))$(id).value=value
  }
 }
 // Older versions grouped attempts by name, duration and rhythm.
 for(const r of data.history.slice().sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))){
  if(known.has(r.id))continue
  if(data.version===1){
   let x=exercises.find(e=>e.lick===r.lick&&e.bars===r.bars&&e.beats===r.beats&&e.sub===r.sub)
   if(!x){
    x={...defaults,id:uid(),lick:r.lick.trim()||defaults.lick,bars:r.bars,beats:r.beats,sub:r.sub,bpm:r.nextBpm}
    exercises.push(x)
   }
   r.exerciseId=x.id
  }
  known.add(r.id)
  runs.push(r)
 }
 runs.sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))
}
function globalLabels(){
 const n=Number($('sensitivity').value)
 $('sensLabel').textContent='· '+(n>7?'High':n<4?'Low':'Normal')
 $('volumeField').classList.toggle('hidden',$('clickMode').value==='silent')
}
for(const id of globalFields)$(id).oninput=()=>{globalLabels();save()}
$('backup').onclick=()=>{
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([JSON.stringify({version:2,exercises,history:runs,preferences:preferences()})],{type:'application/json'}))
 a.download='riffbit-progress.json'
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
$('restore').onchange=async e=>{
 try{
  const file=e.target.files[0]
  if(!file)return
  merge(JSON.parse(await file.text()))
  save()
  globalLabels()
  renderTiles()
  if(!$('storageStatus').textContent)$('storageStatus').textContent='Backup merged.'
 }catch(err){$('storageStatus').textContent=err.message}
 finally{e.target.value=''}
}
function node(tag,text,cls=''){
 const el=document.createElement(tag)
 el.textContent=text
 el.className=cls
 return el
}
const percent=r=>r.accuracy===null?'—':Math.round(r.accuracy)+'%'
const rhythm=x=>subdivisionLabels[x.sub]+' notes · '+x.bars+(x.bars===1?' bar':' bars')+' × '+x.beats+' beats'
const attempts=x=>runs.filter(r=>r.exerciseId===x.id)
function renderTiles(){
 $('tiles').replaceChildren()
 for(const x of exercises){
  const last=attempts(x)[0]
  const tile=node('button','','card tile')
  tile.append(node('b',x.lick,'name'),node('strong',x.bpm+' BPM'),node('span',' · '+rhythm(x),'hint'))
  tile.append(node('small',last?'Last · '+new Date(last.date).toLocaleDateString()+' · '+last.bpm+' BPM · '+percent(last)+' accuracy'+(last.complete?'':' · partial'):'Ready for your first attempt'))
  tile.onclick=()=>openExercise(x)
  $('tiles').append(tile)
 }
}
// Space attempts within each practice day so repeated tempos remain selectable.
function renderTrend(rows){
 $('trend').hidden=!rows.length
 const days=$('days')
 days.replaceChildren()
 if(!rows.length)return
 const groups=new Map()
 let min=Infinity,max=0
 for(const r of rows.slice().reverse()){
  const day=new Date(r.date).toDateString()
  if(!groups.has(day))groups.set(day,[])
  groups.get(day).push(r)
  min=Math.min(min,r.bpm)
  max=Math.max(max,r.bpm)
 }
 const step=[2,5,10,15,20,25,30,40,50,60].find(n=>Math.ceil(max/n)-Math.floor(min/n)<=4)
 const bottom=Math.max(0,Math.round((min+max)/(2*step)-2)*step)
 const axis=$('axis')
 axis.replaceChildren()
 for(let i=0;i<=4;i++){
  const tick=node('span',bottom+i*step)
  tick.style.top=(4-i)*40+'px'
  axis.append(tick)
 }
 let selected
 function select(dot){
  selected?.setAttribute('aria-pressed','false')
  selected=dot
  dot.setAttribute('aria-pressed','true')
  $('reading').textContent=dot.getAttribute('aria-label')
 }
 const years=new Date(rows[0].date).getFullYear()!==new Date(rows.at(-1).date).getFullYear()
 for(const group of groups.values()){
  const column=node('div','','practiceDay')
  column.style.width=group.length*34+'px'
  const label=new Date(group[0].date).toLocaleDateString(undefined,{month:'short',day:'numeric',year:years?'2-digit':undefined})
  column.append(node('small',label))
  group.forEach((r,i)=>{
   const score=r.accuracy===null?null:Math.round(r.accuracy)
   const tone=score===null?'unknown':score>=90?'high':score>=75?'mid':'low'
   const dot=node('button','','point '+tone)
   const time=new Date(r.date).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'})
   dot.setAttribute('aria-label',[label,time,r.bpm+' BPM',score===null?'Unscored':score+'% accuracy'].join(' · ')+(r.complete?'':' · partial'))
   dot.setAttribute('aria-pressed','false')
   dot.style.left=(i+.5)*100/group.length+'%'
   dot.style.top=160-(r.bpm-bottom)*40/step+'px'
   dot.onclick=()=>select(dot)
   column.append(dot)
   if(r===rows[0])select(dot)
  })
  days.append(column)
 }
 requestAnimationFrame(()=>{
  $('plotScroll').scrollLeft=days.scrollWidth
 })
}
function renderHistory(){
 const rows=attempts(current)
 renderTrend(rows)
 const best=rows.reduce((b,r)=>r.clean?Math.max(b,r.bpm):b,0)
 $('best').textContent=rows.length?rows.length+(rows.length===1?' attempt':' attempts')+(best?' · Best clean tempo '+best+' BPM':''):'Your attempts will appear here after you play.'
 const root=$('historyRows')
 root.replaceChildren()
 let day,table
 for(const r of rows){
  const date=new Date(r.date)
  if(day!==date.toDateString()){
   day=date.toDateString()
   const group=node('details','')
   group.open=!root.children.length
   group.append(node('summary',day===new Date().toDateString()?'Today':date.toLocaleDateString(undefined,{dateStyle:'medium'})))
   table=node('table','')
   const header=table.createTHead().insertRow()
   for(const label of ['Time','BPM','Accuracy','Avg error'])header.append(node('th',label))
   group.append(table)
   root.append(group)
  }
  const row=(table.tBodies[0]||table.createTBody()).insertRow()
  for(const value of [date.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})+(r.complete?'':' · partial'),r.bpm,percent(r),Number.isFinite(r.errorMs)?r.errorMs.toFixed(1)+' ms':'—'])row.insertCell().textContent=value
  if(r.clean)row.className='good'
 }
}
function show(id){
 for(const view of ['home','editor','detail'])$(view).hidden=view!==id
 $('preferences').open=false
 window.scrollTo(0,0)
}
function home(){
 current=null
 renderTiles()
 show('home')
}
function overview(){
 $('title').textContent=current.lick
 $('tempoDisplay').textContent=current.bpm
 $('summary').textContent=rhythm(current)+' · '+(60/current.bpm*current.bars*current.beats).toFixed(1)+' s'
}
function openExercise(x){
 current=x
 $('results').classList.add('hidden')
 $('error').textContent=''
 $('start').textContent='Start practice'
 overview()
 renderHistory()
 show('detail')
}
const fields={threshold:'threshold',lick:'lick',bpm:'bpm',bars:'bars',meter:'beats',subdivision:'sub',step:'increase',ceiling:'ceiling'}
function edit(){
 const x=current||{...defaults,lick:''}
 $('editorTitle').textContent=current?'Edit exercise':'New exercise'
 for(const [id,k] of Object.entries(fields))$(id).value=x[k]
 $('auto').checked=x.auto
 show('editor')
 $('lick').focus()
}
$('add').onclick=$('edit').onclick=edit
$('back').onclick=home
$('cancel').onclick=()=>current?openExercise(current):home()
$('editor').onsubmit=e=>{
 e.preventDefault()
 const x=current||{id:uid()}
 for(const [id,k] of Object.entries(fields))x[k]=id==='lick'?$(id).value.trim():Number($(id).value)
 x.auto=$('auto').checked
 if(!current)exercises.push(x)
 save()
 openExercise(x)
}
function settings(){
 const mode=$('clickMode').value
 return {...current,sensitivity:Number($('sensitivity').value),volume:Number($('volume').value)/100,
 visual:$('visualMode').value,sound:mode==='sound',clicks:mode==='silent'?0:current.beats*(mode==='sound'?1+current.bars:1)}
}
function lock(active){
 if(!active)requestAnimationFrame(()=>{$('plotScroll').scrollLeft=$('days').scrollWidth})
 for(const id of ['overview','navigation','historyPanel'])$(id).hidden=active
 $('playPanel').hidden=!active
 $('stopPlay').classList.toggle('hidden',!active)
 if(active){
  $('activeBpm').textContent=current.bpm
  $('sessionLabel').textContent=current.lick
 }
}
function renderReport(s,complete,elapsed){
 const m=metrics(s.times,s.step,Math.max(20,s.step*1000*.08),s.sub)
 const expected=complete?s.total*s.sub:Math.min(s.total*s.sub,Math.ceil(elapsed/s.step))
 const clean=complete&&m.accuracy!==null&&m.accuracy>=s.threshold&&s.times.length===expected
 const nextBpm=clean&&s.auto?Math.max(s.bpm,Math.min(s.ceiling,s.bpm+s.increase)):s.bpm
 const r={id:uid(),exerciseId:s.id,date:new Date().toISOString(),lick:s.lick,bpm:s.bpm,sub:s.sub,beats:s.beats,bars:s.bars,complete,clean,accuracy:m.accuracy,errorMs:m.mae,detected:s.times.length,expected,nextBpm}
 runs.unshift(r)
 current.bpm=nextBpm
 save()
 overview()
 renderHistory()
 $('start').textContent='Practice again'
 $('results').classList.remove('hidden')
 $('reportTag').textContent=s.bpm+' BPM'+(complete?'':' · partial')
 $('accuracy').textContent=percent(r)
 $('avgError').textContent=m.mae===null?'—':m.mae.toFixed(1)+' ms'
 $('playedBpm').textContent=m.bpm===null?'—':m.bpm.toFixed(1)
 $('noteCount').textContent=r.detected+' / '+expected
 $('advice').textContent=m.accuracy===null?'Need at least two notes to measure timing. Check microphone sensitivity.':r.detected!==expected?'Missed or extra notes can affect accuracy.':''
 $('nextTempo').textContent=nextBpm>s.bpm?'Clean run! Next up · '+nextBpm+' BPM':clean?'Clean run!':''
 window.scrollTo(0,0)
}
try{
 const stored=localStorage.getItem(key)
 merge(stored?JSON.parse(stored):{version:1,history:JSON.parse(localStorage.getItem('riffbit-practice-v2')||'[]').filter(validRecord)})
}catch{$('storageStatus').textContent='Could not load saved exercises.'}
if(!exercises.length)exercises.push({...defaults,id:uid()})
globalLabels()
home()
