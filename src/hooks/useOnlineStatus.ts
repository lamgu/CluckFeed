import { useState, useEffect } from 'react';

/**
 * Hook universal untuk mendeteksi status online / offline pengguna
 * Mendukung listener event browser otomatis dan manual override (untuk simulasi/testing)
 */
export function useOnlineStatus(): {
  isOnline: boolean;
  setIsOnline: (status: boolean) => void;
} {
  const [isOnline, setIsOnline] = useState<boolean>(() => {
    if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
      return navigator.onLine;
    }
    return true;
  });

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return { isOnline, setIsOnline };
}

