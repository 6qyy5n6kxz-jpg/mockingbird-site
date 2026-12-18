(function(root){
 'use strict';
 // Wine search on the Drinks page. Works on the rows renderDrinks drew (data-drink-search, data-wine,
 // data-style, data-sweetness, data-country, data-grape, data-flavors), so it needs no extra requests.
 // Typing searches every drink; the wine filters (style, sweetness, country, grape, flavor) show wines only.
 // Filters are kept in the address (?country=ITA&flavor=cherry) so a search can be shared or bookmarked.
 const COUNTRIES={BIH:'Bosnia and Herzegovina',USA:'United States',FRA:'France',ITA:'Italy',ESP:'Spain',PRT:'Portugal',DEU:'Germany',AUT:'Austria',AUS:'Australia',
  NZL:'New Zealand',ARG:'Argentina',CHL:'Chile',ZAF:'South Africa',GRC:'Greece',HRV:'Croatia',POL:'Poland',CAN:'Canada',HUN:'Hungary',
  SVN:'Slovenia',GEO:'Georgia',ISR:'Israel',LBN:'Lebanon',URY:'Uruguay',MEX:'Mexico',ROU:'Romania',BGR:'Bulgaria',MDA:'Moldova',
  CHE:'Switzerland',GBR:'United Kingdom',JPN:'Japan',CZE:'Czechia',SVK:'Slovakia',SRB:'Serbia',MNE:'Montenegro',MKD:'North Macedonia',
  TUR:'Türkiye',ARM:'Armenia',CYP:'Cyprus',MLT:'Malta',BRA:'Brazil',PER:'Peru',CHN:'China',IND:'India',LUX:'Luxembourg',BEL:'Belgium'};
 const STYLES=[['red','Red'],['white','White'],['rosé','Rosé'],['sparkling','Sparkling'],['orange','Orange'],['dessert','Dessert + Port']];
 const SWEETNESS=[['dry','Dry'],['off-dry','Off-dry'],['sweet','Sweet']];
 const FILTERS=['style','sweetness','country','grape','flavor'];
 const countryName=code=>COUNTRIES[code]?`${COUNTRIES[code]} (${code})`:code;
 const norm=value=>String(value||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();

 // Sparkling is a production style. Keep color searches available too.
 function color(d){
  if(d.style!=='sparkling')return d.style;
  const text=norm(d.drinkSearch).split(/\b(sweet|dry|off-dry)\b/)[0];
  if(/\b(pink|rose)\b/.test(text))return 'rosé';
  if(/\breds$/.test(norm(d.drinkSearch)))return 'red';
  if(['glera','moscato'].includes(norm(d.grape)))return 'white';
  return '';
 }
 const grapesOf=g=>norm(g).split('-').map(s=>s.trim());
 // Does a row match? state = {q, style, sweetness, country, grape, flavor}. Pure, for tests.
 function matches(row,state){
  const d=row.dataset||{};
  const words=norm(state.q).split(/\s+/).filter(Boolean);
  const text=norm(d.drinkSearch);
  if(words.some(w=>!text.includes(w)))return false;
  const wineFilter=FILTERS.some(f=>state[f]);
  if(!wineFilter)return true;
  if(d.wine!=='1')return false;
  if(state.style&&d.style!==state.style&&color(d)!==state.style)return false;
  if(state.sweetness&&d.sweetness!==state.sweetness)return false;
  if(state.country&&d.country!==state.country)return false;
  if(state.grape&&norm(d.grape)!==norm(state.grape)&&!grapesOf(d.grape).includes(norm(state.grape)))return false;
  if(state.flavor&&!(d.flavors||'').split('|').includes(state.flavor))return false;
  return true;
 }

 // Options from the wines on tonight's list: countries and grapes A–Z, the 12 most common flavor notes.
 function optionsFrom(rows){
  const countries=new Set(),grapes=new Map(),flavors=new Map(),styles=new Set(),sweetness=new Set();
  for(const row of rows){
   const d=row.dataset||{};
   if(d.wine!=='1')continue;
   if(d.country)countries.add(d.country);
   if(d.grape)grapes.set(norm(d.grape),d.grape);
   if(d.style)styles.add(d.style);
   if(color(d))styles.add(color(d));
   for(const grape of (d.grape||'').split('-').map(g=>g.trim()).filter(Boolean))grapes.set(norm(grape),grape);
   if(d.sweetness)sweetness.add(d.sweetness);
   for(const f of (d.flavors||'').split('|').filter(Boolean))flavors.set(f,(flavors.get(f)||0)+1);
  }
  return {
   style:STYLES.filter(([v])=>styles.has(v)),
   sweetness:SWEETNESS.filter(([v])=>sweetness.has(v)),
   country:[...countries].map(c=>[c,countryName(c)]).sort((a,b)=>a[1].localeCompare(b[1])),
   grape:[...grapes.values()].sort((a,b)=>a.localeCompare(b)).map(g=>[g,g]),
   flavor:[...flavors].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,12).map(([f])=>f)
  };
 }

 function stateFromUrl(search){
  const params=new URLSearchParams(search||'');
  const state={q:(params.get('q')||'').slice(0,80)};
  for(const f of FILTERS)state[f]=(params.get(f)||'').slice(0,80);
  return state;
 }
 function urlFor(state,location){
  const params=new URLSearchParams(location.search);
  for(const key of ['q',...FILTERS]){if(state[key])params.set(key,state[key]);else params.delete(key);}
  const query=params.toString();
  return `${location.pathname}${query?`?${query}`:''}${location.hash}`;
 }

 function init(doc,win){
  const container=doc.getElementById('drinks-container');
  if(!container||doc.getElementById('drink-search'))return null;
  const rows=[...container.querySelectorAll('.menu-item[data-drink-search]')];
  if(!rows.length)return null;
  const options=optionsFrom(rows);
  const state=stateFromUrl(win.location.search);
  const el=(tag,props={},kids=[])=>{const n=doc.createElement(tag);Object.assign(n,props);for(const k of kids)n.append(k);return n;};
  const select=(key,label,list,any)=>{
   const s=el('select',{id:`drink-filter-${key}`,name:key});
   s.append(el('option',{value:'',textContent:any}));
   for(const [value,text] of list)s.append(el('option',{value,textContent:text}));
   // A filter from an old link that's no longer on the list is dropped.
   if(state[key]&&!list.some(([v])=>v===state[key]))state[key]='';
   s.value=state[key];
   s.addEventListener('change',()=>{state[key]=s.value;apply();});
   return el('label',{className:'drink-filter'},[el('span',{textContent:label}),s]);
  };
  const input=el('input',{type:'search',id:'drink-search-input',placeholder:'Name, country, grape or flavor',value:state.q,autocomplete:'off'});
  input.setAttribute('aria-label','Search drinks');
  input.addEventListener('input',()=>{state.q=input.value;apply();});
  const hasWineDetails=options.style.length||options.country.length||options.grape.length||options.flavor.length;
  const filters=el('div',{className:'drink-filters'});
  if(options.style.length)filters.append(select('style','Style',options.style,'Any style'));
  if(options.sweetness.length)filters.append(select('sweetness','Sweetness',options.sweetness,'Any'));
  if(options.country.length)filters.append(select('country','Country',options.country,'Any country'));
  if(options.grape.length)filters.append(select('grape','Grape',options.grape,'Any grape'));
  const chips=el('div',{className:'drink-flavor-chips'});
  if(!options.flavor.includes(state.flavor))state.flavor='';
  if(options.flavor.length){
   chips.append(el('span',{className:'note',textContent:'Flavors:'}));
   for(const f of options.flavor){
    const b=el('button',{type:'button',className:'drink-chip',textContent:f});
    b.dataset.flavor=f;
    b.addEventListener('click',()=>{state.flavor=state.flavor===f?'':f;apply();});
    chips.append(b);
   }
  }
  const status=el('p',{className:'note drink-search-status'});
  status.setAttribute('aria-live','polite');
  const clear=el('button',{type:'button',className:'drink-clear',textContent:'Clear search'});
  clear.addEventListener('click',()=>{state.q='';for(const f of FILTERS)state[f]='';input.value='';
   for(const s of filters.querySelectorAll('select'))s.value='';apply();input.focus();});
  const box=el('div',{id:'drink-search',className:'drink-search card'},[
   el('h2',{className:'drink-search-title',textContent:hasWineDetails?'Find a wine':'Find a drink'}),
   input,filters,chips,el('div',{className:'drink-search-footer'},[status,clear])]);
  box.setAttribute('role','search');
  container.parentNode.insertBefore(box,container);

  function apply(){
   let shown=0;
   for(const row of rows){const ok=matches(row,state);row.hidden=!ok;if(ok)shown++;}
   // Hide headings with nothing under them.
   for(const sub of container.querySelectorAll('.drink-subsection'))sub.hidden=![...sub.querySelectorAll('.menu-item')].some(r=>!r.hidden);
   for(const sec of container.querySelectorAll('.drink-section'))sec.hidden=![...sec.querySelectorAll('.menu-item')].some(r=>!r.hidden);
   for(const b of chips.querySelectorAll('.drink-chip'))b.setAttribute('aria-pressed',String(b.dataset.flavor===state.flavor));
   const active=state.q||FILTERS.some(f=>state[f]);
   clear.hidden=!active;
   status.textContent=!active?`${rows.length} drinks`:shown?`${shown} ${shown===1?'drink matches':'drinks match'}`:'Nothing matches. Try fewer filters, or ask us: the list changes often.';
   container.classList.toggle('is-filtered',!!active);
   try{win.history.replaceState(null,'',urlFor(state,win.location));}catch{}
  }
  apply();
  return {apply,state};
 }
 root.MockingbirdDrinkSearch={init,matches,optionsFrom,stateFromUrl,urlFor,countryName};
})(typeof window==='undefined'?globalThis:window);
