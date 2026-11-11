import { useState, useEffect, useCallback } from 'react';

export interface DispenseHistoryItem {
  id: string;
  batchName: string;
  batchNumber: string;
  dateStr: string;
  totalKg: number;
  status: 'selesai' | 'sedang-dispense' | 'siap';
  kandang?: string;
  formulaId?: string;
  durationMinutes?: number;
  ingredientsSummary?: string[];
}

const STORAGE_KEY = 'cluckfeed_dispense_history_store';

export function useDispenseHistory() {
  const [dispenseHistory, setDispenseHistory] = useState<DispenseHistoryItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved !== null) {
        return JSON.parse(saved);
      }
    } catch (e) {
      console.warn('Failed to parse dispense history from localStorage', e);
    }
    return [];
  });

  const syncState = (items: DispenseHistoryItem[]) => {
    setDispenseHistory(items);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch (e) {
      console.warn('Failed to persist dispense history to localStorage', e);
    }
  };

  const addDispenseLog = useCallback((data: Omit<DispenseHistoryItem, 'id'> & { id?: string }) => {
    const newLog: DispenseHistoryItem = {
      ...data,
      id: data.id || `disp-${Date.now()}`,
    };
    setDispenseHistory((prev) => {
      const next = [newLog, ...prev.filter((item) => item.id !== newLog.id)];
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
    return newLog;
  }, []);

  const removeDispenseLog = useCallback((id: string) => {
    setDispenseHistory((prev) => {
      const next = prev.filter((item) => item.id !== id);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const clearAllDispenseHistory = useCallback(() => {
    syncState([]);
  }, []);

  return {
    dispenseHistory,
    addDispenseLog,
    removeDispenseLog,
    clearAllDispenseHistory,
  };
}

