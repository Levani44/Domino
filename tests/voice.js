// Four browsers with artificial microphones at one table: who is heard, when, and what happens after a reload. Needs `node tests/dev.js`. `node tests/voice.js [folder for pictures]`
const {chromium}=require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'),A=require('assert');
(async()=>{const b=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--disable-features=WebRtcHideLocalIpsWithMdns']}),errs=[],U='http://localhost:8124/',P=(process.argv[2]||require('os').tmpdir())+'/';
const phone=async(url,n)=>{const c=await b.newContext({viewport:{width:390,height:780},hasTouch:true}),p=await c.newPage();p.on('pageerror',e=>errs.push(n+': '+e));p.on('console',m=>m.type()==='error'&&!/ERR_FAILED/.test(m.text())&&errs.push(n+': '+m.text()));await p.route(/googleapis/,r=>r.abort());
 await p.addInitScript(()=>{const R=RTCPeerConnection;window.pcs=[];window.RTCPeerConnection=function(c){const x=new R(c);pcs.push(x);return x};const g=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);window.asked=0;navigator.mediaDevices.getUserMedia=x=>{asked++;return g(x)}});await p.goto(url);return p};
const host=await phone(U,'0');await host.click('#bMenu');await host.click('#bNet');await host.click('[data-n=create]');await host.waitForSelector('#nLink');const link=await host.inputValue('#nLink'),ps=[host];
for(let i=0;i<4;i++){const p=i?await phone(link,''+i):host;await p.waitForSelector('#nName');await p.fill('#nName','ხმა'+i);await p.click(`[data-n=sit][data-s="${i}"]`);await p.waitForSelector('.sit.me');if(i)ps.push(p)}
await host.click('[data-n=start]:not([disabled])');for(const p of ps)await p.waitForSelector('#voice',{state:'visible'});await host.waitForTimeout(2500);
for(const p of ps)A.deepEqual(await p.evaluate(()=>[pcs.length,asked]),[0,0]); // nothing before a microphone is turned on
const heard=p=>p.evaluate(async()=>{let e=0;for(const x of pcs)if(x.connectionState!=='closed')(await x.getStats()).forEach(r=>{if(r.type==='inbound-rtp'&&r.kind==='audio')e+=r.totalAudioEnergy||0});return e});
const gain=async ms=>{const a=await Promise.all(ps.map(heard));await host.waitForTimeout(ms);return(await Promise.all(ps.map(heard))).map((x,i)=>x-a[i])};
const talks=p=>p.evaluate(()=>[1,2,3].filter(k=>document.getElementById('seat'+k).classList.contains('talks')));
const at=async p=>{const r=await(await p.$('#vTalk')).boundingBox();await p.mouse.move(r.x+20,r.y+20)};
const until=async(f,what,ms=12000)=>{const t=Date.now();for(;;){const v=await f();if(v)return Date.now()-t;if(Date.now()-t>ms)throw Error('never: '+what);await host.waitForTimeout(100)}};
// held: the other three hear it, released: silence
await at(ps[1]);await ps[1].mouse.down();console.log('first word after ms',await until(async()=>(await talks(ps[0]))[0]===1&&(await talks(ps[2]))[0]===3&&(await talks(ps[3]))[0]===2,'talk marks'));
let g=await gain(2000);console.log('held',g.map(x=>x.toFixed(4)));A(g[0]>1e-5&&g[2]>1e-5&&g[3]>1e-5&&g[1]===0);await ps[0].screenshot({path:P+'voice-hear.png'});await ps[1].screenshot({path:P+'voice-talk.png'});
await ps[1].mouse.up();await until(async()=>!(await talks(ps[0])).length,'marks go');await host.waitForTimeout(700);g=await gain(1500);console.log('released',g);A(g.every(x=>x<1e-6));
// everybody at once with the switch
for(const p of ps){await p.click('#vOpen');A.equal(await p.getAttribute('#vOpen','aria-checked'),'true')}
await until(async()=>(await Promise.all(ps.map(talks))).every(x=>x.length===3),'all three marked everywhere');g=await gain(2000);console.log('all open',g.map(x=>x.toFixed(4)));A(g.every(x=>x>1e-5));await ps[2].screenshot({path:P+'voice-all.png'});
// a reload: connected again without pressing anything, and its own microphone is off
await ps[2].reload();await ps[2].waitForSelector('#voice',{state:'visible'});console.log('back after reload ms',await until(async()=>(await talks(ps[2])).length===3,'reload',25000));A.equal(await ps[2].getAttribute('#vOpen','aria-checked'),'false');A.equal(await ps[2].evaluate(()=>asked),0);g=await gain(1500);A(g[2]>1e-5);
// the game goes on meanwhile, and a player who leaves is cut off
for(const p of ps)A.equal(await p.isVisible('#hand button'),true);await ps[3].click('#bMenu');await ps[3].click('#bNet');await ps[3].click('[data-n=quit]');await until(async()=>(await ps[0].evaluate(()=>Voice.state().length))===2,'left');
await ps[0].click('#vOpen');await until(async()=>(await talks(ps[1])).length===0,'off');
A.deepEqual(errs,[]);console.log('voice ok');await b.close()})().catch(e=>{console.error(e);process.exit(1)});
