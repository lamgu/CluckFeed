import React from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export type TabKey = 'beranda' | 'formula' | 'riwayat' | 'asisten-ai' | 'matrix' | 'profil';

interface BottomNavProps {
  activeTab: TabKey;
  onTabChange: (tab: TabKey) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onTabChange }) => {
  const { isOnline } = useOnlineStatus();
  const tabs: { key: TabKey; label: string; icon: string }[] = [
    { key: 'beranda', label: 'Beranda', icon: 'home' },
    { key: 'formula', label: 'Formula', icon: 'calculate' },
    { key: 'matrix', label: 'Bahan & Target', icon: 'tune' },
    { key: 'asisten-ai', label: 'Asisten AI', icon: 'psychology' }
  ];

  return (
    <nav className="md:hidden shrink-0 w-full z-30 bg-[#ffffff]/95 backdrop-blur-xl border-t border-[#e6eeff] shadow-[0_-2px_12px_rgba(0,0,0,0.05)]">
      <div className="w-full mx-auto flex justify-around items-center h-16 px-2">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => onTabChange(tab.key)}
              className={`flex flex-col items-center justify-center gap-0.5 flex-1 h-full transition-all select-none ${
                isActive
                  ? 'text-[#006e2f] font-semibold'
                  : 'text-[#6d7b6c] hover:text-[#121c2a]'
              }`}
            >
              <div
                className={`relative px-3.5 py-1 rounded-full flex items-center justify-center transition-all ${
                  isActive ? 'bg-[#7cf994]/40 scale-105' : 'bg-transparent'
                }`}
              >
                <span
                  className="material-symbols-outlined text-[22px]"
                  style={isActive ? { fontVariationSettings: "'FILL' 1" } : undefined}
                >
                  {tab.icon}
                </span>
                {tab.key === 'asisten-ai' && !isOnline && (
                  <span className="absolute top-0.5 right-1.5 w-2 h-2 rounded-full bg-amber-500" title="offline tidak dapat menggunakan fitur AI"></span>
                )}
              </div>
              <span className="font-label-sm text-[11px]">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
