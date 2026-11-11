import React, { useState } from 'react';
import type { Ingredient, CategoryType } from '../types';
import { saveMatrixPreset } from '../data/matrixPresets';
import { EXTENDED_AI_KNOWLEDGE } from '../data/extendedAiKnowledge';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { OfflineAiNotice } from '../components/OfflineAiNotice';
import { estimateNutrientsWithGenAI } from '../services/geminiAi';

export interface EditableIngredientRow {
  id: string;
  name: string;
  category: 'energi' | 'protein' | 'mineral' | 'aditif';
  defaultPrice: number;
  protein: string | number;
  energy: string | number;
  calcium: string | number;
  phosphorus: string | number;
  fat: string | number;
  fiber: string | number;
  pati: string | number;
  moisture: string | number;
  dryMatter: string | number;
  ash: string | number;
  sodium: string | number;
  chloride: string | number;
  lysine: string | number;
  methionine: string | number;
  threonine: string | number;
  tryptophan: string | number;
  isAiFilled: boolean;
}

export interface TambahPresetBahanScreenProps {
  onBack: () => void;
  initialIngredients?: Ingredient[];
  onGoToStep2?: (ingredients: Ingredient[]) => void;
  onSaveSuccess?: () => void;
  onAddIngredientToMaster?: (data: Omit<Ingredient, 'id'>) => Promise<Ingredient>;
}

const createEmptyRow = (idNumber: number): EditableIngredientRow => ({
  id: `row-${idNumber}-${Date.now()}`,
  name: '',
  category: 'energi',
  defaultPrice: 5000,
  protein: '',
  energy: '',
  calcium: '',
  phosphorus: '',
  fat: '',
  fiber: '',
  pati: '',
  moisture: '12',
  dryMatter: '88',
  ash: '4',
  sodium: '0.02',
  chloride: '0.05',
  lysine: '',
  methionine: '',
  threonine: '',
  tryptophan: '',
  isAiFilled: false
});

const convertIngredientsToRows = (ings: Ingredient[]): EditableIngredientRow[] => {
  return ings.map((ing, idx) => ({
    id: ing.id || `row-${idx + 1}-${Date.now()}`,
    name: ing.name,
    category: (['energi', 'protein', 'mineral', 'aditif'].includes(ing.category) ? ing.category : 'energi') as any,
    defaultPrice: Number(ing.currentPrice || ing.defaultPrice) || 5000,
    protein: ing.protein !== undefined ? String(ing.protein) : '',
    energy: ing.energy !== undefined ? String(ing.energy) : '',
    calcium: ing.calcium !== undefined ? String(ing.calcium) : '',
    phosphorus: ing.phosphorus !== undefined ? String(ing.phosphorus) : '',
    fat: ing.fat !== undefined ? String(ing.fat) : '',
    fiber: ing.fiber !== undefined ? String(ing.fiber) : '',
    pati: ing.pati !== undefined ? String(ing.pati) : '',
    moisture: ing.moisture !== undefined ? String(ing.moisture) : '12',
    dryMatter: ing.dryMatter !== undefined ? String(ing.dryMatter) : '88',
    ash: ing.ash !== undefined ? String(ing.ash) : '4',
    sodium: ing.sodium !== undefined ? String(ing.sodium) : '0.02',
    chloride: ing.chloride !== undefined ? String(ing.chloride) : '0.05',
    lysine: ing.lysine !== undefined ? String(ing.lysine) : '',
    methionine: ing.methionine !== undefined ? String(ing.methionine) : '',
    threonine: ing.threonine !== undefined ? String(ing.threonine) : '',
    tryptophan: ing.tryptophan !== undefined ? String(ing.tryptophan) : '',
    isAiFilled: Boolean(ing.isAiFilled)
  }));
};

export const TambahPresetBahanScreen: React.FC<TambahPresetBahanScreenProps> = ({
  onBack,
  initialIngredients,
  onGoToStep2,
  onSaveSuccess,
  onAddIngredientToMaster
}) => {
  const { isOnline } = useOnlineStatus();
  const [presetName, setPresetName] = useState('Preset Mandiri Peternakan');
  const [presetDesc, setPresetDesc] = useState('Matriks bahan baku racikan mandiri dengan nutrisi lab');
  const [rows, setRows] = useState<EditableIngredientRow[]>(() => {
    if (initialIngredients && initialIngredients.length > 0) {
      return convertIngredientsToRows(initialIngredients);
    }
    return [createEmptyRow(1)];
  });

  // Sinkronisasi jika initialIngredients diperbarui (misal penambahan bahan rekomendasi AI dari Tahap 2)
  React.useEffect(() => {
    if (initialIngredients && initialIngredients.length > 0) {
      setRows(convertIngredientsToRows(initialIngredients));
    }
  }, [initialIngredients]);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Tambah 1 baris kosong di bawah tabel
  const handleAddRow = () => {
    setRows(prev => [...prev, createEmptyRow(prev.length + 1)]);
    setValidationError(null);
  };

  // Hapus baris tertentu
  const handleRemoveRow = (id: string) => {
    if (rows.length === 1) {
      showToast('Minimal harus ada 1 baris bahan baku');
      return;
    }
    setRows(prev => prev.filter(r => r.id !== id));
  };

  // Update nilai cell
  const handleCellChange = (id: string, field: keyof EditableIngredientRow, value: any) => {
    setRows(prev => prev.map(r => {
      if (r.id === id) {
        return { ...r, [field]: value };
      }
      return r;
    }));
  };

  // Bantuan AI untuk 1 baris
  const handleAiAutoFillRow = async (rowId: string) => {
    if (!isOnline) {
      showToast('Offline: tidak dapat menggunakan fitur AI');
      return;
    }

    const row = rows.find(r => r.id === rowId);
    if (!row) return;

    const rawName = row.name.trim().toLowerCase();
    if (!rawName) {
      showToast('Ketikkan Nama Bahan Baku terlebih dahulu (misal: "Jagung", "Bungkil Sawit", "Maggot")');
      return;
    }

    setIsAiLoading(true);

    try {
      // 1. Coba cari di knowledge base terlebih dahulu
      let matchKey = Object.keys(EXTENDED_AI_KNOWLEDGE).find(k => rawName.includes(k) || k.includes(rawName));
      let ai = matchKey ? EXTENDED_AI_KNOWLEDGE[matchKey] : null;

      // 2. Jika tidak ada di knowledge base, coba estimasi via Generative AI jika online
      if (!ai) {
        const genAiNutrients = await estimateNutrientsWithGenAI(row.name, row.category);
        if (genAiNutrients) {
          ai = genAiNutrients as any;
        }
      }

      if (ai) {
        setRows(prev => prev.map(r => {
          if (r.id === rowId) {
            return {
              ...r,
              // Jaga nilai wajib jika sudah diisi user, jika kosong isi dari AI
              protein: r.protein !== '' ? r.protein : (ai?.protein ?? ''),
              energy: r.energy !== '' ? r.energy : (ai?.energy ?? ''),
              calcium: r.calcium !== '' ? r.calcium : (ai?.calcium ?? ''),
              phosphorus: r.phosphorus !== '' ? r.phosphorus : (ai?.phosphorus ?? ''),
              // Lengkapi kolom nutrisi lainnya yang belum terisi
              fat: r.fat !== '' ? r.fat : (ai?.fat ?? 1.5),
              fiber: r.fiber !== '' ? r.fiber : (ai?.fiber ?? 4.0),
              pati: r.pati !== '' ? r.pati : (ai?.pati ?? 10.0),
              moisture: r.moisture !== '' ? r.moisture : (ai?.moisture ?? 12.0),
              dryMatter: r.dryMatter !== '' ? r.dryMatter : (ai?.dryMatter ?? 88.0),
              ash: r.ash !== '' ? r.ash : (ai?.ash ?? 5.0),
              sodium: r.sodium !== '' ? r.sodium : (ai?.sodium ?? 0.05),
              chloride: r.chloride !== '' ? r.chloride : (ai?.chloride ?? 0.08),
              lysine: r.lysine !== '' ? r.lysine : (ai?.lysine ?? 0.5),
              methionine: r.methionine !== '' ? r.methionine : (ai?.methionine ?? 0.2),
              threonine: r.threonine !== '' ? r.threonine : (ai?.threonine ?? 0.4),
              tryptophan: r.tryptophan !== '' ? r.tryptophan : (ai?.tryptophan ?? 0.1),
              isAiFilled: true
            };
          }
          return r;
        }));
        showToast(`✨ AI berhasil melengkapi parameter nutrisi untuk "${row.name}"!`);
      } else {
        // AI Estimasi generik berdasarkan kategori
        setRows(prev => prev.map(r => {
          if (r.id === rowId) {
            return {
              ...r,
              fat: r.fat !== '' ? r.fat : 2.5,
              fiber: r.fiber !== '' ? r.fiber : 5.0,
              pati: r.pati !== '' ? r.pati : 15.0,
              moisture: r.moisture !== '' ? r.moisture : 12.0,
              dryMatter: r.dryMatter !== '' ? r.dryMatter : 88.0,
              ash: r.ash !== '' ? r.ash : 4.5,
              sodium: r.sodium !== '' ? r.sodium : 0.05,
              chloride: r.chloride !== '' ? r.chloride : 0.08,
              lysine: r.lysine !== '' ? r.lysine : 0.6,
              methionine: r.methionine !== '' ? r.methionine : 0.25,
              threonine: r.threonine !== '' ? r.threonine : 0.45,
              tryptophan: r.tryptophan !== '' ? r.tryptophan : 0.12,
              isAiFilled: true
            };
          }
          return r;
        }));
        showToast(`✨ AI mengestimasi nutrisi penyeimbang untuk "${row.name}"`);
      }
    } catch (_) {
      showToast('Gagal memproses AI');
    } finally {
      setIsAiLoading(false);
    }
  };

  // Bantuan AI untuk SEMUA baris sekaligus
  const handleAiAutoFillAll = () => {
    if (!isOnline) {
      showToast('Offline: tidak dapat menggunakan fitur AI');
      return;
    }

    setIsAiLoading(true);
    setTimeout(() => {
      setIsAiLoading(false);
      let count = 0;
      setRows(prev => prev.map(r => {
        const rawName = r.name.trim().toLowerCase();
        if (!rawName) return r;
        count++;

        let matchKey = Object.keys(EXTENDED_AI_KNOWLEDGE).find(k => rawName.includes(k) || k.includes(rawName));
        const ai = matchKey ? EXTENDED_AI_KNOWLEDGE[matchKey] : null;

        return {
          ...r,
          protein: r.protein !== '' ? r.protein : (ai?.protein ?? 18.0),
          energy: r.energy !== '' ? r.energy : (ai?.energy ?? 2800),
          calcium: r.calcium !== '' ? r.calcium : (ai?.calcium ?? 0.8),
          phosphorus: r.phosphorus !== '' ? r.phosphorus : (ai?.phosphorus ?? 0.5),
          fat: r.fat !== '' ? r.fat : (ai?.fat ?? 3.0),
          fiber: r.fiber !== '' ? r.fiber : (ai?.fiber ?? 6.0),
          pati: r.pati !== '' ? r.pati : (ai?.pati ?? 20.0),
          moisture: r.moisture !== '' ? r.moisture : (ai?.moisture ?? 12.0),
          dryMatter: r.dryMatter !== '' ? r.dryMatter : (ai?.dryMatter ?? 88.0),
          ash: r.ash !== '' ? r.ash : (ai?.ash ?? 5.0),
          sodium: r.sodium !== '' ? r.sodium : (ai?.sodium ?? 0.05),
          chloride: r.chloride !== '' ? r.chloride : (ai?.chloride ?? 0.08),
          lysine: r.lysine !== '' ? r.lysine : (ai?.lysine ?? 0.7),
          methionine: r.methionine !== '' ? r.methionine : (ai?.methionine ?? 0.28),
          threonine: r.threonine !== '' ? r.threonine : (ai?.threonine ?? 0.5),
          tryptophan: r.tryptophan !== '' ? r.tryptophan : (ai?.tryptophan ?? 0.15),
          isAiFilled: true
        };
      }));

      showToast(`✨ AI berhasil melengkapi nutrisi untuk ${count} bahan baku!`);
    }, 600);
  };

  // Validasi form
  const validateForm = (): boolean => {
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!r.name.trim()) {
        setValidationError(`Baris #${i + 1}: Nama Bahan Baku wajib diisi!`);
        return false;
      }
      if (r.protein === '' || isNaN(Number(r.protein))) {
        setValidationError(`Baris #${i + 1} (${r.name}): Protein Kasar (PK %) wajib diisi angka!`);
        return false;
      }
      if (r.energy === '' || isNaN(Number(r.energy))) {
        setValidationError(`Baris #${i + 1} (${r.name}): Energi Metabolis (EM kkal) wajib diisi angka!`);
        return false;
      }
      if (r.calcium === '' || isNaN(Number(r.calcium))) {
        setValidationError(`Baris #${i + 1} (${r.name}): Kalsium (Ca %) wajib diisi angka!`);
        return false;
      }
      if (r.phosphorus === '' || isNaN(Number(r.phosphorus))) {
        setValidationError(`Baris #${i + 1} (${r.name}): Fosfor (P %) wajib diisi angka!`);
        return false;
      }
    }
    setValidationError(null);
    return true;
  };

  // Konversi rows ke Ingredient[]
  const convertRowsToIngredients = (): Ingredient[] => {
    return rows.map((r, idx) => ({
      id: r.id || `custom-ing-${Date.now()}-${idx}`,
      name: r.name.trim(),
      subname: `Bahan Kustom • ${r.category.toUpperCase()}`,
      category: r.category,
      defaultPrice: Number(r.defaultPrice) || 5000,
      currentPrice: Number(r.defaultPrice) || 5000,
      protein: Number(r.protein) || 0,
      energy: Number(r.energy) || 0,
      calcium: Number(r.calcium) || 0,
      phosphorus: Number(r.phosphorus) || 0,
      fat: Number(r.fat) || 0,
      fiber: Number(r.fiber) || 0,
      pati: Number(r.pati) || 0,
      moisture: Number(r.moisture) || 12,
      dryMatter: Number(r.dryMatter) || 88,
      ash: Number(r.ash) || 4,
      sodium: Number(r.sodium) || 0.02,
      chloride: Number(r.chloride) || 0.05,
      lysine: Number(r.lysine) || 0,
      methionine: Number(r.methionine) || 0,
      metCys: (Number(r.methionine) || 0) * 1.5,
      threonine: Number(r.threonine) || 0,
      tryptophan: Number(r.tryptophan) || 0,
      arginine: 0,
      valine: 0,
      isoleucine: 0,
      leucine: 0,
      choline: 0,
      phosAvailable: (Number(r.phosphorus) || 0) * 0.4,
      inStockKg: 1000,
      icon: 'grain',
      selected: true,
      hasConstraint: false,
      minConstraint: 0,
      maxConstraint: 100
    }));
  };

  // Simpan Preset Bahan Baku
  const handleSavePreset = async () => {
    if (!validateForm()) return;

    const ingList = convertRowsToIngredients();
    const overrides: Record<string, Record<string, number>> = {};

    ingList.forEach((ing) => {
      if (ing.id) {
        overrides[ing.id] = {
          protein: ing.protein ?? 0,
          energy: ing.energy ?? 0,
          calcium: ing.calcium ?? 0,
          phosphorus: ing.phosphorus ?? 0,
          fat: ing.fat ?? 0,
          fiber: ing.fiber ?? 0,
          lysine: ing.lysine ?? 0,
          methionine: ing.methionine ?? 0
        };
      }
    });

    // Simpan ke Master DB jika ada callback
    if (onAddIngredientToMaster) {
      for (const ing of ingList) {
        try {
          await onAddIngredientToMaster(ing as any);
        } catch (e) {
          console.error('Error adding ing to master', e);
        }
      }
    }

    // Simpan ke matrix presets
    const saved = saveMatrixPreset(
      presetName.trim() || 'Preset Bahan Baku Mandiri',
      presetDesc.trim() || `${rows.length} bahan baku kustom terdaftar`,
      overrides,
      'Kustom Peternak',
      ingList
    );

    showToast(`✓ Preset "${saved.name}" berhasil disimpan ke Matrix Bahan Baku & Target!`);
    if (onSaveSuccess) onSaveSuccess();
    setTimeout(() => {
      onBack();
    }, 1200);
  };

  // Navigasi ke Tahap 2 Formulasi
  const handleGoToStep2 = () => {
    if (!validateForm()) return;
    const ingList = convertRowsToIngredients();
    if (onGoToStep2) {
      onGoToStep2(ingList);
    }
  };

  return (
    <div className="flex-1 min-h-0 w-full overflow-y-auto phone-scrollbar bg-[#f9fafb] flex flex-col">
      {/* Top Header Sticky Bar */}
      <div className="bg-white border-b border-[#e6eeff] px-4 sm:px-6 lg:px-8 py-3.5 sticky top-0 z-30 shadow-xs">
        <div className="max-w-7xl mx-auto w-full flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Kembali"
              className="w-10 h-10 -ml-1 flex items-center justify-center rounded-full text-[#121c2a] hover:bg-[#eff4ff] active:scale-95 transition-all cursor-pointer shrink-0"
            >
              <span className="material-symbols-outlined text-[24px]">arrow_back</span>
            </button>
            <div className="flex flex-col min-w-0">
              <h1 className="font-headline-sm text-[16px] sm:text-[18px] font-bold text-[#121c2a] truncate">
                Tambah Preset &amp; Bahan Baku Baru
              </h1>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area - Langsung tampilan tabel saja tanpa nama preset di awal */}
      <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-3 pb-8 flex flex-col gap-3 flex-1">
        {/* AI & Validation Notice */}
        {validationError && (
          <div className="p-3.5 rounded-[16px] bg-rose-50 border border-rose-200 text-rose-800 text-[12px] font-bold flex items-center gap-2 animate-fadeIn">
            <span className="material-symbols-outlined text-[20px] text-rose-600">error</span>
            <span>{validationError}</span>
          </div>
        )}

        {/* Offline AI Warning Notice */}
        {!isOnline && (
          <OfflineAiNotice message="Offline: tidak dapat menggunakan fitur AI" />
        )}

        {/* Banner Sinkronisasi Rekomendasi Bahan dari Tahap 2 */}
        {initialIngredients && initialIngredients.length > 1 && (
          <div className="p-3.5 rounded-[16px] bg-emerald-50 border border-emerald-200 text-emerald-900 text-[12px] flex items-center justify-between gap-3 animate-fadeIn">
            <div className="flex items-center gap-2.5">
              <span className="material-symbols-outlined text-[20px] text-[#006e2f] shrink-0">check_circle</span>
              <div>
                <strong className="font-bold block text-[#006e2f]">Bahan Rekomendasi AI Berhasil Ditambahkan</strong>
                <span className="text-[11px] text-emerald-800">
                  Silakan sesuaikan harga (Rp/kg) atau ubah nama bahan sesuai kondisi pasar Anda, lalu klik tombol <b>Lanjut ke Tahap 2: Pemenuhan Target</b> di bawah.
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleGoToStep2}
              className="px-3.5 py-1.5 rounded-full bg-[#006e2f] hover:bg-[#005524] text-white font-bold text-[11px] shrink-0 shadow-2xs transition-all active:scale-95 cursor-pointer"
            >
              Lanjut ke Tahap 2 →
            </button>
          </div>
        )}

        {/* AI Helper Banner - Ringkas & Hemat Ruang agar Tabel Langsung Terlihat di Atas */}
        <div className={`rounded-[16px] px-3.5 py-2.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 border transition-all ${
          isOnline ? 'bg-[#eff4ff] border-[#d9e3f6]' : 'bg-slate-100 border-slate-200 opacity-80'
        }`}>
          <div className="flex items-center gap-2.5">
            <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 shadow-xs ${
              isOnline ? 'bg-[#006e2f] text-white' : 'bg-slate-300 text-slate-600'
            }`}>
              <span className="material-symbols-outlined text-[18px]">
                {isOnline ? 'psychology' : 'wifi_off'}
              </span>
            </div>
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <span className="font-bold text-[12px] text-[#121c2a]">
                  Bantuan AI Pengisi Nutrisi Otomatis
                </span>
                <span className={`px-2 py-0.2 rounded-full text-[9px] font-bold ${
                  isOnline
                    ? 'bg-emerald-100 text-[#007230]'
                    : 'bg-amber-100 text-amber-900 border border-amber-300'
                }`}>
                  {isOnline ? 'Aktif' : 'Offline: Fitur AI Nonaktif'}
                </span>
              </div>
              <p className="text-[11px] text-[#3d4a3d] leading-tight">
                {isOnline
                  ? 'Isi Nama & 4 nutrisi wajib (PK, EM, Ca, P). Klik tombol AI di baris atau tombol di samping untuk melengkapi nutrisi lab lainnya.'
                  : 'Offline: tidak dapat menggunakan fitur AI. Sambungkan koneksi internet untuk mengaktifkan AI pengisi nutrisi otomatis.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isAiLoading || !isOnline}
            onClick={handleAiAutoFillAll}
            title={!isOnline ? "Offline: tidak dapat menggunakan fitur AI" : "Lengkapi semua nutrisi dengan AI"}
            className={`h-8 px-3.5 rounded-full text-[11px] font-bold flex items-center gap-1.5 shadow-xs transition-all shrink-0 ${
              isOnline
                ? 'bg-[#006e2f] hover:bg-[#005524] text-white active:scale-95 cursor-pointer disabled:opacity-50'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]">auto_awesome</span>
            <span>{isAiLoading ? 'AI Menganalisis...' : 'Lengkapi Semua Nutrisi (AI)'}</span>
          </button>
        </div>

        {/* Tabel Interaktif Tambah Bahan Baku */}
        <div className="bg-white rounded-[22px] border border-[#e5e7eb] shadow-xs overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-[#e5e7eb] bg-slate-50/70 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[#006e2f] text-[20px]">table_chart</span>
              <h3 className="font-bold text-[14px] text-[#121c2a]">
                Tabel Bahan Baku ({rows.length} Baris)
              </h3>
            </div>
          </div>

          {/* Table Container */}
          <div className="overflow-x-auto phone-scrollbar max-h-[55vh]">
            <table className="w-full text-left border-collapse text-[12px]">
              <thead className="bg-[#f8f9ff] text-[#121c2a] font-bold border-b border-[#e5e7eb] sticky top-0 z-10">
                <tr>
                  <th className="py-3 px-3 w-12 text-center">No</th>
                  <th className="py-3 px-3 min-w-[160px]">
                    Nama Bahan <span className="text-rose-600 font-extrabold">*</span>
                  </th>
                  <th className="py-3 px-3 min-w-[110px]">Kategori</th>
                  <th className="py-3 px-3 min-w-[100px]">Harga (Rp)</th>

                  {/* 4 WAJIB DIISI (DIHIGHLIGHT MERAH / HIJAU) */}
                  <th className="py-3 px-3 min-w-[105px] bg-emerald-50 text-[#006e2f] border-x border-emerald-200">
                    <div className="flex items-center gap-1">
                      <span>PK / Protein (%)</span>
                      <span className="text-rose-600 font-extrabold text-[13px]">*</span>
                    </div>
                  </th>
                  <th className="py-3 px-3 min-w-[105px] bg-emerald-50 text-[#006e2f] border-r border-emerald-200">
                    <div className="flex items-center gap-1">
                      <span>EM (kkal/kg)</span>
                      <span className="text-rose-600 font-extrabold text-[13px]">*</span>
                    </div>
                  </th>
                  <th className="py-3 px-3 min-w-[100px] bg-emerald-50 text-[#006e2f] border-r border-emerald-200">
                    <div className="flex items-center gap-1">
                      <span>Kalsium (Ca %)</span>
                      <span className="text-rose-600 font-extrabold text-[13px]">*</span>
                    </div>
                  </th>
                  <th className="py-3 px-3 min-w-[100px] bg-emerald-50 text-[#006e2f] border-r border-emerald-200">
                    <div className="flex items-center gap-1">
                      <span>Fosfor (P %)</span>
                      <span className="text-rose-600 font-extrabold text-[13px]">*</span>
                    </div>
                  </th>

                  {/* NUTRISI LAINNYA (DIBANTU AI) */}
                  <th className="py-3 px-3 min-w-[85px] text-slate-700">Lemak (%)</th>
                  <th className="py-3 px-3 min-w-[85px] text-slate-700">Serat (%)</th>
                  <th className="py-3 px-3 min-w-[85px] text-slate-700">Pati (%)</th>
                  <th className="py-3 px-3 min-w-[85px] text-slate-700">Air (%)</th>
                  <th className="py-3 px-3 min-w-[85px] text-slate-700">Abu (%)</th>
                  <th className="py-3 px-3 min-w-[80px] text-slate-700">Na (%)</th>
                  <th className="py-3 px-3 min-w-[80px] text-slate-700">Cl (%)</th>
                  <th className="py-3 px-3 min-w-[90px] text-slate-700">Lysine (%)</th>
                  <th className="py-3 px-3 min-w-[90px] text-slate-700">Methionine (%)</th>
                  <th className="py-3 px-3 min-w-[90px] text-slate-700">Threonine (%)</th>
                  <th className="py-3 px-3 min-w-[90px] text-slate-700">Tryptophan (%)</th>

                  <th className="py-3 px-3 min-w-[110px] text-center sticky right-0 bg-[#f8f9ff] z-20 shadow-[-4px_0_8px_rgba(0,0,0,0.03)]">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row, index) => (
                  <tr
                    key={row.id}
                    className={`hover:bg-slate-50/80 transition-colors ${
                      row.isAiFilled ? 'bg-[#7cf994]/10' : ''
                    }`}
                  >
                    {/* No */}
                    <td className="py-2.5 px-3 text-center font-bold text-slate-500">
                      {index + 1}
                    </td>

                    {/* Nama Bahan */}
                    <td className="py-2.5 px-3">
                      <input
                        type="text"
                        value={row.name}
                        onChange={e => handleCellChange(row.id, 'name', e.target.value)}
                        placeholder="Misal: Jagung Giling"
                        className="w-full px-2.5 py-1.5 rounded-[8px] bg-[#eff4ff] border border-[#d9e3f6] font-bold text-[#121c2a] outline-none focus:border-[#006e2f] focus:bg-white"
                      />
                    </td>

                    {/* Kategori */}
                    <td className="py-2.5 px-3">
                      <select
                        value={row.category}
                        onChange={e => handleCellChange(row.id, 'category', e.target.value as CategoryType)}
                        className="w-full px-2 py-1.5 rounded-[8px] bg-[#eff4ff] border border-[#d9e3f6] text-[11px] font-semibold text-[#121c2a] outline-none"
                      >
                        <option value="energi">Energi</option>
                        <option value="protein">Protein</option>
                        <option value="mineral">Mineral</option>
                        <option value="aditif">Aditif</option>
                      </select>
                    </td>

                    {/* Harga Default */}
                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        value={row.defaultPrice}
                        onChange={e => handleCellChange(row.id, 'defaultPrice', e.target.value)}
                        className="w-20 px-2 py-1.5 rounded-[8px] bg-[#eff4ff] border border-[#d9e3f6] font-mono text-right outline-none focus:border-[#006e2f]"
                      />
                    </td>

                    {/* 4 WAJIB: PK, EM, Ca, P (Highlighted Columns) */}
                    <td className="py-2.5 px-3 bg-emerald-50/60 border-x border-emerald-100">
                      <input
                        type="number"
                        step="0.1"
                        value={row.protein}
                        onChange={e => handleCellChange(row.id, 'protein', e.target.value)}
                        placeholder="PK %"
                        className="w-20 px-2 py-1.5 rounded-[8px] bg-white border border-[#22c55e] font-mono font-bold text-[#006e2f] text-right outline-none focus:ring-2 focus:ring-[#006e2f]"
                      />
                    </td>

                    <td className="py-2.5 px-3 bg-emerald-50/60 border-r border-emerald-100">
                      <input
                        type="number"
                        step="10"
                        value={row.energy}
                        onChange={e => handleCellChange(row.id, 'energy', e.target.value)}
                        placeholder="kkal"
                        className="w-20 px-2 py-1.5 rounded-[8px] bg-white border border-[#22c55e] font-mono font-bold text-[#006e2f] text-right outline-none focus:ring-2 focus:ring-[#006e2f]"
                      />
                    </td>

                    <td className="py-2.5 px-3 bg-emerald-50/60 border-r border-emerald-100">
                      <input
                        type="number"
                        step="0.01"
                        value={row.calcium}
                        onChange={e => handleCellChange(row.id, 'calcium', e.target.value)}
                        placeholder="Ca %"
                        className="w-18 px-2 py-1.5 rounded-[8px] bg-white border border-[#22c55e] font-mono font-bold text-[#006e2f] text-right outline-none focus:ring-2 focus:ring-[#006e2f]"
                      />
                    </td>

                    <td className="py-2.5 px-3 bg-emerald-50/60 border-r border-emerald-100">
                      <input
                        type="number"
                        step="0.01"
                        value={row.phosphorus}
                        onChange={e => handleCellChange(row.id, 'phosphorus', e.target.value)}
                        placeholder="P %"
                        className="w-18 px-2 py-1.5 rounded-[8px] bg-white border border-[#22c55e] font-mono font-bold text-[#006e2f] text-right outline-none focus:ring-2 focus:ring-[#006e2f]"
                      />
                    </td>

                    {/* NUTRISI LAINNYA (DAPAT DIISI MANUAL ATAU AI) */}
                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        step="0.1"
                        value={row.fat}
                        onChange={e => handleCellChange(row.id, 'fat', e.target.value)}
                        placeholder="0"
                        className="w-16 px-1.5 py-1.5 rounded-[8px] bg-slate-50 border border-slate-200 font-mono text-right text-slate-700 outline-none focus:bg-white"
                      />
                    </td>

                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        step="0.1"
                        value={row.fiber}
                        onChange={e => handleCellChange(row.id, 'fiber', e.target.value)}
                        placeholder="0"
                        className="w-16 px-1.5 py-1.5 rounded-[8px] bg-slate-50 border border-slate-200 font-mono text-right text-slate-700 outline-none focus:bg-white"
                      />
                    </td>

                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        step="0.1"
                        value={row.pati}
                        onChange={e => handleCellChange(row.id, 'pati', e.target.value)}
                        placeholder="0"
                        className="w-16 px-1.5 py-1.5 rounded-[8px] bg-slate-50 border border-slate-200 font-mono text-right text-slate-700 outline-none focus:bg-white"
                      />
                    </td>

                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        step="0.1"
                        value={row.moisture}
                        onChange={e => handleCellChange(row.id, 'moisture', e.target.value)}
                        placeholder="12"
                        className="w-16 px-1.5 py-1.5 rounded-[8px] bg-slate-50 border border-slate-200 font-mono text-right text-slate-700 outline-none focus:bg-white"
                      />
                    </td>

                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        step="0.1"
                        value={row.ash}
                        onChange={e => handleCellChange(row.id, 'ash', e.target.value)}
                        placeholder="4"
                        className="w-16 px-1.5 py-1.5 rounded-[8px] bg-slate-50 border border-slate-200 font-mono text-right text-slate-700 outline-none focus:bg-white"
                      />
                    </td>

                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        step="0.01"
                        value={row.sodium}
                        onChange={e => handleCellChange(row.id, 'sodium', e.target.value)}
                        placeholder="0.02"
                        className="w-16 px-1.5 py-1.5 rounded-[8px] bg-slate-50 border border-slate-200 font-mono text-right text-slate-700 outline-none focus:bg-white"
                      />
                    </td>

                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        step="0.01"
                        value={row.chloride}
                        onChange={e => handleCellChange(row.id, 'chloride', e.target.value)}
                        placeholder="0.05"
                        className="w-16 px-1.5 py-1.5 rounded-[8px] bg-slate-50 border border-slate-200 font-mono text-right text-slate-700 outline-none focus:bg-white"
                      />
                    </td>

                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        step="0.01"
                        value={row.lysine}
                        onChange={e => handleCellChange(row.id, 'lysine', e.target.value)}
                        placeholder="Lys"
                        className="w-16 px-1.5 py-1.5 rounded-[8px] bg-slate-50 border border-slate-200 font-mono text-right text-slate-700 outline-none focus:bg-white"
                      />
                    </td>

                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        step="0.01"
                        value={row.methionine}
                        onChange={e => handleCellChange(row.id, 'methionine', e.target.value)}
                        placeholder="Met"
                        className="w-16 px-1.5 py-1.5 rounded-[8px] bg-slate-50 border border-slate-200 font-mono text-right text-slate-700 outline-none focus:bg-white"
                      />
                    </td>

                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        step="0.01"
                        value={row.threonine}
                        onChange={e => handleCellChange(row.id, 'threonine', e.target.value)}
                        placeholder="Thr"
                        className="w-16 px-1.5 py-1.5 rounded-[8px] bg-slate-50 border border-slate-200 font-mono text-right text-slate-700 outline-none focus:bg-white"
                      />
                    </td>

                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        step="0.01"
                        value={row.tryptophan}
                        onChange={e => handleCellChange(row.id, 'tryptophan', e.target.value)}
                        placeholder="Trp"
                        className="w-16 px-1.5 py-1.5 rounded-[8px] bg-slate-50 border border-slate-200 font-mono text-right text-slate-700 outline-none focus:bg-white"
                      />
                    </td>

                    {/* Aksi Kolom Sticky Right */}
                    <td className="py-2.5 px-3 text-center sticky right-0 bg-white/95 backdrop-blur-xs z-20 shadow-[-4px_0_8px_rgba(0,0,0,0.03)]">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          disabled={!isOnline}
                          onClick={() => {
                            if (!isOnline) {
                              showToast('Offline: tidak dapat menggunakan fitur AI');
                              return;
                            }
                            handleAiAutoFillRow(row.id);
                          }}
                          title={!isOnline ? "Offline: tidak dapat menggunakan fitur AI" : "Lengkapi nutrisi baris ini dengan AI"}
                          className={`px-2 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 transition-all ${
                            isOnline
                              ? 'bg-[#7cf994]/30 hover:bg-[#7cf994]/60 text-[#006e2f] active:scale-90 cursor-pointer'
                              : 'bg-slate-100 text-slate-400 cursor-not-allowed opacity-60'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[14px]">auto_awesome</span>
                          <span>AI</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRemoveRow(row.id)}
                          title="Hapus baris ini"
                          className="w-7 h-7 rounded-full hover:bg-rose-100 text-slate-400 hover:text-rose-600 flex items-center justify-center transition-colors"
                        >
                          <span className="material-symbols-outlined text-[16px]">delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Fixed Sticky Bottom Action Bar: Tambah Bahan Baku (Kiri) dan Simpan Preset + Ke Tahap 2 (Kanan) */}
      <div className="sticky bottom-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#e5e7eb] px-4 sm:px-6 lg:px-8 py-3 shadow-[0_-4px_20px_rgba(0,0,0,0.06)]">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleAddRow}
            className="w-full sm:w-auto h-11 px-5 rounded-full bg-white hover:bg-slate-100 text-[#121c2a] border border-[#d1d5db] text-[12px] sm:text-[13px] font-bold flex items-center justify-center gap-2 shadow-2xs transition-all active:scale-95 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[19px] text-[#006e2f]">add_circle</span>
            <span>+ Tambah Bahan Baku Baru</span>
          </button>

          {/* Tombol Simpan Preset dan Ke Tahap 2 di Pojok Kanan Bawah */}
          <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={handleSavePreset}
              className="flex-1 sm:flex-none h-11 px-5 rounded-full bg-[#eff4ff] hover:bg-[#e6eeff] text-[#006e2f] border border-[#d9e3f6] text-[12px] sm:text-[13px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-95 shadow-2xs"
              title="Simpan preset ini ke database bahan baku"
            >
              <span className="material-symbols-outlined text-[18px]">bookmark_add</span>
              <span>Simpan Preset</span>
            </button>

            <button
              type="button"
              onClick={handleGoToStep2}
              className="flex-1 sm:flex-none h-11 px-6 rounded-full bg-[#006e2f] hover:bg-[#005524] text-white text-[12px] sm:text-[13px] font-extrabold flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all active:scale-95 cursor-pointer"
              title="Lanjut langsung ke Tahap 2 Pemeriksaan Matriks Nutrisi"
            >
              <span>Ke Tahap 2</span>
              <span className="material-symbols-outlined text-[19px]">arrow_forward</span>
            </button>
          </div>
        </div>
      </div>

      {/* Toast Feedback */}
      {toastMessage && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 pointer-events-none transition-all">
          <div className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#27313f] text-white shadow-xl text-[12px] font-medium animate-fadeIn">
            <span className="material-symbols-outlined text-[18px] text-[#6bff8f]">check_circle</span>
            <span>{toastMessage}</span>
          </div>
        </div>
      )}
    </div>
  );
};

