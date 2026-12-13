(function(root){
 'use strict';
 // Shows [data-pickup] blocks only while Command Center says online pickup ordering is on.
 // Any problem leaves them hidden, so nobody is sent to a page that can't take an order.
 function createCheck(fetcher){
  return async function isOn(withBase){
   try{
    const saved=await fetcher(withBase('/data/public-content.json'),{cache:'no-store',signal:AbortSignal.timeout(8000)});
    if(!saved.ok)return false;
    const url=new URL((await saved.json())?.pickup_endpoint||'');
    if(url.protocol!=='https:'||url.username||url.password||!url.pathname.endsWith('/functions/v1/mockingbird-pickup')||url.search||url.hash)return false;
    const response=await fetcher(url.href,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(8000)});
    return response.ok&&(await response.json())?.enabled===true;
   }catch{return false;}
  };
 }
 const isOn=createCheck((...args)=>root.fetch(...args));
 root.MockingbirdPickup={createCheck};
 const blocks=root.document?.querySelectorAll('[data-pickup]');
 if(blocks?.length)isOn(root.withBase).then(on=>{if(on)blocks.forEach(block=>{block.hidden=false;});});
})(typeof window==='undefined'?globalThis:window);
