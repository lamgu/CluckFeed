import React, { useState, useMemo } from 'react';
import { Ingredient } from '../types';
import { INGREDIENT_NUTRIENT_COLUMNS, NutrientColumnDef } from '../data/sheet1Ingredients';
import { CLUCKFEED_LOGO_URL } from '../components/Header';
import {
  MatrixPreset,
  getStoredMatrixPresets,
  saveMatrixPreset,
  deleteMatrixPreset,
  parseCSVToMatrixOverrides
} from '../data/matrixPresets';

interface WorkflowStep2NutrientsProps {
  ingredients: Ingredient[]; // All ingredients from session
  masterIngredients: Ingredient[]; // Default values from master Matrix Bahan Baku
  customOverrides: Record<string, Record<string, number>>;
  onUpdateNutrient: (ingredientId: string, field: keyof Ingredient, value: number) => void;
  onApplyPreset?: (overrides: Record<string, Record<string, number>>) => void;
  onResetIngredient: (ingredientId: string) => void;
  onResetAll: () => void;
  isCustom: (ingredientId: string) => boolean;
  onNext: () => void;
  onBack: () => void;
  onGoHome?: () => void;
  onSaveAsPreset?: (presetName: string, savedPreset?: MatrixPreset) => Promise<void> | void;
}

export const WorkflowStep2Nutrients: React.FC<WorkflowStep2NutrientsProps> = ({
  ingredients,
  masterIngredients,
  customOverrides,
  onUpdateNutrient,
  onApplyPreset,
  onResetIngredient,
  onResetAll,
  isCustom,
  onNext,
  onBack,
  onGoHome,
  onSaveAsPreset
}) => {
  // Only inspect selected ingredients
  const selectedIngredients = useMemo(() => {
    return ingredients.filter(i => i.selected);
  }, [ingredients]);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeNutrientGroup, setActiveNutrientGroup] = useState<'semua' | 'makro' | 'mineral' | 'asam_amino'>('semua');
  const [inspectDiffId, setInspectDiffId] = useState<string | null>(null);

  // Preset Bahan Baku State
  const [presetsList, setPresetsList] = useState<MatrixPreset[]>(() => getStoredMatrixPresets());
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [showPresetDropdown, setShowPresetDropdown] = useState<boolean>(false);

  // Mode Matriks Nutrisi (In-Page Choice: 'prompt' atau 'custom')
  const [modeChosen, setModeChosen] = useState<'prompt' | 'custom'>('prompt');

  // Modal 2: Alert Simpan ke Preset Baru setelah Custom
  const [showSavePresetModal, setShowSavePresetModal] = useState<boolean>(false);
  const [presetNameInput, setPresetNameInput] = useState<string>('');
  const [isSavingPreset, setIsSavingPreset] = useState<boolean>(false);

  // Modal 3: Impor Bahan Baku (CSV / JSON)
  const [showImportModal, setShowImportModal] = useState<boolean>(false);
  const [importInputText, setImportInputText] = useState<string>('');
  const [importPresetName, setImportPresetName] = useState<string>('');
  const [importError, setImportError] = useState<string | null>(null);

  // Toast feedback state
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const activePreset = useMemo(() => {
    return presetsList.find(p => p.id === activePresetId) || null;
  }, [presetsList, activePresetId]);

  // Handler memilih preset dari dropdown
  const handleSelectPreset = (preset: MatrixPreset) => {
    if (preset.id === 'builtin-default') {
      onResetAll();
      setActivePresetId('builtin-default');
      setShowPresetDropdown(false);
      showToast('✓ Matriks nutrisi dikembalikan ke Standar Bawaan SNI');
      return;
    }

    if (onApplyPreset) {
      onApplyPreset(preset.overrides);
    } else {
      Object.entries(preset.overrides).forEach(([ingId, fields]) => {
        Object.entries(fields).forEach(([f, val]) => {
          onUpdateNutrient(ingId, f as keyof Ingredient, val);
        });
      });
    }

    setActivePresetId(preset.id);
    setShowPresetDropdown(false);
    showToast(`✓ Preset "${preset.name}" berhasil diterapkan ke matriks nutrisi!`);
  };

  // Handler hapus preset kustom
  const handleDeleteCustomPreset = (presetId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    deleteMatrixPreset(presetId);
    const updated = getStoredMatrixPresets();
    setPresetsList(updated);
    if (activePresetId === presetId) {
      setActivePresetId(null);
    }
    showToast('Preset berhasil dihapus');
  };

  // Handler konfirmasi simpan preset
  const handleConfirmSavePreset = async () => {
    setIsSavingPreset(true);
    const pName = presetNameInput.trim() || 'Preset Nutrisi Custom';

    // Rangkum seluruh bahan baku yang dipilih dengan nilai nutrisi yang telah disesuaikan
    const customizedIngredients: Ingredient[] = selectedIngredients.map(ing => {
      const overrides = customOverrides[ing.id] || {};
      return {
        ...ing,
        ...overrides,
        selected: true
      };
    });

    // 1. Simpan ke database preset bahan baku permanen
    const newPreset = saveMatrixPreset(
      pName,
      `${totalCustomCount > 0 ? totalCustomCount : customizedIngredients.length} bahan baku disesuaikan nutrisinya`,
      customOverrides,
      'Preset Mandiri',
      customizedIngredients
    );

    // Refresh list
    setPresetsList(getStoredMatrixPresets());
    setActivePresetId(newPreset.id);

    // 2. Simpan juga ke preset global jika ada callback
    if (onSaveAsPreset) {
      await onSaveAsPreset(pName, newPreset);
    }

    setIsSavingPreset(false);
    setShowSavePresetModal(false);
    showToast(`✓ Preset "${pName}" berhasil disimpan ke Matrix Bahan Baku!`);
    onNext();
  };

  // Handler eksekusi impor CSV
  const handleExecuteImport = () => {
    if (!importInputText.trim()) {
      setImportError('Masukkan teks atau file CSV terlebih dahulu');
      return;
    }

    const { overrides, matchedCount, totalParsed } = parseCSVToMatrixOverrides(
      importInputText,
      masterIngredients
    );

    if (matchedCount === 0) {
      setImportError('Tidak ada nama bahan baku yang cocok dengan database master. Pastikan kolom pertama berisi nama bahan baku (misal: "Jagung", "SBM", "Dedak").');
      return;
    }

    const pName = importPresetName.trim() || `Preset Impor (${matchedCount} Bahan)`;
    const newPreset = saveMatrixPreset(
      pName,
      `Diimpor dari CSV: ${matchedCount} bahan cocok dari ${totalParsed} baris`,
      overrides,
      'Hasil Impor'
    );

    if (onApplyPreset) {
      onApplyPreset(overrides);
    }

    setPresetsList(getStoredMatrixPresets());
    setActivePresetId(newPreset.id);
    setShowImportModal(false);
    setImportInputText('');
    setImportPresetName('');
    setImportError(null);
    showToast(`✓ Berhasil mengimpor & menerapkan preset "${pName}" (${matchedCount} bahan baku cocok)!`);
  };

  // Handler file upload
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!importPresetName) {
      setImportPresetName(file.name.replace(/\.[^/.]+$/, ''));
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      setImportInputText(text);
      setImportError(null);
    };
    reader.readAsText(file);
  };

  // Filter columns based on group
  const displayColumns = useMemo(() => {
    if (activeNutrientGroup === 'semua') return INGREDIENT_NUTRIENT_COLUMNS;
    if (activeNutrientGroup === 'makro') {
      return INGREDIENT_NUTRIENT_COLUMNS.filter(c => c.category === 'energi' || c.category === 'makro');
    }
    return INGREDIENT_NUTRIENT_COLUMNS.filter(c => c.category === activeNutrientGroup);
  }, [activeNutrientGroup]);

  // Filter ingredients by search
  const filteredList = useMemo(() => {
    if (!searchQuery.trim()) return selectedIngredients;
    const q = searchQuery.toLowerCase();
    return selectedIngredients.filter(i =>
      i.name.toLowerCase().includes(q) || (i.subname || '').toLowerCase().includes(q)
    );
  }, [selectedIngredients, searchQuery]);

  // Count total custom modifications
  const totalCustomCount = useMemo(() => {
    return selectedIngredients.filter(i => isCustom(i.id)).length;
  }, [selectedIngredients, isCustom]);

  // Total modified cells
  const totalModifiedCells = useMemo(() => {
    let count = 0;
    for (const ing of selectedIngredients) {
      const overrides = customOverrides[ing.id];
      if (overrides) {
        count += Object.keys(overrides).length;
      }
    }
    return count;
  }, [selectedIngredients, customOverrides]);

  // Helper to get master default value
  const getDefaultVal = (ingId: string, field: keyof Ingredient): number => {
    const master = masterIngredients.find(m => m.id === ingId);
    return Number((master as any)?.[field] ?? 0);
  };

  // Helper to get current effective value
  const getEffectiveVal = (ing: Ingredient, field: keyof Ingredient): number => {
    const override = customOverrides[ing.id]?.[field as string];
    if (override !== undefined) return override;
    return Number((ing as any)?.[field] ?? 0);
  };

  // Check if a specific cell is custom
  const isCellCustom = (ingId: string, field: keyof Ingredient): boolean => {
    return customOverrides[ingId]?.[field as string] !== undefined;
  };

  // Get diffs for inspect modal/accordion
  const selectedDiffs = useMemo(() => {
    if (!inspectDiffId) return [];
    const ing = selectedIngredients.find(i => i.id === inspectDiffId);
    if (!ing) return [];
    const overrides = customOverrides[inspectDiffId] || {};
    return Object.entries(overrides).map(([fieldStr, customVal]) => {
      const field = fieldStr as keyof Ingredient;
      const defaultVal = getDefaultVal(inspectDiffId, field);
      const colDef = INGREDIENT_NUTRIENT_COLUMNS.find(c => c.key === field);
      return {
        field,
        label: colDef?.label || fieldStr,
        unit: colDef?.unit || '%',
        defaultVal,
        customVal,
        diff: Number((customVal - defaultVal).toFixed(3))
      };
    });
  }, [inspectDiffId, selectedIngredients, customOverrides, masterIngredients]);

  return (
    <div className="flex flex-col w-full h-full overflow-hidden bg-[#f9fafb]">
      {/* Workflow Stepper Header */}
      <div className="shrink-0 px-4 sm:px-6 lg:px-8 py-3 bg-white border-b border-[#e6eeff] shadow-xs">
        <div className="max-w-6xl mx-auto w-full">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-[#006e2f] text-white font-label-sm text-[10px] font-bold uppercase tracking-wider">
                Tahap 2 dari 3
              </span>
              <span className="font-headline-sm text-[14px] sm:text-[15px] font-bold text-[#121c2a]">
                Pemeriksaan &amp; Penyesuaian Matriks Nutrisi
              </span>
            </div>

            <div className="flex items-center gap-2">
              {totalCustomCount > 0 ? (
                <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-300 font-label-md text-[11px] font-bold flex items-center gap-1 shadow-2xs">
                  <span className="material-symbols-outlined text-[15px]">edit_note</span>
                  <span>{totalCustomCount} Bahan Disesuaikan ({totalModifiedCells} Nilai Custom)</span>
                </span>
              ) : (
                <span className="px-3 py-1 rounded-full bg-[#7cf994]/40 text-[#007230] font-label-md text-[11px] font-bold flex items-center gap-1 shadow-2xs">
                  <span className="material-symbols-outlined text-[15px]">check_circle</span>
                  <span>Semua Nilai Bawaan (Default Matrix)</span>
                </span>
              )}
            </div>
          </div>

          {/* Stepper Progress Bar (Step 1 & 2 Active) */}
          <div className="grid grid-cols-3 gap-2 w-full">
            <div className="h-2 rounded-full bg-[#22c55e] transition-all"></div>
            <div className="h-2 rounded-full bg-[#22c55e] transition-all"></div>
            <div className="h-2 rounded-full bg-[#d9e3f6] transition-all"></div>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto phone-scrollbar flex flex-col">
        <div className="max-w-6xl mx-auto w-full flex flex-col flex-1 px-4 sm:px-6 lg:px-8 py-4 gap-3.5">
          {modeChosen === 'prompt' ? (
            /* ================= PILIHAN MODE MATRIKS NUTRISI IN-PAGE (TANPA POP-UP BLUR) ================= */
            <div className="w-full bg-white p-6 sm:p-10 rounded-[24px] border border-[#e5e7eb] shadow-sm flex flex-col items-center justify-center text-center my-auto max-w-2xl mx-auto py-10 animate-fadeIn">
              <div className="w-16 h-16 rounded-[22px] bg-[#7cf994]/30 text-[#006e2f] flex items-center justify-center mb-4 border border-[#7cf994]/50 shadow-xs">
                <span className="material-symbols-outlined text-[34px]">science</span>
              </div>
              <span className="px-3 py-1 rounded-full bg-emerald-100 text-[#006e2f] text-[11px] font-bold uppercase tracking-wider mb-2">
                Tahap 2 dari 3
              </span>
              <h2 className="text-[20px] sm:text-[22px] font-extrabold text-[#121c2a] mb-2">
                Pilih Mode Matriks Nutrisi
              </h2>
              <p className="text-[13px] text-[#6d7b6c] max-w-lg leading-relaxed mb-6">
                Tentukan apakah Anda ingin langsung menggunakan nilai nutrisi standar bawaan (Default) atau menyesuaikan (Custom) kandungan nutrisi bahan baku untuk formulasi ini.
              </p>

              <div className="w-full max-w-lg flex flex-col gap-3">
                {/* Pilihan 1: Gunakan Matriks Default */}
                <button
                  type="button"
                  onClick={onNext}
                  className="w-full p-4 rounded-[18px] border-2 border-[#e6eeff] hover:border-[#22c55e] bg-[#f8f9ff] hover:bg-[#eff4ff] flex items-center justify-between gap-3 text-left transition-all cursor-pointer group shadow-2xs hover:shadow-xs"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-full bg-[#7cf994]/40 text-[#006e2f] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                      <span className="material-symbols-outlined text-[24px]">verified</span>
                    </div>
                    <div className="min-w-0">
                      <span className="font-bold text-[14px] text-[#121c2a] block">
                        Gunakan Matriks Default
                      </span>
                      <span className="text-[11px] text-[#6d7b6c] block leading-tight mt-0.5">
                        Nilai bawaan standar lab SNI. Langsung lanjut ke Pengaturan Target (Tahap 3).
                      </span>
                    </div>
                  </div>
                  <span className="material-symbols-outlined text-slate-400 group-hover:text-[#006e2f] group-hover:translate-x-1 transition-all text-[22px] shrink-0">
                    arrow_forward
                  </span>
                </button>

                {/* Pilihan 2: Kustomisasi Nutrisi (Custom) */}
                <button
                  type="button"
                  onClick={() => setModeChosen('custom')}
                  className="w-full p-4 rounded-[18px] border-2 border-[#006e2f] bg-[#7cf994]/15 hover:bg-[#7cf994]/25 flex items-center justify-between gap-3 text-left transition-all cursor-pointer group shadow-2xs hover:shadow-xs"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-full bg-[#006e2f] text-white flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform shadow-xs">
                      <span className="material-symbols-outlined text-[24px]">tune</span>
                    </div>
                    <div className="min-w-0">
                      <span className="font-bold text-[14px] text-[#006e2f] block">
                        Kustomisasi Nutrisi (Custom)
                      </span>
                      <span className="text-[11px] text-[#3d4a3d] block leading-tight mt-0.5">
                        Buka tabel matriks nutrisi untuk memeriksa atau mengubah nilai nutrisi bahan aktif.
                      </span>
                    </div>
                  </div>
                  <span className="material-symbols-outlined text-[#006e2f] group-hover:translate-x-1 transition-all text-[22px] shrink-0">
                    table_chart
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Quick Info & Notice Banner */}
              <div className="w-full bg-[#eff4ff] p-3 rounded-[16px] border border-[#e6eeff] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[12px]">
                <div className="flex items-center gap-2 text-[#3d4a3d] min-w-0">
                  <span className="material-symbols-outlined text-[20px] text-[#006e2f] shrink-0">science</span>
                  <span>
                    Periksa dan sesuaikan kandungan nutrisi bahan baku di bawah sebelum menentukan target. <strong>Perubahan Custom di sini hanya berlaku untuk sesi formulasi aktif ini</strong> dan tidak akan mengubah database master.
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => setModeChosen('prompt')}
                    className="text-[12px] font-bold text-[#006e2f] hover:underline cursor-pointer flex items-center gap-1"
                    title="Ganti mode Default atau Custom"
                  >
                    <span className="material-symbols-outlined text-[16px]">tune</span>
                    <span>Ganti Mode</span>
                  </button>
                  {totalCustomCount > 0 && (
                    <>
                      <span className="text-slate-300">|</span>
                      <button
                        type="button"
                        onClick={onResetAll}
                        className="text-[12px] font-bold text-amber-700 hover:text-amber-900 underline cursor-pointer"
                      >
                        Reset ke Default
                      </button>
                    </>
                  )}
                </div>
              </div>

          {/* Search, Filter Groups & Action Header */}
          <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
            {/* Search Input */}
            <div className="relative flex-1 max-w-sm">
              <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6d7b6c] text-[18px]">
                search
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari bahan terpilih..."
                className="w-full h-10 pl-10 pr-9 rounded-[12px] bg-white border border-[#e5e7eb] shadow-xs text-[#121c2a] placeholder:text-[#9aa599] text-[12px] focus:outline-none focus:border-[#22c55e] transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6d7b6c] hover:text-[#121c2a]"
                >
                  <span className="material-symbols-outlined text-[16px]">close</span>
                </button>
              )}
            </div>

            {/* Action Bar Kanan: Dropdown Preset Bahan Baku & Filter Groups */}
            <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
              {/* Dropdown Preset Bahan Baku */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowPresetDropdown(prev => !prev)}
                  className={`h-10 px-3 sm:px-3.5 rounded-[12px] border text-[12px] font-bold flex items-center gap-2 shadow-xs transition-all cursor-pointer ${
                    activePreset && activePreset.id !== 'builtin-default'
                      ? 'bg-[#7cf994]/25 border-[#22c55e] text-[#006e2f]'
                      : 'bg-white border-[#e5e7eb] hover:border-[#22c55e] text-[#121c2a]'
                  }`}
                  title="Pilih atau terapkan preset matriks nutrisi bahan baku"
                >
                  <span className="material-symbols-outlined text-[18px] text-[#006e2f]">dataset</span>
                  <span className="truncate max-w-[130px] sm:max-w-[170px]">
                    {activePreset ? activePreset.name : 'Preset Bahan Baku'}
                  </span>
                  <span className="material-symbols-outlined text-[16px] text-slate-400">
                    {showPresetDropdown ? 'expand_less' : 'expand_more'}
                  </span>
                </button>

                {/* Dropdown Backdrop to close on outside click */}
                {showPresetDropdown && (
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setShowPresetDropdown(false)}
                  />
                )}

                {/* Dropdown Menu Popover */}
                {showPresetDropdown && (
                  <div className="absolute right-0 sm:left-0 mt-1.5 w-80 sm:w-96 bg-white rounded-[18px] shadow-2xl border border-slate-200 z-50 p-2.5 flex flex-col gap-2 max-h-96 overflow-y-auto phone-scrollbar animate-fadeIn text-left">
                    <div className="flex items-center justify-between pb-1.5 border-b border-slate-100 px-1">
                      <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[16px] text-[#006e2f]">dataset</span>
                        <span className="font-bold text-[12px] text-[#121c2a]">Katalog Preset Bahan Baku</span>
                      </div>
                      <span className="text-[10px] text-[#6d7b6c]">{presetsList.length} Preset</span>
                    </div>

                    {/* Section 1: Preset Rekomendasi / Bawaan */}
                    <div className="flex flex-col gap-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#6d7b6c] px-1 pt-0.5">
                        Standar Lab &amp; Rekomendasi:
                      </span>
                      {presetsList.filter(p => !p.isCustom).map(p => {
                        const isCurrent = activePresetId === p.id || (p.id === 'builtin-default' && !activePresetId && totalCustomCount === 0);
                        return (
                          <div
                            key={p.id}
                            onClick={() => handleSelectPreset(p)}
                            className={`p-2 rounded-[12px] flex items-start justify-between gap-2 cursor-pointer transition-colors ${
                              isCurrent
                                ? 'bg-[#7cf994]/25 border border-[#22c55e]/50 text-[#006e2f]'
                                : 'hover:bg-[#eff4ff] text-[#121c2a]'
                            }`}
                          >
                            <div className="flex flex-col min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-[12px] truncate">{p.name}</span>
                                <span className="px-1.5 py-0.2 rounded-full bg-emerald-100 text-[#007230] text-[9px] font-bold shrink-0">
                                  {p.badge}
                                </span>
                              </div>
                              <p className="text-[10px] text-[#6d7b6c] line-clamp-1 mt-0.5">
                                {p.description}
                              </p>
                            </div>
                            {isCurrent && (
                              <span className="material-symbols-outlined text-[#006e2f] text-[16px] shrink-0 mt-0.5">
                                check
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Section 2: Preset Kustom Pengguna */}
                    {presetsList.some(p => p.isCustom) && (
                      <div className="flex flex-col gap-1 pt-1 border-t border-slate-100">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#006e2f] px-1">
                          Preset Kustom Anda:
                        </span>
                        {presetsList.filter(p => p.isCustom).map(p => {
                          const isCurrent = activePresetId === p.id;
                          return (
                            <div
                              key={p.id}
                              onClick={() => handleSelectPreset(p)}
                              className={`p-2 rounded-[12px] flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                isCurrent
                                  ? 'bg-amber-100 border border-amber-300 text-amber-900'
                                  : 'hover:bg-[#eff4ff] text-[#121c2a]'
                              }`}
                            >
                              <div className="flex flex-col min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-[12px] truncate">{p.name}</span>
                                  <span className="px-1.5 py-0.2 rounded-full bg-amber-200/70 text-amber-900 text-[9px] font-bold shrink-0">
                                    {p.badge || 'Kustom'}
                                  </span>
                                </div>
                                <p className="text-[10px] text-[#6d7b6c] truncate mt-0.5">
                                  {p.description} • {p.createdAt}
                                </p>
                              </div>

                              <button
                                type="button"
                                onClick={(e) => handleDeleteCustomPreset(p.id, e)}
                                title="Hapus preset ini"
                                className="w-6 h-6 rounded-full hover:bg-rose-100 text-slate-400 hover:text-rose-600 flex items-center justify-center shrink-0 transition-colors"
                              >
                                <span className="material-symbols-outlined text-[15px]">delete</span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Section 3: Action Buttons (Impor & Simpan) */}
                    <div className="pt-1.5 border-t border-slate-100 flex flex-col gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setShowPresetDropdown(false);
                          setShowImportModal(true);
                        }}
                        className="w-full py-2 px-2.5 rounded-[10px] bg-[#eff4ff] hover:bg-[#e6eeff] text-[#006e2f] text-[11px] font-bold flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]">upload_file</span>
                        <span>Impor Bahan Baku (File CSV / JSON)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowPresetDropdown(false);
                          setPresetNameInput(`Preset Custom ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}`);
                          setShowSavePresetModal(true);
                        }}
                        className="w-full py-2 px-2.5 rounded-[10px] hover:bg-slate-100 text-[#121c2a] text-[11px] font-bold flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px] text-slate-500">bookmark_add</span>
                        <span>Simpan Matriks Saat Ini sebagai Preset Baru</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Nutrient Group Filter Tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                {[
                  { key: 'semua', label: 'Semua 22 Nutrisi', count: 22 },
                  { key: 'makro', label: 'Energi & Makro', count: 4 },
                  { key: 'mineral', label: 'Mineral', count: 6 },
                  { key: 'asam_amino', label: 'Asam Amino & Lainnya', count: 12 },
                ].map(group => {
                  const isActive = activeNutrientGroup === group.key;
                  return (
                    <button
                      key={group.key}
                      type="button"
                      onClick={() => setActiveNutrientGroup(group.key as any)}
                      className={`whitespace-nowrap px-3 py-1.5 rounded-full text-[12px] font-bold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer ${
                        isActive
                          ? 'bg-[#006e2f] text-white shadow-sm'
                          : 'bg-white text-[#3d4a3d] border border-[#e5e7eb] hover:bg-[#eff4ff]'
                      }`}
                    >
                      <span>{group.label}</span>
                      <span
                        className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                          isActive ? 'bg-white/30 text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {group.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Interactive Nutrients Table */}
          <div className="bg-white rounded-[20px] border border-[#e5e7eb] shadow-xs overflow-hidden flex flex-col">
            <div className="overflow-x-auto phone-scrollbar max-h-[58vh]">
              <table className="w-full border-collapse text-[12px] text-left">
                <thead className="sticky top-0 z-20 bg-[#eff4ff] shadow-xs">
                  <tr className="border-b border-[#e6eeff]">
                    {/* Sticky Column: Bahan Baku */}
                    <th className="p-3 font-bold text-[#121c2a] min-w-[220px] sticky left-0 z-30 bg-[#eff4ff] border-r border-[#e6eeff] shadow-[2px_0_5px_rgba(0,0,0,0.03)]">
                      Bahan Baku ({filteredList.length})
                    </th>

                    {/* Status Source Badge Column */}
                    <th className="p-3 font-semibold text-[#6d7b6c] min-w-[120px] text-center border-r border-[#e6eeff]">
                      Status Sumber
                    </th>

                    {/* Dynamic 22 Nutrient Columns */}
                    {displayColumns.map(col => (
                      <th
                        key={col.key}
                        className="p-3 font-semibold text-[#3d4a3d] min-w-[115px] text-right border-r border-[#e6eeff] whitespace-nowrap"
                        title={col.description}
                      >
                        <div className="flex flex-col items-end">
                          <span className="font-bold text-[11px] text-[#121c2a]">{col.label}</span>
                          <span className="text-[10px] text-[#6d7b6c] font-normal font-mono">({col.unit})</span>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {filteredList.length === 0 ? (
                    <tr>
                      <td colSpan={displayColumns.length + 2} className="p-8 text-center text-slate-400">
                        Tidak ada bahan baku yang dipilih atau cocok dengan pencarian.
                      </td>
                    </tr>
                  ) : (
                    filteredList.map((ing) => {
                      const isIngCustom = isCustom(ing.id);
                      const isInspecting = inspectDiffId === ing.id;

                      return (
                        <tr
                          key={ing.id}
                          className={`transition-colors ${
                            isIngCustom
                              ? 'bg-amber-50/40 hover:bg-amber-50/70'
                              : 'bg-white hover:bg-[#eff4ff]/40'
                          }`}
                        >
                          {/* Sticky Left Column: Ingredient Info */}
                          <td className="p-3 sticky left-0 z-10 bg-inherit border-r border-[#e6eeff] shadow-[2px_0_5px_rgba(0,0,0,0.03)]">
                            <div className="flex items-center gap-2.5">
                              <div
                                className={`w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0 ${
                                  isIngCustom
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-[#7cf994]/30 text-[#006e2f]'
                                }`}
                              >
                                <span className="material-symbols-outlined text-[18px]">
                                  {ing.icon || 'grain'}
                                </span>
                              </div>
                              <div className="min-w-0">
                                <span className="font-bold text-[13px] text-[#121c2a] block truncate">
                                  {ing.name}
                                </span>
                                <span className="text-[10px] text-[#6d7b6c] truncate block">
                                  {ing.subname || 'Bahan baku pakan'}
                                </span>
                              </div>
                            </div>
                          </td>

                          {/* Status Badge: Default vs Custom */}
                          <td className="p-3 text-center border-r border-[#e6eeff]">
                            {isIngCustom ? (
                              <div className="flex items-center justify-center gap-1.5">
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300 shadow-2xs">
                                  <span className="material-symbols-outlined text-[12px]">edit</span>
                                  <span>Custom</span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setInspectDiffId(isInspecting ? null : ing.id)}
                                  className="text-[10px] text-[#006e2f] hover:underline font-semibold"
                                  title="Lihat riwayat perubahan nilai"
                                >
                                  {isInspecting ? 'Tutup' : 'Diff'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onResetIngredient(ing.id)}
                                  className="text-[10px] text-slate-400 hover:text-amber-800"
                                  title="Reset kembali ke default matrix"
                                >
                                  <span className="material-symbols-outlined text-[14px]">replay</span>
                                </button>
                              </div>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-[#007230] border border-emerald-200">
                                <span className="material-symbols-outlined text-[12px]">lock</span>
                                <span>Default</span>
                              </span>
                            )}
                          </td>

                          {/* Editable Nutrient Cells */}
                          {displayColumns.map(col => {
                            const effectiveVal = getEffectiveVal(ing, col.key);
                            const defaultVal = getDefaultVal(ing.id, col.key);
                            const isModified = isCellCustom(ing.id, col.key);

                            return (
                              <td
                                key={col.key}
                                className={`p-2 text-right border-r border-[#e6eeff] transition-colors ${
                                  isModified ? 'bg-amber-100/50' : ''
                                }`}
                              >
                                <div className="flex flex-col items-end gap-0.5">
                                  <div
                                    className={`inline-flex items-center justify-end rounded-[6px] px-1.5 py-0.5 border ${
                                      isModified
                                        ? 'bg-white border-amber-400 ring-1 ring-amber-300'
                                        : 'bg-white border-slate-200 focus-within:border-[#006e2f]'
                                    }`}
                                  >
                                    <input
                                      type="number"
                                      step={col.unit === 'kkal/kg' ? 10 : 0.01}
                                      value={effectiveVal}
                                      onChange={(e) => {
                                        const val = Number(e.target.value) || 0;
                                        onUpdateNutrient(ing.id, col.key, val);
                                      }}
                                      className={`w-16 text-right outline-none font-bold text-[12px] bg-transparent font-mono ${
                                        isModified ? 'text-amber-900' : 'text-[#121c2a]'
                                      }`}
                                    />
                                  </div>

                                  {/* Quick default reference & reset shortcut */}
                                  {isModified && (
                                    <button
                                      type="button"
                                      onClick={() => onUpdateNutrient(ing.id, col.key, defaultVal)}
                                      className="text-[9px] text-amber-700 hover:text-amber-900 font-mono underline"
                                      title={`Nilai default asli: ${defaultVal}. Klik untuk mengembalikan.`}
                                    >
                                      Def: {defaultVal}
                                    </button>
                                  )}
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Inspect Diff Panel (Shown when user clicks 'Diff' on a modified ingredient) */}
          {inspectDiffId && selectedDiffs.length > 0 && (
            <div className="bg-white rounded-[16px] p-4 border border-amber-300 shadow-sm flex flex-col gap-3 animate-fadeIn">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-amber-700 text-[20px]">history_toggle_off</span>
                  <span className="font-bold text-[13px] text-[#121c2a]">
                    Riwayat Perubahan Nilai Nutrisi: {selectedIngredients.find(i => i.id === inspectDiffId)?.name}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onResetIngredient(inspectDiffId)}
                    className="text-[11px] font-bold text-amber-800 hover:underline cursor-pointer"
                  >
                    Reset Bahan Ini ke Default
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectDiffId(null)}
                    className="text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">close</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                {selectedDiffs.map(d => (
                  <div key={d.field} className="bg-amber-50/70 p-2.5 rounded-[10px] border border-amber-200 text-[11px] flex flex-col gap-1">
                    <span className="font-bold text-[#121c2a] truncate">{d.label}</span>
                    <div className="flex items-center justify-between font-mono">
                      <span className="text-slate-500">Default: <strong>{d.defaultVal} {d.unit}</strong></span>
                      <span className="material-symbols-outlined text-[14px] text-amber-700">arrow_forward</span>
                      <span className="text-amber-900 font-bold">Custom: <strong>{d.customVal} {d.unit}</strong></span>
                    </div>
                    <span className={`text-[10px] font-semibold text-right ${d.diff > 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                      Selisih: {d.diff > 0 ? `+${d.diff}` : d.diff} {d.unit}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  </div>

  {/* Pinned Bottom Navigation Bar */}
  <div className="shrink-0 w-full bg-white/95 backdrop-blur-md px-4 sm:px-6 lg:px-8 py-3.5 shadow-[0_-4px_20px_rgba(0,0,0,0.08)] border-t border-[#e6eeff] z-30">
    <div className="max-w-6xl mx-auto w-full flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        {onGoHome && (
          <button
            type="button"
            onClick={onGoHome}
            className="h-12 sm:h-13 px-4 rounded-full bg-[#eff4ff] text-[#121c2a] text-[12px] sm:text-[13px] font-bold flex items-center gap-1.5 hover:bg-[#e6eeff] transition-all cursor-pointer"
            title="Kembali ke Beranda"
          >
            <span className="material-symbols-outlined text-[20px]">home</span>
            <span className="hidden sm:inline">Beranda</span>
          </button>
        )}

        <div className="flex flex-col min-w-0">
          <span className="text-[13px] sm:text-[14px] font-bold text-[#121c2a] truncate">
            {modeChosen === 'prompt'
              ? `${selectedIngredients.length} Bahan Aktif`
              : (totalCustomCount > 0 ? `${totalCustomCount} Bahan Disesuaikan` : `${selectedIngredients.length} Bahan Siap`)}
          </span>
          <span className="text-[11px] text-[#6d7b6c] truncate">
            {modeChosen === 'prompt'
              ? 'Silakan pilih mode matriks nutrisi di atas'
              : (totalCustomCount > 0 ? `${totalModifiedCells} nilai nutrisi telah diubah` : 'Semua nutrisi menggunakan nilai bawaan')}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={modeChosen === 'custom' ? () => setModeChosen('prompt') : onBack}
          className="h-12 sm:h-13 px-5 rounded-full bg-[#eff4ff] text-[#121c2a] text-[12px] sm:text-[13px] font-bold flex items-center gap-1.5 hover:bg-[#e6eeff] transition-all cursor-pointer"
        >
          <span className="material-symbols-outlined text-[19px]">arrow_back</span>
          <span className="hidden sm:inline">Kembali</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (modeChosen === 'prompt') {
              onNext();
            } else if (totalCustomCount > 0) {
              setPresetNameInput(`Preset Custom ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}`);
              setShowSavePresetModal(true);
            } else {
              onNext();
            }
          }}
          className="h-12 sm:h-13 px-6 sm:px-8 rounded-full bg-[#006e2f] hover:bg-[#005524] text-white text-[13px] sm:text-[14px] font-extrabold flex items-center gap-2.5 shadow-md hover:shadow-lg transition-all active:scale-95 cursor-pointer"
        >
          <span className="hidden sm:inline">{modeChosen === 'prompt' ? 'Gunakan Default & Lanjut (3/3)' : 'Lanjut ke Target Nutrisi (3/3)'}</span>
          <span className="sm:hidden">Lanjut (3/3)</span>
          <span className="material-symbols-outlined text-[20px]">arrow_forward</span>
        </button>
      </div>
    </div>
  </div>

      {/* ================= MODAL 2: ALERT SIMPAN KE PRESET BARU SETELAH CUSTOM ================= */}
      {showSavePresetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4 animate-fadeIn">
          <div className="bg-white rounded-[24px] max-w-md w-full p-6 shadow-2xl border border-slate-100 flex flex-col items-center text-center gap-4">
            {/* Logo */}
            <div className="w-14 h-14 rounded-full bg-[#7cf994]/30 flex items-center justify-center">
              <img src={CLUCKFEED_LOGO_URL} alt="CluckFeed Logo" className="h-9 w-auto object-contain" />
            </div>

            <div>
              <h3 className="text-[18px] font-extrabold text-[#121c2a]">
                Simpan ke Preset Baru?
              </h3>
              <p className="text-[12px] text-[#6d7b6c] mt-1 leading-relaxed">
                Anda telah menyesuaikan nilai kandungan nutrisi bahan baku. Apakah matriks nutrisi custom ini ingin disimpan ke preset baru agar dapat digunakan kembali nanti?
              </p>
            </div>

            {/* Input Nama Preset */}
            <div className="w-full text-left">
              <label className="text-[11px] font-bold text-[#3d4a3d] block mb-1">
                Nama Preset Baru:
              </label>
              <input
                type="text"
                value={presetNameInput}
                onChange={e => setPresetNameInput(e.target.value)}
                placeholder="Misal: Preset Lab Jagung 2026"
                className="w-full h-11 px-3.5 rounded-[12px] bg-[#eff4ff] border border-[#e6eeff] text-[13px] font-bold text-[#121c2a] outline-none focus:border-[#006e2f] transition-all"
              />
            </div>

            {/* Tombol Aksi */}
            <div className="w-full flex flex-col gap-2 pt-1">
              <button
                type="button"
                disabled={isSavingPreset}
                onClick={handleConfirmSavePreset}
                className="w-full h-12 rounded-full bg-[#006e2f] hover:bg-[#005524] text-white font-bold text-[13px] flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all active:scale-95 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[19px]">bookmark_add</span>
                <span>{isSavingPreset ? 'Menyimpan...' : 'Simpan ke Preset & Lanjut'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowSavePresetModal(false);
                  onNext();
                }}
                className="w-full h-11 rounded-full bg-[#eff4ff] hover:bg-[#e6eeff] text-[#121c2a] font-bold text-[13px] transition-all cursor-pointer"
              >
                Lanjut Tanpa Simpan
              </button>

              <button
                type="button"
                onClick={() => setShowSavePresetModal(false)}
                className="text-[11px] font-semibold text-[#6d7b6c] hover:text-[#121c2a] underline cursor-pointer mt-1"
              >
                Kembali ke Tabel Nutrisi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL 3: IMPOR BAHAN BAKU (CSV / JSON) ================= */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4 animate-fadeIn">
          <div className="bg-white rounded-[24px] max-w-lg w-full p-6 shadow-2xl border border-slate-100 flex flex-col gap-4 max-h-[90vh] overflow-y-auto phone-scrollbar">
            {/* Header */}
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-full bg-[#7cf994]/40 text-[#006e2f] flex items-center justify-center">
                  <span className="material-symbols-outlined text-[22px]">upload_file</span>
                </div>
                <div>
                  <h3 className="font-bold text-[16px] text-[#121c2a]">
                    Impor Matriks Bahan Baku
                  </h3>
                  <p className="text-[11px] text-[#6d7b6c]">
                    Unggah file CSV atau tempel teks data nutrisi dari lab
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowImportModal(false);
                  setImportError(null);
                }}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            {/* Form & Upload */}
            <div className="flex flex-col gap-3">
              {/* File Upload Button */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[12px] font-bold text-[#121c2a]">
                  Pilih File CSV / Excel:
                </label>
                <label className="flex flex-col items-center justify-center p-4 rounded-[16px] border-2 border-dashed border-[#22c55e]/50 hover:border-[#006e2f] bg-[#f8f9ff] hover:bg-[#eff4ff] cursor-pointer transition-colors group">
                  <span className="material-symbols-outlined text-[32px] text-[#006e2f] group-hover:scale-110 transition-transform">
                    cloud_upload
                  </span>
                  <span className="text-[12px] font-bold text-[#121c2a] mt-1">
                    Klik untuk memilih file CSV
                  </span>
                  <span className="text-[10px] text-[#6d7b6c]">
                    Mendukung format .csv, .tsv, dan .txt
                  </span>
                  <input
                    type="file"
                    accept=".csv, .txt, .tsv"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>

              {/* Input Nama Preset */}
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-bold text-[#121c2a]">
                  Nama Preset Impor:
                </label>
                <input
                  type="text"
                  value={importPresetName}
                  onChange={(e) => setImportPresetName(e.target.value)}
                  placeholder="Misal: Hasil Uji Lab Blitar 2026"
                  className="w-full h-10 px-3.5 rounded-[12px] bg-[#eff4ff] border border-[#e6eeff] text-[12px] font-bold text-[#121c2a] outline-none focus:border-[#006e2f]"
                />
              </div>

              {/* Textarea Paste CSV */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <label className="text-[12px] font-bold text-[#121c2a]">
                    Atau Tempel Teks Data CSV:
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setImportPresetName('Uji Lab Unggas Mandiri');
                      setImportInputText(
                        'Bahan,Energi,Protein,Lemak,Serat,Kalsium,Fosfor,Lysine,Methionine\n' +
                        'Jagung,3380,8.8,3.9,2.1,0.02,0.28,0.25,0.18\n' +
                        'SBM/BK Kedelai,2240,46.5,1.8,5.5,0.29,0.65,2.90,0.65\n' +
                        'Dedak Padi,1650,12.5,12.0,11.5,0.10,1.20,0.55,0.22\n' +
                        'MBM/Tep Daging Tulang,2100,51.0,8.5,2.5,9.80,4.80,2.60,0.70'
                      );
                      setImportError(null);
                    }}
                    className="text-[10px] font-bold text-[#006e2f] hover:underline cursor-pointer"
                  >
                    Gunakan Contoh Format
                  </button>
                </div>
                <textarea
                  rows={4}
                  value={importInputText}
                  onChange={(e) => {
                    setImportInputText(e.target.value);
                    setImportError(null);
                  }}
                  placeholder={'Bahan,Energi,Protein,Lemak,Serat,Kalsium,Fosfor\nJagung,3380,8.8,3.9,2.1,0.02,0.28\nSBM,2240,46.5,1.8,5.5,0.29,0.65'}
                  className="w-full p-3 rounded-[12px] bg-[#eff4ff] border border-[#e6eeff] font-mono text-[11px] text-[#121c2a] outline-none focus:border-[#006e2f] leading-relaxed"
                />
                <span className="text-[10px] text-[#6d7b6c]">
                  Kolom pertama harus berisi nama bahan baku (contoh: Jagung, SBM, Dedak). Kolom berikutnya parameter nutrisi.
                </span>
              </div>

              {/* Error feedback */}
              {importError && (
                <div className="p-2.5 rounded-[10px] bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-medium flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px]">error</span>
                  <span>{importError}</span>
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setShowImportModal(false);
                  setImportError(null);
                }}
                className="flex-1 py-2.5 rounded-full bg-[#eff4ff] hover:bg-[#e6eeff] text-[#121c2a] text-[12px] font-bold transition-all cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleExecuteImport}
                className="flex-1 py-2.5 rounded-full bg-[#006e2f] hover:bg-[#005524] text-white text-[12px] font-bold shadow-md transition-all cursor-pointer active:scale-95 flex items-center justify-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[17px]">download_done</span>
                <span>Terapkan &amp; Simpan</span>
              </button>
            </div>
          </div>
        </div>
      )}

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
