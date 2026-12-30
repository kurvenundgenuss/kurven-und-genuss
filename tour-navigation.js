const TourNavigation = (() => {
  const providerLink = (raw, domains) => {
    try {
      const url = new URL(raw);
      if (url.protocol === 'https:' && !url.username && !url.password && !url.port &&
          domains.some(domain => url.hostname === domain || url.hostname.endsWith('.' + domain))) {
        return url.toString();
      }
    } catch { /* No matching provider link. */ }
    return null;
  };
  const link = (href, label) => href ? {href,label} : null;
  const googleLink = tour => {
    const meeting=tour.meeting_point?.trim();
    if(!meeting)return null;
    const url=new URL('https://www.google.com/maps/dir/');
    url.searchParams.set('api','1');
    url.searchParams.set('destination',meeting);
    url.searchParams.set('dir_action','navigate');
    return link(url.toString(),'Zum Treffpunkt in Google Maps');
  };
  const providers = {
    calimoto:{
      name:'Calimoto',
      action:(tour,route={})=>link(providerLink(route.links?.calimoto || tour.route_url,['calimoto.com']),'Gespeicherten Calimoto-Link öffnen'),
      help:'Die GPX-Datei kannst du in Calimoto importieren. Vergleiche den berechneten Verlauf mit dem Originaltrack.'
    },
    kurviger:{
      name:'Kurviger',
      action:(tour,route={})=>{
        const href=providerLink(route.links?.kurviger || tour.route_url,['kurviger.com','kurviger.de','kurv.gr']);
        return link(href&&!new URL(href).hostname.startsWith('api.')?href:null,'Gespeicherten Kurviger-Link öffnen');
      },
      help:'Gerätetest auf dem iPhone steht aus. Kurviger importiert GPX-Dateien. Nutze den Track als Referenz für den Streckenverlauf.'
    },
    cardo:{
      name:'Cardo Ride',
      action:(tour,route={})=>link(providerLink(route.links?.cardo || tour.route_url,['cardoride.com','riserapp.com']),'Gespeicherten Cardo-Ride-Link öffnen'),
      help:'Lade die GPX-Datei herunter. Cardo dokumentiert den Import über den Routenplaner am Computer.'
    },
    google:{
      name:'Google Maps', action:googleLink,
      help:'Google Maps führt zum Treffpunkt. Die Original-GPX steht separat zum Download bereit.'
    }
  };
  return Object.freeze(providers);
})();
