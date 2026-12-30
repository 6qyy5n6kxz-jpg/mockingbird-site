// Flyer page: Wine & Canvas paint nights at The Mockingbird, from the Command Center's planner.
// Ticket buttons appear by themselves once a night is on sale. Text is only ever added as text, never as HTML.
(function(root){
 'use strict';
 const zone='America/New_York';
 const TICKETS='https://wineandcanvas.com/toledo/';
 const text=value=>typeof value==='string'?value.trim():'';
 function ticketUrl(value){
  try{const url=new URL(value);return url.href.startsWith(TICKETS)&&!url.username?url.href:'';}catch{return '';}
 }
 function imageUrl(value){
  try{
   const url=new URL(value);
   if(url.protocol!=='https:'||url.username)return '';
   // Library pictures come from Google at 1200px wide; a card needs half that.
   return url.hostname==='lh3.googleusercontent.com'?url.href.replace(/=w\d+$/,'=w600'):url.href;
  }catch{return '';}
 }
 function normalize(data,now=Date.now()){
  if(data?.schema_version!==1||!Array.isArray(data.nights))throw new Error('Invalid feed');
  return data.nights.map(night=>({title:text(night?.title),start:Date.parse(night?.starts_at),end:Date.parse(night?.ends_at),
    project:text(night?.project),price:Number(night?.price)>0?Number(night.price):null,image:imageUrl(night?.image_url),tickets:ticketUrl(night?.ticket_url)}))
   .filter(night=>night.title&&Number.isFinite(night.start)&&(Number.isFinite(night.end)?night.end:night.start)>now)
   .sort((a,b)=>a.start-b.start);
 }
 const format=(at,options)=>new Intl.DateTimeFormat('en-US',{timeZone:zone,...options}).format(new Date(at));
 const dateLabel=night=>format(night.start,{weekday:'long',month:'long',day:'numeric',year:'numeric'});
 function timeLabel(night){
  const time=at=>format(at,{hour:'numeric',minute:'2-digit'}).replace(':00','');
  return Number.isFinite(night.end)?`${time(night.start)} to ${time(night.end)}`:time(night.start);
 }
 const priceLabel=night=>[night.price&&`$${night.price%1?night.price.toFixed(2):night.price} per painter`,night.project].filter(Boolean).join(' · ');
 function node(tag,value,className){
  const element=root.document.createElement(tag);if(value)element.textContent=value;if(className)element.className=className;return element;
 }
 function render(nights,container){
  container.replaceChildren();
  if(!nights||!nights.length){
   const message=node('p',nights?'New paint nights are coming soon.':"We couldn't load the paint nights just now. Please refresh, or call us at ",'note');
   if(!nights){const call=node('a','419-504-4900');call.href='tel:419-504-4900';message.append(call,'.');}
   container.append(message);return;
  }
  nights.forEach(night=>{
   const card=node('article',null,'card paint-night');
   if(night.image){
    const image=node('img');image.alt=`${night.title} painting`;image.loading='lazy';image.decoding='async';image.referrerPolicy='no-referrer';
    image.addEventListener('error',()=>image.remove());image.src=night.image;card.append(image);
   }
   const body=node('div',null,'paint-night-body'),action=node('div',null,'paint-night-action');
   body.append(node('p',dateLabel(night),'paint-night-date'),node('h2',night.title),node('p',timeLabel(night)));
   if(priceLabel(night))body.append(node('p',priceLabel(night),'note'));
   if(night.tickets){
    const link=node('a','Get tickets','btn btn-primary');link.href=night.tickets;link.setAttribute('aria-label',`Get tickets for ${night.title}, ${dateLabel(night)}`);action.append(link);
   }else action.append(node('p','Tickets coming soon','note'));
   body.append(action);card.append(body);container.append(card);
  });
 }
 async function load(fetcher,withBase){
  const config=await fetcher(withBase('/data/public-content.json'),{cache:'no-store',signal:AbortSignal.timeout(8000)}).then(r=>{if(!r.ok)throw new Error('No configuration');return r.json();});
  const endpoint=new URL(config.paint_nights_endpoint);
  if(endpoint.protocol!=='https:'||!endpoint.hostname.endsWith('.supabase.co')||endpoint.pathname!=='/functions/v1/mockingbird-paint-nights')throw new Error('Invalid endpoint');
  const response=await fetcher(endpoint.href,{credentials:'omit',signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw new Error('Unavailable');
  return normalize(await response.json());
 }
 root.MockingbirdPaintNights={normalize,ticketUrl,imageUrl,dateLabel,timeLabel,priceLabel,load,render};
 const container=root.document?.getElementById?.('paint-nights');
 if(container)load((...args)=>root.fetch(...args),root.withBase||(path=>path)).then(nights=>render(nights,container)).catch(()=>render(null,container));
})(typeof window==='undefined'?globalThis:window);
