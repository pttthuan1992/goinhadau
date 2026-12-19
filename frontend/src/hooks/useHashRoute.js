import { useEffect, useState } from 'react';

export default function useHashRoute(defaultRoute = 'tinh-tien') {
  const [route, setRoute] = useState(() => window.location.hash.slice(1) || defaultRoute);

  useEffect(() => {
    const navigate = () => setRoute(window.location.hash.slice(1) || defaultRoute);
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, [defaultRoute]);

  return route;
}
