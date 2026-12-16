const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const window={};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../js/drinks-search.js'),'utf8'),{window,URLSearchParams});
const {matches,optionsFrom,stateFromUrl,urlFor,countryName}=window.MockingbirdDrinkSearch;
const row=(search,wine)=>({dataset:{drinkSearch:search,...(wine?{wine:'1',...wine}:{})}});
const rows=[
 row('fictional chianti ita dry + firm, cherry sangiovese tuscany red dry cherry leather',{style:'red',sweetness:'dry',country:'ITA',grape:'Sangiovese',flavors:'cherry|leather'}),
 row('fictional moscato ita sweet, peach moscato white sweet peach floral',{style:'white',sweetness:'sweet',country:'ITA',grape:'Moscato',flavors:'peach|floral'}),
 row('fictional rioja esp dry, cherry + vanilla tempranillo red dry cherry vanilla',{style:'red',sweetness:'dry',country:'ESP',grape:'Tempranillo',flavors:'cherry|vanilla'}),
 row('fictional ipa citrus + pine on tap'),
];
const blank={q:'',style:'',sweetness:'',country:'',grape:'',flavor:''};
const found=state=>rows.filter(r=>matches(r,{...blank,...state})).map(r=>r.dataset.drinkSearch.split(' ')[1]);

test('typing searches every drink by any word, in any order, ignoring accents',()=>{
 assert.deepEqual(found({}),['chianti','moscato','rioja','ipa']);
 assert.deepEqual(found({q:'cherry'}),['chianti','rioja']);
 assert.deepEqual(found({q:'Vanilla  RED'}),['rioja']);
 assert.deepEqual(found({q:'pine'}),['ipa'],'beer is searchable too');
 assert.deepEqual(found({q:'sangiovése'}),['chianti']);
 assert.deepEqual(found({q:'merlot'}),[]);
});

test('wine filters show wines only and combine',()=>{
 assert.deepEqual(found({country:'ITA'}),['chianti','moscato']);
 assert.deepEqual(found({style:'red',flavor:'cherry'}),['chianti','rioja']);
 assert.deepEqual(found({sweetness:'sweet'}),['moscato']);
 assert.deepEqual(found({grape:'tempranillo'}),['rioja']);
 assert.deepEqual(found({country:'ESP',q:'cherry'}),['rioja']);
 assert.deepEqual(found({flavor:'pine'}),[],'the IPA has no wine details');
});

test('options come from the wines on the list',()=>{
 const o=optionsFrom(rows);
 assert.deepEqual([...o.style].map(x=>x[0]),['red','white']);
 assert.deepEqual([...o.sweetness].map(x=>x[0]),['dry','sweet']);
 assert.deepEqual([...o.country].map(x=>x[1]),['Italy (ITA)','Spain (ESP)']);
 assert.deepEqual([...o.grape].map(x=>x[0]),['Moscato','Sangiovese','Tempranillo']);
 assert.deepEqual([...o.flavor],['cherry','floral','leather','peach','vanilla'],'most common first, then A-Z');
 assert.equal(countryName('XYZ'),'XYZ');
});

test('the search lives in the address so it can be shared',()=>{
 const state=stateFromUrl('?country=ITA&flavor=cherry&utm_source=fb');
 assert.equal(state.country,'ITA');assert.equal(state.flavor,'cherry');assert.equal(state.q,'');
 assert.equal(urlFor({...state,country:'',q:'red'},{pathname:'/drinks/',search:'?country=ITA&flavor=cherry&utm_source=fb',hash:'#bottled-wine'}),
  '/drinks/?flavor=cherry&utm_source=fb&q=red#bottled-wine');
 assert.equal(urlFor(blank,{pathname:'/drinks/',search:'?q=x',hash:''}),'/drinks/');
});
