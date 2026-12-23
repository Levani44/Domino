// Four phones play one hand in real browsers against `node tests/dev.js`, then the names and standings are used. `node tests/four.js [folder for pictures]`
const {chromium}=require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright'),A=require('assert');
(async()=>{const b=await chromium.launch(),errs=[],U='http://localhost:8124/',P=(process.argv[2]||require('os').tmpdir())+'/',menu=async(p,id)=>{if(!await p.isVisible('#'+id)){const m=await p.$('[data-menu],#bMenu');await m.click()}await p.click('#'+id)};const leaks=[];
const phone=async(url,n)=>{const c=await b.newContext({viewport:{width:390,height:780}}),p=await c.newPage();p.on('pageerror',e=>errs.push(n+': '+e));await p.route(/googleapis/,r=>r.abort());
 p.on('response',async r=>{if(!r.url().endsWith('/api'))return;try{const v=await r.json();if(!v.g)return;const o=v.g.hand.over;v.g.hand.hands.forEach((x,s)=>{if(s!==v.me&&x.some(Boolean)&&!(o&&/out|blocked/.test(o.kind)))leaks.push(n+' sees '+s)});if(v.g.hand.deal)leaks.push(n+' deal')}catch(e){}});
 await p.goto(url);return p};
const host=await phone(U,'host');await menu(host,'bNet');await host.click('[data-n=create]');await host.waitForSelector('#nLink');const link=await host.inputValue('#nLink');console.log(link);
await host.fill('#nName','ლევანი');await host.click('[data-n=sit][data-s="0"]');await host.waitForSelector('.sit.me');
const ps=[host];for(const[i,n]of[[1,'გია'],[2,'ნუკრი'],[3,'ზაზა']]){const p=await phone(link,n);await p.waitForSelector('#nName');await p.fill('#nName',n);await p.click(`[data-n=sit][data-s="${i}"]`);await p.waitForSelector('.sit.me');ps.push(p)}
await host.waitForSelector('[data-n=start]:not([disabled])');await host.screenshot({path:P+'net-lobby.png'});await host.click('[data-n=start]');
for(const p of ps)await p.waitForSelector('#dNet',{state:'hidden'});
let steps=0,shot=0,t0=Date.now();
while(Date.now()-t0<70000){let over=0,did=0;for(const p of ps){const r=await p.evaluate(()=>{const $=x=>document.querySelector(x);if(!$('#over').hidden)return'over';const m=$('#msg').textContent;if(/იგზავნება|ფიქრობს/.test(m))return'wait';
  if($('.gh')){$('.gh').dispatchEvent(new MouseEvent('click',{bubbles:true}));return'act'}if($('#bPass').className==='need'){$('#bPass').click();return'act'}
  for(let k=0;k<$('#hand').children.length;k++){$('#hand').children[k].click();if($('.gh')||/იგზავნება/.test($('#msg').textContent))return'act'}return'wait'});
  if(r==='over')over++;if(r==='act'){did++;steps++}}
 if(steps>14&&!shot){shot=1;await ps[1].waitForTimeout(900);await ps[1].screenshot({path:P+'net-play.png'})}
 if(over===4)break;await host.waitForTimeout(120)}
for(const p of ps)await p.waitForSelector('#abacus:not(.busy)');await host.waitForTimeout(900);console.log('steps',steps,'ms',Date.now()-t0);for(const p of ps)A(await p.isVisible('.card'));
const sc=await Promise.all(ps.map(p=>p.textContent('#sc0 b')));console.log('scores seen',sc);A(new Set(sc).size===1);await ps[2].screenshot({path:P+'net-over.png'});
// reload keeps the seat; next hand reaches everybody
await ps[3].reload();await ps[3].waitForSelector('.card');await ps[3].click('[data-next]');for(const p of ps)await p.waitForSelector('#over',{state:'hidden'});
// a mark from a neighbour is stored with all four hands; a player leaves -> the brain takes over
await menu(ps[1],'bFlag');await ps[1].fill('#fNote','ტესტი');await ps[1].click('#fSave');await ps[1].waitForTimeout(500);
const log=await (await host.request.get(U+'test/log')).json();A(log.some(x=>x.kind==='flag'&&x.data.note==='ტესტი'&&x.data.deal.length===4));A(log.some(x=>x.kind==='hand'));
// practice modes are out of reach in a real game, whatever is pressed
for(const id of['mSolo','mAll','bOpen','bNew','bUndo'])A.equal(await ps[1].isVisible('#'+id),false,id);
const hidden=()=>ps[1].evaluate(()=>[1,2,3].map(k=>document.querySelectorAll('#seat'+k+' circle').length).join());A.equal(await hidden(),'0,0,0');
await ps[1].evaluate(()=>['mSolo','mAll','bOpen','bNew','bUndo'].forEach(i=>document.getElementById(i).click()));A.equal(await hidden(),'0,0,0');A.equal(await ps[1].evaluate(()=>document.body.classList.contains('all')),false);
// name kept, standings open, only the owner resets
await menu(ps[1],'bName');await ps[1].waitForSelector('#pName');A.equal(await ps[1].inputValue('#pName'),'გია');await ps[1].fill('#pName','ნუკრი');await ps[1].click('[data-p=save]');await ps[1].waitForFunction(()=>/უკვე/.test(document.querySelector('#pErr').textContent));await ps[1].screenshot({path:P+'name.png'});await ps[1].click('[data-p=close]');
await menu(ps[1],'bLeague');await ps[1].waitForSelector('#lSeason');await ps[1].click('#dLeague .x');
const key='c'.repeat(32),h=require('crypto').createHash('sha256').update(key).digest('hex');await host.request.post(U+'test/link',{data:JSON.stringify({hash:h,player:null,admin:true,expires_at:new Date(Date.now()+1e6).toISOString()})});
await host.goto(U+'#k='+key);await host.waitForSelector('[data-p=redeem]');await host.click('[data-p=redeem]');await host.waitForFunction(()=>/მართვა/.test(document.querySelector('#pBody').textContent));await host.click('[data-p=players]');for(const n of['ნუგზარი','ბადრი']){await host.fill('#aNew',n);await host.click('[data-a=add]');await host.waitForSelector(`#aBody .game:has-text("${n}")`)}
await host.click('#aBody .game:has-text("ბადრი") [data-a=edit]');await host.fill('#aEdit','ბადრიკო');await host.press('#aEdit','Enter');await host.waitForSelector('#aBody .game:has-text("ბადრიკო")');
await host.fill('#aNew','ზედმეტი');await host.press('#aNew','Enter');const x='#aBody .game:has-text("ზედმეტი") [data-a=drop]';await host.click(x);await host.click(x);await host.waitForSelector(x,{state:'detached'});
for(const t of['players','rooms','games','rules','season','flags']){await host.click(`[data-tab=${t}]`);await host.waitForTimeout(400);A.equal(await host.textContent('#aErr'),'');await host.screenshot({path:P+'adm-'+t+'.png'})}
await host.click('[data-tab=rooms]');await host.waitForSelector('#aBody .game');await host.click('[data-tab=flags]');await host.waitForSelector('#aBody .game:has-text("ტესტი")');await host.click('[data-tab=rules]');await host.selectOption('#a-fiveRule',{index:1});await host.waitForTimeout(500);await host.click('[data-tab=players]');await host.click('[data-tab=rules]');A.equal(await host.inputValue('#a-fiveRule'),'1');await host.selectOption('#a-fiveRule',{index:0});await host.waitForTimeout(400);await host.click('#dAdmin .x');
// nobody else sees the page
await ps[1].click('#bMenu');A.equal(await ps[1].isVisible('#bAdmin'),false);await ps[1].keyboard.press('Escape');
// a new phone picks from the list, in the menu and at a table
const n1=await phone(U,'n1');await menu(n1,'bName');await n1.click('[data-p=pick]:has-text("ნუგზარი")');await n1.waitForSelector('#dName',{state:'hidden'});await menu(n1,'bName');await n1.waitForSelector('#pName');A.equal(await n1.inputValue('#pName'),'ნუგზარი');await n1.screenshot({path:P+'mine.png'});
const n2=await phone(U,'n2');await menu(n2,'bNet');await n2.click('[data-n=create]');await n2.waitForSelector('[data-n=pick]');await n2.screenshot({path:P+'pick.png'});A.equal(await n2.locator('[data-n=pick]').count(),1);await n2.click('[data-n=pick]');await n2.waitForFunction(()=>document.querySelector('#nName').value==='ბადრიკო');await n2.click('[data-n=sit][data-s="1"]');await n2.waitForSelector('.sit.me:has-text("ბადრიკო")');
await host.goto('about:blank');await host.goto(link);await host.waitForSelector('#hand button');
// stranger: cannot act, sees nothing hidden
const st=await phone(link,'stranger');await st.waitForSelector('#hand button');A.equal(await st.evaluate(()=>[...document.querySelectorAll('#hand button')].every(b=>b.getAttribute('aria-label')==='დახურული ქვა')),true);
await menu(ps[2],'bNet');await ps[2].click('[data-n=quit]');await host.waitForFunction(()=>document.querySelector('#seat2').textContent.includes('ტვინი'));
A.deepEqual(leaks,[]);console.log('four phones ok',errs);await b.close()})().catch(e=>{console.error(e);process.exit(1)});
