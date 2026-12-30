const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
require('../js/paint-nights.js');
const nights=globalThis.MockingbirdPaintNights;
const now=Date.parse('2026-12-30T12:00:00Z');
const night=(extra={})=>({title:'CI Barn',starts_at:'2027-04-22T21:30:00Z',ends_at:'2027-04-23T00:30:00Z',project:'16×20 canvas',price:40,image_url:'https://lh3.googleusercontent.com/d/abc=w1200',ticket_url:'https://wineandcanvas.com/toledo/event/ci-barn/',...extra});
const feed=(...list)=>({schema_version:1,nights:list});

test('shows Eastern dates, times and prices, in order, summer or winter',()=>{
 const [winter,spring]=nights.normalize(feed(night(),night({title:'CI Snow',starts_at:'2027-01-28T22:30:00Z',ends_at:'2027-01-29T01:30:00Z'})),now);
 assert.equal(nights.dateLabel(winter),'Thursday, January 28, 2027');
 assert.equal(nights.timeLabel(winter).replace(/\s/g,' '),'5:30 PM to 8:30 PM');
 assert.equal(nights.timeLabel(spring).replace(/\s/g,' '),'5:30 PM to 8:30 PM');
 assert.equal(nights.priceLabel(spring),'$40 per painter · 16×20 canvas');
 assert.match(spring.image,/=w600$/);
});
test('a night stays up until it ends, then drops off',()=>{
 assert.equal(nights.normalize(feed(night()),Date.parse('2027-04-22T23:00:00Z')).length,1);
 assert.equal(nights.normalize(feed(night()),Date.parse('2027-04-23T01:00:00Z')).length,0);
});
test('ticket buttons only go to the Wine & Canvas Toledo website',()=>{
 for(const bad of ['http://wineandcanvas.com/toledo/event/x/','https://wineandcanvas.com.evil.example/toledo/','https://wineandcanvas.com/dayton/event/x/','javascript:alert(1)',null])assert.equal(nights.ticketUrl(bad),'');
 assert.equal(nights.normalize(feed(night({ticket_url:null})),now)[0].tickets,'');
});
test('bad feeds are refused',()=>{
 assert.throws(()=>nights.normalize({schema_version:2,nights:[]},now));
 assert.equal(nights.normalize(feed({title:'',starts_at:'x'}),now).length,0);
});
test('the page is for flyer visitors: not in search, the sitemap or the menus',()=>{
 const html=read('paint-nights/index.html');
 assert.match(html,/<meta name="robots" content="noindex">/);
 assert.match(html,/<link rel="canonical" href="https:\/\/themockingbirdonmillroad[.]com\/paint-nights\/">/);
 assert.doesNotMatch(read('sitemap.xml')+read('index.html')+read('events/index.html')+read('robots.txt'),/paint-nights\//);
 assert.match(read('data/public-content.json'),/functions\/v1\/mockingbird-paint-nights"/);
});
