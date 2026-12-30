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
  const googleLink = (tour, route) => {
    const saved = providerLink(route.links?.google || tour.route_url,['google.com','goo.gl']);
    if (saved) {
      const url=new URL(saved);
      if ((url.hostname==='maps.app.goo.gl') ||
          (url.hostname==='goo.gl' && url.pathname.startsWith('/maps/')) ||
          (['google.com','www.google.com','maps.google.com'].includes(url.hostname) &&
            url.pathname.startsWith('/maps/'))) return link(saved,'Geplanten Google-Maps-Link öffnen');
    }
    const meeting=tour.meeting_point?.trim();
    const destination=route.destination?.trim();
    if (!meeting && !destination) return null;
    const url=new URL('https://www.google.com/maps/dir/');
    url.searchParams.set('api','1');
    url.searchParams.set('destination',destination || meeting);
    if (destination && meeting) url.searchParams.set('origin',meeting);
    if (destination && route.waypoints?.length) url.searchParams.set('waypoints',route.waypoints.join('|'));
    url.searchParams.set('travelmode','driving');
    url.searchParams.set('dir_action','navigate');
    if(url.href.length>2048){
      if(!meeting)return null;
      const fallback=new URL('https://www.google.com/maps/dir/');
      fallback.searchParams.set('api','1');
      fallback.searchParams.set('destination',meeting);
      fallback.searchParams.set('dir_action','navigate');
      return fallback.href.length<=2048?link(fallback.href,'Nur zum Treffpunkt in Google Maps'):null;
    }
    return link(url.toString(),destination?'Wegpunkte in Google Maps öffnen':'Zum Treffpunkt in Google Maps');
  };
  const providers = {
    calimoto:{
      name:'Calimoto',
      action:(tour,route={})=>link(providerLink(route.links?.calimoto || tour.route_url,['calimoto.com']),'Gespeicherten Calimoto-Link öffnen'),
      help:'Die GPX-Datei kannst du in Calimoto importieren. Vergleiche den berechneten Verlauf mit dem Originaltrack.'
    },
    cardo:{
      name:'Cardo Ride',
      action:(tour,route={})=>link(providerLink(route.links?.cardo || tour.route_url,['cardoride.com','riserapp.com']),'Gespeicherten Cardo-Ride-Link öffnen'),
      help:'Lade die GPX-Datei herunter. Cardo dokumentiert den Import über den Routenplaner am Computer.'
    },
    google:{
      name:'Google Maps', action:googleLink,
      help:'Google Maps berechnet aus Treffpunkt, Zwischenzielen und Ziel eine eigene Strecke. Die GPX-Datei ist das Original für einen kompatiblen Routenplaner.'
    }
  };
  return Object.freeze(providers);
})();
