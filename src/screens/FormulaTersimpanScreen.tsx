import React, { useState, useMemo } from 'react';
import { HistoryFormulaItem } from '../types';

interface FormulaTersimpanScreenProps {
  history?: HistoryFormulaItem[];
  onRepeatFormula?: (item: HistoryFormulaItem) => void;
  onViewDetails?: (item: HistoryFormulaItem) => void;
  onStartFormulation: () => void;
  onDeleteFormula?: (id: string) => void;
  onBack?: () => void;
}

export const FormulaTersimpanScreen: React.FC<FormulaTersimpanScreenProps> = ({
  history = [],
  onRepeatFormula,
  onViewDetails,
  onStartFormulation,
  onDeleteFormula,
  onBack,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<'all' | 'broiler' | 'layer' | 'layak'>('all');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  // Filter HANYA berdasarkan formula yang tersimpan (history)
  const filteredFormulas = useMemo(() => {
    return history.filter((item) => {
      const query = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !query ||
        item.title.toLowerCase().includes(query) ||
        item.batchInfo.toLowerCase().includes(query) ||
        item.pills.some((p) => p.toLowerCase().includes(query));

      const isBroiler = item.title.toLowerCase().includes('broiler') || item.batchInfo.toLowerCase().includes('broiler');
      const isLayer = item.title.toLowerCase().includes('layer') || item.batchInfo.toLowerCase().includes('layer');

      const matchesCategory =
        activeCategory === 'all' ||
        (activeCategory === 'broiler' && isBroiler) ||
        (activeCategory === 'layer' && isLayer) ||
        (activeCategory === 'layak' && item.status === 'layak');

      return matchesSearch && matchesCategory;
    });
  }, [history, searchQuery, activeCategory]);

  const totalFormulaCount = history.length;
  const avgCostPerKg = useMemo(() => {
    if (history.length === 0) return 0;
    const totalWeight = history.reduce((sum, h) => sum + (h.totalWeight || 0), 0);
    const totalCost = history.reduce((sum, h) => sum + (h.totalCost || 0), 0);
    return totalWeight > 0 ? Math.round(totalCost / totalWeight) : 0;
  }, [history]);

  return (
    <div className="flex-1 min-h-0 w-full bg-[#f8f9ff] overflow-y-auto phone-scrollbar px-4 sm:px-6 lg:px-8 pt-4 pb-28 md:pb-12 overscroll-contain">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-4 right-4 z-50 bg-[#006e2f] text-white px-4 py-2.5 rounded-full shadow-lg text-[13px] font-bold flex items-center gap-2 animate-fadeIn">
          <span className="material-symbols-outlined text-[18px]">check_circle</span>
          <span>{toastMessage}</span>
        </div>
      )}

      <div className="max-w-6xl mx-auto flex flex-col gap-6">
        {/* 1. Header Page Title & Action */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[#006e2f] text-[28px]">bookmarks</span>
              <h1 className="text-[22px] sm:text-[26px] font-black text-[#121c2a] tracking-tight">
                Formula Ransum Tersimpan
              </h1>
              <span className="px-2.5 py-0.5 rounded-full bg-[#7cf994]/30 text-[#006e2f] text-[12px] font-bold border border-[#7cf994]/40">
                {totalFormulaCount} Formula
              </span>
            </div>
            <p className="text-[13px] text-[#6d7b6c]">
              Koleksi racikan formula pakan mandiri yang telah disimpan untuk kebutuhan kandang.
            </p>
          </div>

          <button
            type="button"
            onClick={onStartFormulation}
            className="self-start sm:self-auto h-11 px-5 rounded-full bg-[#006e2f] hover:bg-[#005524] active:scale-95 text-white font-bold text-[13px] flex items-center gap-2 shadow-md transition-all cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[19px]">add</span>
            <span>+ Buat Formula Baru</span>
          </button>
        </div>

        {/* 2. Ringkasan Metrik Cepat */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="rounded-[20px] bg-white p-4 shadow-xs border border-[#e5e7eb] flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-[16px] bg-[#7cf994]/25 text-[#006e2f] flex items-center justify-center shrink-0 border border-[#7cf994]/30">
              <span className="material-symbols-outlined text-[24px]">science</span>
            </div>
            <div className="flex flex-col">
              <span className="text-[11px] font-bold text-[#6d7b6c] uppercase tracking-wider">Formula Tersimpan</span>
              <span className="text-[20px] font-extrabold text-[#121c2a] leading-tight">
                {totalFormulaCount} <span className="text-[13px] font-semibold text-[#6d7b6c]">Resep</span>
              </span>
            </div>
          </div>

          <div className="rounded-[20px] bg-white p-4 shadow-xs border border-[#e5e7eb] flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-[16px] bg-[#eff4ff] text-[#006e2f] flex items-center justify-center shrink-0 border border-[#d9e3f6]">
              <span className="material-symbols-outlined text-[24px]">payments</span>
            </div>
            <div className="flex flex-col">
              <span className="text-[11px] font-bold text-[#6d7b6c] uppercase tracking-wider">Rata-rata Biaya</span>
              <span className="text-[20px] font-extrabold text-[#006e2f] leading-tight">
                {avgCostPerKg > 0 ? `Rp ${avgCostPerKg.toLocaleString('id-ID')}` : '-'}{' '}
                {avgCostPerKg > 0 && <span className="text-[13px] font-semibold text-[#6d7b6c]">/kg</span>}
              </span>
            </div>
          </div>

          <div className="rounded-[20px] bg-white p-4 shadow-xs border border-[#e5e7eb] flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-[16px] bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 border border-emerald-200">
              <span className="material-symbols-outlined text-[24px]" style={{ fontVariationSettings: "'FILL' 1" }}>verified</span>
            </div>
            <div className="flex flex-col">
              <span className="text-[11px] font-bold text-[#6d7b6c] uppercase tracking-wider">Status Mutu</span>
              <span className="text-[20px] font-extrabold text-emerald-700 leading-tight">
                {totalFormulaCount > 0 ? 'Standar SNI' : '-'}
              </span>
            </div>
          </div>
        </div>

        {/* 3. Bar Pencarian & Kategori Filter */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white p-3.5 rounded-[22px] border border-[#e5e7eb] shadow-xs">
          {/* Search Box */}
          <div className="relative flex-1">
            <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6d7b6c] text-[20px]">
              search
            </span>
            <input
              type="text"
              placeholder="Cari formula pakan, nama kandang, atau bahan..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-full bg-[#f8f9ff] text-[13px] text-[#121c2a] placeholder-[#6d7b6c] border border-[#e6eeff] focus:outline-none focus:border-[#006e2f] focus:bg-white transition-all font-medium"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6d7b6c] hover:text-[#121c2a]"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            )}
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto phone-scrollbar pb-1 md:pb-0">
            {[
              { id: 'all', label: 'Semua' },
              { id: 'broiler', label: 'Broiler' },
              { id: 'layer', label: 'Layer' },
              { id: 'layak', label: 'Layak SNI' },
            ].map((cat) => {
              const isActive = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => setActiveCategory(cat.id as any)}
                  className={`px-3.5 py-1.5 rounded-full text-[12px] font-bold whitespace-nowrap transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#006e2f] text-white shadow-xs'
                      : 'bg-[#eff4ff] text-[#6d7b6c] hover:text-[#121c2a] hover:bg-[#e6eeff]'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 4. Daftar Kartu Formula Ransum Tersimpan atau Empty State */}
        {filteredFormulas.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredFormulas.map((formula) => {
              const kandangMatch = formula.batchInfo?.match(/Kandang\s+[A-Z0-9]+/i);
              const kandangStr = kandangMatch ? kandangMatch[0] : 'Kandang Mandiri';

              return (
                <div
                  key={formula.id}
                  className="bg-white rounded-[24px] p-5 shadow-xs border border-[#e5e7eb] hover:border-[#22c55e] hover:shadow-md transition-all flex flex-col justify-between gap-4 group"
                >
                  {/* Header Kartu: Icon, Judul, Kandang, Status */}
                  <div className="flex flex-col gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-[16px] bg-[#7cf994]/25 text-[#006e2f] flex items-center justify-center shrink-0 border border-[#7cf994]/30 group-hover:bg-[#006e2f] group-hover:text-white transition-colors">
                          <span className="material-symbols-outlined text-[24px]">{formula.icon || 'grain'}</span>
                        </div>
                        <div className="flex flex-col min-w-0">
                          <h3 className="font-bold text-[15px] text-[#121c2a] truncate group-hover:text-[#006e2f] transition-colors" title={formula.title}>
                            {formula.title}
                          </h3>
                          <p className="text-[12px] text-[#6d7b6c] truncate">
                            {formula.batchInfo}
                          </p>
                        </div>
                      </div>

                      {formula.status === 'layak' ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#7cf994]/40 text-[#007230] text-[10px] font-extrabold border border-[#7cf994] shrink-0 flex items-center gap-1">
                          <span className="material-symbols-outlined text-[13px]" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>
                          <span>{formula.statusLabel || 'Layak SNI'}</span>
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-extrabold border border-amber-300 shrink-0 flex items-center gap-1">
                          <span className="material-symbols-outlined text-[13px]">warning</span>
                          <span>{formula.statusLabel || 'Perlu Koreksi'}</span>
                        </span>
                      )}
                    </div>

                    {/* Kandang & Tanggal Pill */}
                    <div className="flex items-center gap-2 flex-wrap pt-1">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#eff4ff] text-[#006e2f] text-[11px] font-bold border border-[#e6eeff]">
                        <span className="material-symbols-outlined text-[13px]">roofing</span>
                        <span>{kandangStr}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#6d7b6c]">
                        <span className="material-symbols-outlined text-[13px]">calendar_today</span>
                        <span>{formula.timeStr}</span>
                      </span>
                    </div>
                  </div>

                  {/* Komposisi Bahan Baku Ransum (Pills) */}
                  {formula.pills && formula.pills.length > 0 && (
                    <div className="flex flex-col gap-1.5 bg-[#f8f9ff] p-3 rounded-[18px] border border-[#e6eeff]">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#6d7b6c]">
                        Komposisi Ransum:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {formula.pills.map((pill, i) => (
                          <span
                            key={i}
                            className="px-2 py-0.5 rounded-full bg-white text-[#121c2a] text-[11px] font-bold border border-slate-200 shadow-2xs"
                          >
                            {pill}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Metrik Produksi: Bobot, Biaya/kg, Total Biaya */}
                  <div className="grid grid-cols-3 gap-2 py-2 px-3 bg-[#eff4ff] rounded-[16px] border border-[#d9e3f6] text-center">
                    <div className="flex flex-col">
                      <span className="text-[10px] text-[#6d7b6c] font-medium">Total Bobot</span>
                      <span className="text-[13px] font-extrabold text-[#121c2a]">{formula.totalWeight} kg</span>
                    </div>
                    <div className="flex flex-col border-x border-[#d9e3f6]">
                      <span className="text-[10px] text-[#6d7b6c] font-medium">Biaya/kg</span>
                      <span className="text-[13px] font-extrabold text-[#006e2f]">
                        Rp {formula.costPerKg.toLocaleString('id-ID')}
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <span className="text-[10px] text-[#6d7b6c] font-medium">Total Biaya</span>
                      <span className="text-[13px] font-extrabold text-[#121c2a]">
                        Rp {formula.totalCost.toLocaleString('id-ID')}
                      </span>
                    </div>
                  </div>

                  {/* Footer Action Buttons */}
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                    {onViewDetails && (
                      <button
                        type="button"
                        onClick={() => onViewDetails(formula)}
                        className="flex-1 h-9 rounded-full bg-[#eff4ff] hover:bg-[#e6eeff] text-[#121c2a] text-[12px] font-bold transition-all flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]">visibility</span>
                        <span>Detail</span>
                      </button>
                    )}

                    {onRepeatFormula && (
                      <button
                        type="button"
                        onClick={() => onRepeatFormula(formula)}
                        className="flex-1 h-9 rounded-full bg-[#006e2f] hover:bg-[#005524] text-white text-[12px] font-bold shadow-xs active:scale-95 transition-all flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]">replay</span>
                        <span>Pakai Formula</span>
                      </button>
                    )}

                    {onDeleteFormula && (
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`Hapus formula "${formula.title}" dari daftar tersimpan?`)) {
                            onDeleteFormula(formula.id);
                            showToast(`Formula "${formula.title}" dihapus`);
                          }
                        }}
                        title="Hapus Formula"
                        className="w-9 h-9 rounded-full bg-slate-50 hover:bg-red-50 text-slate-400 hover:text-red-600 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                      >
                        <span className="material-symbols-outlined text-[17px]">delete_outline</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* Empty State yang Konsisten dengan Formula Terakhir */
          <div className="bg-white rounded-[24px] p-8 sm:p-12 shadow-xs border border-[#e5e7eb] flex flex-col items-center justify-center text-center gap-4">
            <div className="w-16 h-16 rounded-full bg-[#eff4ff] text-[#006e2f] flex items-center justify-center">
              <span className="material-symbols-outlined text-[32px]">science</span>
            </div>
            <div className="flex flex-col gap-1 max-w-md">
              <h3 className="font-bold text-[18px] text-[#121c2a]">
                Belum Ada Formula Ransum Tersimpan
              </h3>
              <p className="text-[13px] text-[#6d7b6c]">
                {searchQuery
                  ? `Tidak ada formula yang cocok dengan kata kunci "${searchQuery}".`
                  : 'Anda belum menyimpan racikan formula pakan. Mulai buat formula pakan presisi pertama Anda dan simpan ke katalog kandang.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onStartFormulation}
              className="h-11 px-6 rounded-full bg-[#006e2f] hover:bg-[#005524] text-white font-bold text-[13px] flex items-center gap-2 shadow-md transition-all active:scale-95 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[19px]">add</span>
              <span>+ Mulai Racik Formula Baru</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
