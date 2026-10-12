import { useEffect, useState } from 'react';

export default function useHealthCheck() {
  const [connection, setConnection] = useState('checking');

  useEffect(() => {
    const controller = new AbortController();
    async function checkConnection() {
      try {
        const response = await fetch('/api/health', { signal: controller.signal });
        if (!response.ok) throw new Error(`Health check failed: ${response.status}`);
        const result = await response.json();
        if (result.status !== 'ok' || result.database !== 'connected') {
          throw new Error('Invalid health check response');
        }
        setConnection('connected');
      } catch (error) {
        if (error.name !== 'AbortError') setConnection('error');
      }
    }
    checkConnection();
    return () => controller.abort();
  }, []);

  return connection;
}
