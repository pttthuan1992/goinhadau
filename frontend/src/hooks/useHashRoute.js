import { useEffect, useState } from 'react';

export default function useHashRoute() {
  const [route, setRoute] = useState(() => window.location.hash.slice(1) || 'tinh-tien');

  useEffect(() => {
    const navigate = () => setRoute(window.location.hash.slice(1) || 'tinh-tien');
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);

  return route;
}
