// The event-updates form sends people straight to the email list, not through Formspree.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
test('event updates go to the Command Center list and show its answer',()=>{
 const js=read('js/main.js');
 const form=js.slice(js.indexOf('function renderEmailSignup('),js.indexOf('function getAuctionFeaturedItems('));
 assert.ok(form.length>500);
 assert.doesNotMatch(form,/formspree/i);
 assert.match(form,/FrankNewsletter[.]subscribe\(\{\s*list: 'the-mockingbird'/);
 assert.match(form,/result[.]message/);
 assert.match(form,/_gotcha/);
 for(const page of ['events/index.html','auction/index.html'])assert.doesNotMatch(read(page),/signup_form_action/);
});
