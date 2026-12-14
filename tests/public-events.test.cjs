const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../js/public-events.js'),'utf8');
class Element{
 constructor(tag){this.tagName=tag;this.children=[];this.attributes={};this.style={};this.className='';this.textContent='';this.classList={add:()=>{}};this.listeners={};this.valid=true;}
 appendChild(child){this.children.push(child);return child;}
 replaceChildren(...children){this.children=children;}
 setAttribute(key,value){this.attributes[key]=value;}
 addEventListener(name,handler){this.listeners[name]=handler;}
 checkValidity(){return this.valid;}
 reportValidity(){this.reported=true;}
 focus(){this.focused=true;}
 set innerHTML(value){throw new Error(`HTML interpolation is forbidden: ${value}`);}
}
function moduleApi(fetcher=()=>{throw new Error('Unexpected fetch');}){
 const window={document:{createElement:tag=>new Element(tag)},fetch:fetcher,FormData:class {constructor(form){this.form=form;}}};
 vm.runInNewContext(source,{window,URL,AbortSignal,Intl,Date,console});return window.MockingbirdPublicEvents;
}
const event=(patch={})=>({id:'one',title:'Music',event_type:'live_music',starts_at:new Date(Date.now()+3600000).toISOString(),ends_at:new Date(Date.now()+7200000).toISOString(),...patch});
const feed=events=>({schema_version:1,generated_at:new Date().toISOString(),events});
const response=data=>({ok:true,json:async()=>data});
const plain=x=>JSON.parse(JSON.stringify(x));
test('only explicitly disabled configuration uses the legacy calendar',async()=>{
 const api=moduleApi();let calls=0;
 assert.equal(await api.createLoader(async()=>{calls++;return response({enabled:false});})(x=>x),null);assert.equal(calls,1);
 const failure=await api.createLoader(async()=>{throw new Error('offline');})(x=>x);
 assert.equal(failure.source,'command-center');assert.equal(failure.unavailable,true);
});
test('enabled feed loads without credentials; a valid empty feed remains authoritative',async()=>{
 const api=moduleApi(),requests=[];
 const load=api.createLoader(async(url,options)=>{
  requests.push({url,options});return response(requests.length===1?{enabled:true,events_endpoint:'https://example.supabase.co/functions/v1/mockingbird-public-content'}:feed([]));
 });
 const result=await load(p=>'/repo'+p);
 assert.deepEqual(plain(result.events),[]);assert.equal(result.unavailable,undefined);assert.equal(result.source,'command-center');
 assert.equal(requests[0].url,'/repo/data/public-content.json');assert.equal(requests[1].options.credentials,'omit');assert.equal(requests[1].options.cache,'no-store');
});
test('enabled API failures cannot resurrect static events',async()=>{
 const api=moduleApi();let calls=0;
 const result=await api.createLoader(async()=>++calls===1?response({enabled:true,events_endpoint:'https://example.supabase.co/functions/v1/mockingbird-public-content'}):{ok:false})(x=>x);
 assert.equal(result.unavailable,true);assert.deepEqual(plain(result.events),[]);assert.equal(calls,2);
});
test('normalizer rejects stale/malformed feeds, filters completed events, and preserves ongoing events',()=>{
 const api=moduleApi();assert.throws(()=>api.normalizeFeed({schema_version:1,generated_at:'2020-01-01',events:[]}));
 assert.throws(()=>api.normalizeFeed(feed([event({ends_at:'invalid'})])));
 const result=api.normalizeFeed(feed([event({id:'past',starts_at:new Date(Date.now()-7200000).toISOString(),ends_at:new Date(Date.now()-3600000).toISOString()}),event({id:'ongoing',starts_at:new Date(Date.now()-3600000).toISOString()})]));
 assert.deepEqual(plain(result.events.map(x=>x.id)),['ongoing']);
});
test('customer cards render text safely on both surfaces and discard unsafe URLs/private fields',()=>{
 const api=moduleApi();const result=api.normalizeFeed(feed([event({title:'<img src=x onerror=alert(1)>',description:'<script>private attack</script>',image_url:'javascript:alert(1)',reservation_url:'https://example.test/tickets',reservation_required:true,internal_notes:'SECRET'})]));
 assert.equal(result.events[0].image_url,'');assert.equal(result.events[0].internal_notes,undefined);
 for(const preview of [false,true]){
  const container=new Element('div');api.render(result,container,preview);assert.equal(container.children.length,1);
  const body=container.children[0].children.find(x=>x.className==='home-event-details'||x.className==='event-content');assert.equal(body.children.find(x=>x.tagName==='h3').textContent,'<img src=x onerror=alert(1)>');
  const link=body.children.find(x=>x.tagName==='a');assert.equal(link.href,'https://example.test/tickets');assert.equal(link.rel,'noopener noreferrer');
 }
});
test('Eastern event times handle DST regardless of visitor timezone',()=>{
 const api=moduleApi();assert.match(api.when(event({starts_at:'2026-01-10T23:00:00Z',ends_at:'2026-01-11T02:00:00Z'})),/6:00 PM.*9:00 PM Eastern/);
 assert.match(api.when(event({starts_at:'2026-07-10T22:00:00Z',ends_at:'2026-07-11T01:00:00Z'})),/6:00 PM.*9:00 PM Eastern/);
});
test('unavailable and empty calendars display distinct accessible messages',()=>{
 const api=moduleApi();const container=new Element('div');
 api.render({unavailable:true,events:[]},container);assert.match(container.children[0].textContent,/temporarily unavailable/);assert.equal(container.children[0].attributes.role,'status');
 api.render({events:[]},container);assert.match(container.children[0].textContent,/New events/);
});

const registration=(patch={})=>event({registration_mode:'formspree',formspree_url:'https://formspree.io/f/xbddjoek',reservation_url:'https://link.clover.com/urlshortener/gV76BJ',recording_consent_required:true,...patch});
const descendants=element=>[element,...element.children.flatMap(descendants)];
test('registration refuses unsafe submission endpoints and malformed dates',()=>{
 const api=moduleApi();
 for(const url of ['https://evil.test/f/xbddjoek','https://formspree.io.evil.test/f/x','https://formspree.io/f/x?redirect=evil','http://formspree.io/f/x'])assert.throws(()=>api.normalizeFeed(feed([registration({formspree_url:url})])));
 assert.throws(()=>api.normalizeFeed(feed([registration({registration_deadline:'2026-02-30'})])));
 assert.throws(()=>api.normalizeFeed(feed([registration({registration_mode:'unknown'})])));
});
test('deadline stays open through the full Eastern date, including DST',()=>{
 const api=moduleApi();const ev=registration({registration_deadline:'2026-10-11'});
 assert.equal(api.registrationClosed(ev,Date.parse('2026-10-12T03:59:59Z')),false);
 assert.equal(api.registrationClosed(ev,Date.parse('2026-10-12T04:00:00Z')),true);
 assert.equal(api.registrationClosed(registration({registration_deadline:'2026-12-01'}),Date.parse('2026-12-02T04:59:59Z')),false);
});
test('cards require form submission before payment; homepage routes to the event form',()=>{
 const api=moduleApi(),data=api.normalizeFeed(feed([registration()]));
 const full=new Element('div');api.render(data,full);
 const elements=descendants(full);assert.equal(elements.filter(x=>x.tagName==='a').length,0);
 assert.equal(elements.filter(x=>x.name==='recording_consent').length,2);
 const radios=elements.filter(x=>x.name==='recording_consent');assert.ok(radios.every(x=>x.required&&!x.checked));
 const home=new Element('div');api.render(data,home,true);
 const links=descendants(home).filter(x=>x.tagName==='a');assert.equal(links[0].href,'/events/#event-one');
});
test('failed submission keeps details and hides payment, then successful retry reveals unconfirmed payment',async()=>{
 const requests=[];let fail=true;
 const api=moduleApi(async(url,options)=>{requests.push({url,options});return {ok:!fail};});
 const wrap=api.registrationForm(registration()),form=wrap.children[0],status=wrap.children[1];
 const submit=descendants(form).find(x=>x.type==='submit');
 const send=()=>form.listeners.submit({preventDefault(){}});
 form.valid=false;await send();assert.equal(requests.length,0);assert.equal(form.reported,true);
 form.valid=true;await send();assert.equal(form.hidden,undefined);assert.equal(submit.disabled,false);assert.equal(wrap.children.length,2);
 assert.match(status.textContent,/could not confirm/);assert.equal(requests[0].url,'https://formspree.io/f/xbddjoek');
 assert.equal(requests[0].options.headers.Accept,'application/json');assert.equal(requests[0].options.credentials,'omit');
 fail=false;await send();assert.equal(form.hidden,true);assert.match(status.textContent,/not confirmed until payment/);
 assert.equal(wrap.children[2].href,'https://link.clover.com/urlshortener/gV76BJ');
 await send();assert.equal(requests.length,2);
});
test('pending submits cannot duplicate and expired forms never submit',async()=>{
 let finish,calls=0;const api=moduleApi(()=>{calls++;return new Promise(resolve=>{finish=resolve;});});
 const wrap=api.registrationForm(registration()),form=wrap.children[0];
 const send=()=>form.listeners.submit({preventDefault(){}});
 const pending=send();await send();assert.equal(calls,1);finish({ok:true});await pending;
 const closed=api.registrationForm(registration({registration_deadline:'2020-01-01'}));
 await closed.children[0].listeners.submit({preventDefault(){}});assert.equal(calls,1);assert.match(closed.children[1].textContent,/closed/);
});
test('free registration and no recording consent omit payment and recording fields',async()=>{
 const api=moduleApi(async()=>({ok:true}));const wrap=api.registrationForm(registration({reservation_url:'',recording_consent_required:false}));
 assert.equal(descendants(wrap).filter(x=>x.name==='recording_consent').length,0);
 await wrap.children[0].listeners.submit({preventDefault(){}});assert.equal(wrap.children.length,2);assert.match(wrap.children[1].textContent,/received/);
});
test('pinned events come first on both surfaces; free sign-ups show spots left and a Sign up button',()=>{
 const api=moduleApi(),now=Date.now();
 const data=api.normalizeFeed(feed([
  event({id:'soon',title:'Trivia',starts_at:new Date(now+3600000).toISOString(),ends_at:new Date(now+7200000).toISOString()}),
  event({id:'euchre',title:'Euchre Night',pinned:true,reservation_required:true,reservation_url:'https://app.example.com/mockingbird/register/euchre',
   starts_at:new Date(now+9*86400000).toISOString(),ends_at:new Date(now+9*86400000+7200000).toISOString(),signup:{free:true,open:true,spots_left:6}})]));
 assert.equal(data.events[1].pinned,true);assert.equal(data.events[0].pinned,false);
 for(const preview of [false,true]){
  const container=new (class{constructor(){this.children=[];}replaceChildren(){this.children=[];}appendChild(c){this.children.push(c);return c;}})();
  api.render(data,container,preview);
  assert.equal(container.children[0].className.includes('event-pinned'),true);
  const text=JSON.stringify(plain(container.children[0]));
  assert.match(text,/Euchre Night/);
  if(!preview){assert.match(text,/Free · 6 spots left/);assert.match(text,/Sign up free/);assert.match(text,/Sign up in advance/);}
 }
});
test('a full free night says so; a malformed sign-up count is ignored; paid events keep their wording',()=>{
 const api=moduleApi(),now=Date.now(),container={children:[],replaceChildren(){this.children=[];},appendChild(c){this.children.push(c);return c;}};
 const base={reservation_required:true,reservation_url:'https://app.example.com/mockingbird/register/x',starts_at:new Date(now+3600000).toISOString(),ends_at:new Date(now+7200000).toISOString()};
 const data=api.normalizeFeed(feed([event({...base,id:'full',signup:{free:true,open:true,spots_left:0}}),event({...base,id:'odd',signup:{free:true,open:true,spots_left:'lots'}}),event({...base,id:'paid',signup:{free:false,open:true,spots_left:3}})]));
 api.render(data,container,false);
 const [full,odd,paid]=container.children.map(c=>JSON.stringify(plain(c)));
 assert.match(full,/This night is full/);assert.match(full,/See details/);
 assert.doesNotMatch(odd,/spots left/);assert.match(odd,/Sign up free/);
 assert.match(paid,/Reserve \/ tickets/);assert.doesNotMatch(paid,/spots left|Sign up/);
});
test('Command Center flyers load as resized copies; other image hosts are left alone',()=>{
 const api=moduleApi();
 const sized=api.flyerSources('https://abc.supabase.co/storage/v1/object/public/mockingbird-event-images/x/flyer.png');
 assert.equal(sized.src,'https://abc.supabase.co/storage/v1/render/image/public/mockingbird-event-images/x/flyer.png?width=480&resize=contain&quality=75');
 assert.match(sized.srcset,/width=320&resize=contain&quality=75 320w, .*width=720&resize=contain&quality=75 720w$/);
 assert.equal(api.flyerSources('https://cdn.example.com/flyer.png'),null);
 assert.equal(api.flyerSources('https://abc.supabase.co/functions/v1/x'),null);
});
test('long lists get month headings and jump links; events become Google event listings',()=>{
 const api=moduleApi(),now=Date.parse('2026-12-01T17:00:00Z');
 const day=86400000,events=[];
 for(let i=0;i<7;i++)events.push(event({id:'e'+i,title:'Night '+i,starts_at:new Date(now+i*12*day).toISOString(),ends_at:new Date(now+i*12*day+7200000).toISOString(),
  reservation_url:i===0?'https://app.example.com/r/0':'',signup:i===0?{free:true,open:true,spots_left:0}:null}));
 const data=api.normalizeFeed({...feed(events),generated_at:new Date(now).toISOString()},now);
 const container={children:[],replaceChildren(){this.children=[];},appendChild(c){this.children.push(c);return c;}};
 api.render(data,container,false);
 const kinds=container.children.map(c=>c.tagName);
 assert.equal(kinds[0],'nav');
 const headings=container.children.filter(c=>c.tagName==='h2').map(c=>c.textContent);
 assert.deepEqual(headings,['December 2026','January 2027','February 2027']);
 assert.deepEqual(container.children[0].children.slice(1).map(a=>a.href),['#events-2026-12','#events-2027-01','#events-2027-02']);
 const schema=api.eventSchema(data.events,'https://site.test/events/');
 assert.equal(schema.length,7);assert.equal(schema[0]['@type'],'Event');assert.equal(schema[0].location.address.postalCode,'43432');
 assert.equal(schema[0].offers.availability,'https://schema.org/SoldOut');assert.equal(schema[1].url,'https://site.test/events/#event-e1');
 const short={children:[],replaceChildren(){this.children=[];},appendChild(c){this.children.push(c);return c;}};
 api.render({events:data.events.slice(0,3)},short,false);
 assert.equal(short.children.every(c=>c.tagName==='article'),true);
});

test('a full year shows 8 events at a time; month links and direct links open the list far enough',()=>{
 const now=Date.parse('2026-12-14T17:00:00Z'),day=86400000;
 const api=moduleApi(),events=[];
 for(let i=0;i<30;i++)events.push(event({id:'y'+i,title:'Night '+i,event_type:i%3?'trivia':'game_night',pinned:i%3===0,
  starts_at:new Date(now+(3+i*12.3)*day).toISOString(),ends_at:new Date(now+(3+i*12.3)*day+7200000).toISOString()}));
 const data=api.normalizeFeed({...feed(events),generated_at:new Date(now).toISOString()},now);
 assert.deepEqual(plain(data.events.filter(e=>e.pinned).map(e=>e.id)),['y0'],'only the next pinned night of a kind leads');
 const container=new Element('div');api.render(data,container,false);
 const cards=container.children.filter(c=>c.tagName==='article'),visible=()=>cards.filter(c=>!c.className.includes('is-later')).length;
 const more=container.children.at(-1),[count,button]=more.children;
 assert.equal(cards.length,30,'every event is on the page');assert.equal(visible(),8);assert.equal(count.textContent,'Showing 8 of 30 events');
 assert.ok(container.children.filter(c=>c.tagName==='h2').some(h=>h.className.includes('is-later')));
 button.listeners.click();assert.equal(visible(),16);assert.equal(cards[8].focused,true);
 const links=container.children[0].children.slice(1);
 assert.deepEqual([links[0].textContent,links[1].textContent,links.at(-1).textContent],['December 2026','January','December 2027']);
 links.at(-1).listeners.click();assert.equal(visible(),30);assert.match(button.className,/is-later/);assert.equal(count.textContent,'Showing all 30 events');
});
test('eight or fewer events show with no button',()=>{
 const api=moduleApi(),now=Date.now(),events=[];
 for(let i=0;i<8;i++)events.push(event({id:'s'+i,starts_at:new Date(now+(i+1)*86400000).toISOString(),ends_at:new Date(now+(i+1)*86400000+3600000).toISOString()}));
 const container=new Element('div');api.render(api.normalizeFeed(feed(events)),container,false);
 const text=JSON.stringify(plain(container.children));assert.doesNotMatch(text,/Show more|is-later/);
});
