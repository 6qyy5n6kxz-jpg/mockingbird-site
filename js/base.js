(function(){
  let cachedDebug;
  function isDebug(){
    if (cachedDebug !== undefined) return cachedDebug;
    if (window.__debug !== undefined) {
      cachedDebug = !!window.__debug;
      return cachedDebug;
    }
    cachedDebug = new URLSearchParams(window.location.search).get('debug') === '1';
    window.__debug = cachedDebug;
    return cachedDebug;
  }
  window.__debug = isDebug();
  window.isDebugEnabled = isDebug;
  window.dbg = function (...args) {
    if (!isDebug()) return;
    console.log('[dbg]', ...args);
  };
  function getBasePath(){
    const { hostname, pathname } = window.location;
    if (hostname.endsWith('github.io')) {
      const parts = pathname.split('/').filter(Boolean);
      if (parts.length > 0) return `/${parts[0]}`;
    }
    return '';
  }
  function withBase(path){
    if (!path) return '';
    if (/^https?:\/\//i.test(path)) return path;
    const base = getBasePath();
    const normalized = path.startsWith('/') ? path : `/${path}`;
    return `${base}${normalized}`;
  }
  window.getBasePath = window.getBasePath || getBasePath;
  window.withBase = window.withBase || withBase;
})();

// Keep only a source label and campaign placement, never the full referring URL.
(function () {
  const partners = new Map([
    ['wineandcanvas_toledo','Wine & Canvas Toledo'], ['wineandcanvas.com','Wine & Canvas Toledo'],
    ['achangeofplansmusic','A Change of Plans'], ['achangeofplansmusic.com','A Change of Plans'],
    ['devinfranklive','Devin Frank Live'], ['devinfranklive.com','Devin Frank Live'],
    ['frankcreationsllc','Frank Creations'], ['frankcreationsllc.com','Frank Creations']
  ]);
  const key = 'mb.private.referral.v1';
  const params = new URLSearchParams(location.search);
  const tag = (params.get('utm_source') || '').toLowerCase();
  const valid = v => /^[a-z0-9_.-]{1,80}$/i.test(v || '') ? v.toLowerCase() : '';
  let host = '';
  try { host = new URL(document.referrer).hostname.replace(/^www\./,''); } catch {}
  const external = host && host !== location.hostname.replace(/^www\./,'');
  const site = partners.get(tag) || (valid(tag) && 'Campaign ' + valid(tag)) ||
    (external && (partners.get(host) || valid(host)));
  let visit;
  try { visit = JSON.parse(sessionStorage.getItem(key)); } catch {}
  if (site) {
    visit = {site, placement: valid(params.get('utm_content')), campaign: valid(params.get('utm_campaign'))};
    try { sessionStorage.setItem(key, JSON.stringify(visit)); } catch {}
  }
  if (!visit || typeof visit.site !== 'string' || !/^[a-zA-Z0-9 &_.-]{1,90}$/.test(visit.site)) {
    visit = {site:'Mockingbird (direct or unknown)'};
  }
  window.mbPrivateReferral = {site:visit.site, placement:valid(visit.placement), campaign:valid(visit.campaign)};
})();
