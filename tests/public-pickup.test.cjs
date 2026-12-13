const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const endpoint='https://example.supabase.co/functions/v1/mockingbird-pickup';
function check(config,menu){
 const window={},calls=[];vm.runInNewContext(read('js/public-pickup.js'),{window,URL,AbortSignal});
 const isOn=window.MockingbirdPickup.createCheck(async(url,options)=>{calls.push([url,options]);
  const data=calls.length===1?config:menu;if(data instanceof Error)throw data;return {ok:data!==null,json:async()=>data};});
 return {calls,on:()=>isOn(p=>'/site'+p)};
}
test('the order button shows only when ordering is on',async()=>{
 const c=check({pickup_endpoint:endpoint},{enabled:true});
 assert.equal(await c.on(),true);assert.equal(c.calls[1][0],endpoint);assert.equal(c.calls[1][1].credentials,'omit');
 for(const menu of [{enabled:false},{enabled:'true'},{},null,new Error('down')])assert.equal(await check({pickup_endpoint:endpoint},menu).on(),false);
});
test('a missing or wrong address never asks another server',async()=>{
 for(const pickup_endpoint of [undefined,'','http://example.com/functions/v1/mockingbird-pickup','https://example.com/other',endpoint+'?x=1']){
  const c=check({pickup_endpoint},{enabled:true});assert.equal(await c.on(),false);assert.equal(c.calls.length,1);
 }
});
test('order buttons start hidden and go to the order page',()=>{
 for(const file of ['index.html','menu/index.html']){
  const blocks=read(file).match(/<[^>]*data-pickup[^>]*>/g);
  assert.ok(blocks?.length,file);blocks.forEach(tag=>assert.match(tag,/ hidden/));
  assert.match(read(file),/booking-center\.vercel\.app\/order"/);assert.match(read(file),/js\/public-pickup\.js/);
 }
});
