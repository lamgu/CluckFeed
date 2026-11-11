import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import type { Ingredient, CategoryType, PresetItem } from '../types';
import {
  MatrixPreset,
  PresetTargetSpec,
  CustomNutrientDef,
  getStoredMatrixPresets,
  deleteMatrixPreset,
  restoreMatrixPreset,
  parseCSVToMatrixOverrides,
  saveMatrixPreset,
  updateMatrixPreset
} from '../data/matrixPresets';
import { CSV_SHEET1_INGREDIENTS } from '../data/sheet1Ingredients';

interface BahanBakuTargetScreenProps {
  ingredients: Ingredient[];
  onUpdateIngredient: (id: string, data: Partial<Ingredient>) => void;
  onAddIngredient: (data: Omit<Ingredient, 'id'> & { id?: string }) => Promise<Ingredient>;
  onRemoveIngredient: (id: string) => void;
  onNavigateToTambahPreset: () => void;
  onSelectTargetPreset?: (preset: PresetItem) => void;
  onDirtyStateChange?: (isDirty: boolean) => void;
  onRegisterSaveHandler?: (handler: () => void) => void;
}

interface DeletedItemHistory {
  type: 'ingredient' | 'target' | 'preset';
  item: any;
  index?: number;
}

const CATEGORIES: { key: CategoryType; label: string; icon: string; color: string }[] = [
  { key: 'semua', label: 'Semua Kategori', icon: 'apps', color: '' },
  { key: 'energi', label: 'Energi', icon: 'bolt', color: 'text-[#ef9900]' },
  { key: 'protein', label: 'Protein', icon: 'nutrition', color: 'text-[#006e2f]' },
  { key: 'mineral', label: 'Mineral', icon: 'diamond', color: 'text-[#0284c7]' },
  { key: 'aditif', label: 'Aditif & Asam Amino', icon: 'science', color: 'text-[#7c3aed]' },
];

export const BahanBakuTargetScreen: React.FC<BahanBakuTargetScreenProps> = ({
  ingredients: rawIngredients,
  onNavigateToTambahPreset,
  onDirtyStateChange,
  onRegisterSaveHandler
}) => {
  const masterIngredients = rawIngredients && rawIngredients.length > 0 ? rawIngredients : CSV_SHEET1_INGREDIENTS;

  // Dua Box Utama di Atas: 'bahan-baku' (default) atau 'target'
  const [activeBox, setActiveBox] = useState<'bahan-baku' | 'target'>('bahan-baku');

  // Preset Matriks & Target State
  const [presetsList, setPresetsList] = useState<MatrixPreset[]>(() => getStoredMatrixPresets());
  const [selectedPresetId, setSelectedPresetId] = useState<string>('builtin-default');
  const [showPresetDropdown, setShowPresetDropdown] = useState(false);

  // Mode tampilan: Halaman Awal Kartu Preset (false) atau Detail Matriks (true)
  const [isViewingDetail, setIsViewingDetail] = useState<boolean>(false);

  // Modal Alerting Konfirmasi Hapus Preset
  const [presetToDelete, setPresetToDelete] = useState<MatrixPreset | null>(null);

  // Preset yang sedang aktif dari database
  const currentPreset = useMemo(() => {
    return presetsList.find(p => p.id === selectedPresetId) || presetsList[0];
  }, [presetsList, selectedPresetId]);

  // State Data yang Bisa Diedit & Dihapus Langsung di Halaman Ini
  const [editableIngredients, setEditableIngredients] = useState<Ingredient[]>([]);
  const [editableTargets, setEditableTargets] = useState<(PresetTargetSpec & { id: string })[]>([]);
  const [customNutrientCols, setCustomNutrientCols] = useState<CustomNutrientDef[]>([]);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);

  // Undo History Stack untuk Ctrl+Z
  const undoStackRef = useRef<DeletedItemHistory[]>([]);

  // Ref untuk melacak preset mana yang sudah di-load agar tidak ter-reset secara tidak sengaja saat edit/delete
  const loadedPresetIdRef = useRef<string | null>(null);

  // View Mode untuk Bahan Baku: 'cards' atau 'table'
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('table');
  const [activeFilter, setActiveFilter] = useState<CategoryType>('semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({});

  // View Mode & Search untuk Target Nutrisi (Default Tabel)
  const [targetViewMode, setTargetViewMode] = useState<'cards' | 'table'>('table');
  const [targetSearchQuery, setTargetSearchQuery] = useState('');

  // Sorting
  const [sortKey, setSortKey] = useState<keyof Ingredient>('name');
  const [sortAsc, setSortAsc] = useState(true);

  // Modal State
  const [showImportModal, setShowImportModal] = useState(false);
  const [importInputText, setImportInputText] = useState('');
  const [importPresetName, setImportPresetName] = useState('');
  const [importError, setImportError] = useState<string | null>(null);

  // Modal Alerting Konfirmasi Ganti Bahan Baku dari File CSV
  const [showImportConfirmAlert, setShowImportConfirmAlert] = useState(false);
  const [parsedImportData, setParsedImportData] = useState<{
    overrides: Record<string, Record<string, number>>;
    matchedCount: number;
    parsedIngredients: Ingredient[];
  } | null>(null);

  // Toast with interactive Undo button
  const [toast, setToast] = useState<{ message: string; onUndo?: () => void } | null>(null);

  // Pop up Detail pada Tampilan Kartu
  const [detailModalIngredient, setDetailModalIngredient] = useState<Ingredient | null>(null);
  const [detailModalTarget, setDetailModalTarget] = useState<(PresetTargetSpec & { id: string }) | null>(null);

  // Modal Tambah Kandungan Nutrisi Baru & Pop-Up Otomatis Isi Target Nutrisi
  const [showAddNutrientModal, setShowAddNutrientModal] = useState(false);
  const [newNutrientName, setNewNutrientName] = useState('');
  const [newNutrientUnit, setNewNutrientUnit] = useState('%');
  const [newNutrientCategory, setNewNutrientCategory] = useState('Nutrisi Tambahan');
  const [newNutrientDefaultValue, setNewNutrientDefaultValue] = useState<number>(1.0);

  // Pop-up Alerting Otomatis untuk Mengisi Target Nutrisi yang Baru Ditambahkan
  const [pendingNutrientForTargets, setPendingNutrientForTargets] = useState<CustomNutrientDef | null>(null);
  const [targetInputsForNewNutrient, setTargetInputsForNewNutrient] = useState<Record<string, string>>({});

  // Modal Alerting Konfirmasi Simpan sebelum Navigasi Internal (Ganti Preset / Tambah Bahan)
  const [showUnsavedPrompt, setShowUnsavedPrompt] = useState(false);
  const [pendingInternalAction, setPendingInternalAction] = useState<(() => void) | null>(null);

  const showToast = (msg: string) => {
    setToast({ message: msg });
    setTimeout(() => setToast(null), 3500);
  };

  const showToastWithUndo = (msg: string, undoFn: () => void) => {
    setToast({ message: msg, onUndo: undoFn });
    setTimeout(() => setToast(null), 5000);
  };

  // Sinkronisasi data saat berganti preset
  const loadPresetData = useCallback((preset: MatrixPreset) => {
    // 1. Hitung Bahan Baku Awal
    let initialIngs: Ingredient[] = [];
    if (preset.customIngredients && preset.customIngredients.length > 0) {
      initialIngs = JSON.parse(JSON.stringify(preset.customIngredients));
    } else if (preset.overrides && Object.keys(preset.overrides).length > 0) {
      initialIngs = masterIngredients.map(ing => {
        const overrides = preset.overrides[ing.id];
        return overrides ? { ...ing, ...overrides } : { ...ing };
      });
    } else {
      initialIngs = JSON.parse(JSON.stringify(masterIngredients));
    }

    // Deduplikasi bahan baku berdasarkan nama agar tabel selalu bersih
    const seenNames = new Set<string>();
    initialIngs = initialIngs.filter(i => {
      const k = (i.name || '').trim().toLowerCase();
      if (!k || seenNames.has(k)) return false;
      seenNames.add(k);
      return true;
    });

    setEditableIngredients(initialIngs);

    // 2. Hitung Target Awal dengan ID unik yang stabil
    let initialTargets: (PresetTargetSpec & { id: string })[] = [];
    if (preset.targetRows && preset.targetRows.length > 0) {
      initialTargets = preset.targetRows.map((r: any, idx: number) => ({
        id: r.id || `target-row-${idx}-${Date.now()}`,
        phase: r.name ? `${r.name} (${r.ageWeek || 'Umur Pakan'})` : `Target ${idx + 1}`,
        category: (r.category === 'layer' ? 'layer' : 'broiler') as any,
        standardBadge: preset.badge || 'Preset Mandiri',
        pk: r.protein !== undefined ? `${r.protein}%` : '20.0%',
        em: r.energy !== undefined ? `${r.energy} kkal/kg` : '2950 kkal/kg',
        ca: r.calcium !== undefined ? `${r.calcium}%` : '0.90%',
        p: r.phosphorus !== undefined ? `${r.phosphorus}%` : '0.40%',
        fat: r.fat !== undefined ? `${r.fat}%` : '3.0%',
        fiber: r.fiber !== undefined ? `${r.fiber}%` : '5.5%',
        pati: r.pati !== undefined ? `${r.pati}%` : '36.0%',
        moisture: r.moisture !== undefined ? `${r.moisture}%` : '14.0%',
        ash: r.ash !== undefined ? `${r.ash}%` : '8.0%',
        sodium: r.sodium !== undefined ? `${r.sodium}%` : '0.18%',
        chloride: r.chloride !== undefined ? `${r.chloride}%` : '0.20%',
        lys: r.lysine !== undefined ? `${r.lysine}%` : '1.10%',
        met: r.methionine !== undefined ? `${r.methionine}%` : '0.45%',
        threonine: r.threonine !== undefined ? `${r.threonine}%` : '0.78%',
        tryptophan: r.tryptophan !== undefined ? `${r.tryptophan}%` : '0.20%',
        note: `Target spesifikasi pakan ${r.name || ''}`,
        customNutrientTargets: r.customNutrientTargets || {}
      }));
    } else if (preset.targetSpecs && preset.targetSpecs.length > 0) {
      initialTargets = preset.targetSpecs.map((t: any, idx: number) => ({
        ...t,
        id: t.id || `target-spec-${idx}-${Date.now()}`,
        fat: t.fat || '3.0 - 5.0%',
        fiber: t.fiber || '5.0 - 6.0%',
        pati: t.pati || '36.0 - 40.0%',
        moisture: t.moisture || '12.0 - 14.0%',
        ash: t.ash || '6.0 - 8.0%',
        sodium: t.sodium || '0.15 - 0.25%',
        chloride: t.chloride || '0.15 - 0.25%',
        threonine: t.threonine || '0.75 - 0.85%',
        tryptophan: t.tryptophan || '0.18 - 0.22%',
        customNutrientTargets: t.customNutrientTargets || {}
      }));
    } else {
      initialTargets = [
        {
          id: 'target-default-1',
          phase: 'Broiler Starter (0 - 21 Hari)',
          category: 'broiler',
          standardBadge: 'SNI 01-3930-2006',
          pk: '21.0 - 23.0%',
          em: '3.000 kkal/kg',
          ca: '0.90 - 1.10%',
          p: '0.40 - 0.60%',
          fat: '3.0 - 5.0%',
          fiber: '4.0 - 5.0%',
          pati: '37.0%',
          moisture: '14.0%',
          ash: '7.0 - 8.0%',
          sodium: '0.18%',
          chloride: '0.20%',
          lys: '1.10 - 1.20%',
          met: '0.45 - 0.50%',
          threonine: '0.80 - 0.85%',
          tryptophan: '0.20 - 0.22%',
          note: 'Fase pertumbuhan awal dengan kebutuhan protein & energi prima.',
          customNutrientTargets: {}
        },
        {
          id: 'target-default-2',
          phase: 'Broiler Finisher (22 - Panen)',
          category: 'broiler',
          standardBadge: 'SNI 01-3931-2006',
          pk: '19.0 - 21.0%',
          em: '3.100 kkal/kg',
          ca: '0.85 - 1.05%',
          p: '0.35 - 0.55%',
          fat: '3.0 - 5.5%',
          fiber: '5.0 - 5.5%',
          pati: '36.0%',
          moisture: '14.0%',
          ash: '7.0 - 8.0%',
          sodium: '0.18%',
          chloride: '0.20%',
          lys: '0.95 - 1.05%',
          met: '0.38 - 0.42%',
          threonine: '0.72 - 0.78%',
          tryptophan: '0.19 - 0.20%',
          note: 'Fase penggemukan akhir dengan energi metabolis tinggi.',
          customNutrientTargets: {}
        }
      ];
    }
    setEditableTargets(initialTargets);

    // 3. Kolom Nutrisi Kustom
    setCustomNutrientCols(preset.customNutrients ? JSON.parse(JSON.stringify(preset.customNutrients)) : []);
    setHasUnsavedChanges(false);
    undoStackRef.current = [];
  }, [masterIngredients]);

  // Efek memuat data preset HANYA saat selectedPresetId berganti (mencegah bug reset saat edit/delete)
  useEffect(() => {
    if (loadedPresetIdRef.current !== selectedPresetId) {
      loadedPresetIdRef.current = selectedPresetId;
      loadPresetData(currentPreset);
    }
  }, [selectedPresetId, currentPreset, loadPresetData]);

  // Notifikasi dirty state ke parent
  useEffect(() => {
    onDirtyStateChange?.(hasUnsavedChanges);
  }, [hasUnsavedChanges, onDirtyStateChange]);

  // Fungsi Simpan Perubahan Preset Aktif
  const handleSavePresetChanges = useCallback(() => {
    const isBuiltin = currentPreset.id === 'builtin-default';
    const updatedPreset: MatrixPreset = {
      ...currentPreset,
      id: isBuiltin ? `preset-mat-${Date.now()}` : currentPreset.id,
      name: isBuiltin ? `${currentPreset.name} (Tersimpan)` : currentPreset.name,
      badge: isBuiltin ? 'Preset Kustom' : (currentPreset.badge || 'Preset Kustom'),
      isCustom: true,
      customIngredients: editableIngredients,
      targetSpecs: editableTargets,
      customNutrients: customNutrientCols,
      description: `${editableIngredients.length} bahan baku & ${editableTargets.length} target nutrisi`
    };

    updateMatrixPreset(updatedPreset);
    const updatedList = getStoredMatrixPresets();
    setPresetsList(updatedList);
    setSelectedPresetId(updatedPreset.id);
    loadedPresetIdRef.current = updatedPreset.id;
    setHasUnsavedChanges(false);
    onDirtyStateChange?.(false);
    showToast(`✓ Perubahan pada preset "${updatedPreset.name}" berhasil disimpan!`);
  }, [currentPreset, editableIngredients, editableTargets, customNutrientCols, onDirtyStateChange]);

  // Daftarkan save handler ke parent
  useEffect(() => {
    onRegisterSaveHandler?.(handleSavePresetChanges);
  }, [handleSavePresetChanges, onRegisterSaveHandler]);

  // Handler Undo untuk mengembalikan data yang terhapus
  const handleUndo = useCallback(() => {
    if (undoStackRef.current.length === 0) return;
    const last = undoStackRef.current.pop();
    if (!last) return;

    if (last.type === 'ingredient') {
      setEditableIngredients(prev => {
        if (prev.some(i => i.id === last.item.id)) return prev;
        const copy = [...prev];
        if (typeof last.index === 'number' && last.index >= 0 && last.index <= copy.length) {
          copy.splice(last.index, 0, last.item);
          return copy;
        }
        return [last.item, ...copy];
      });
      setHasUnsavedChanges(true);
      showToast(`✓ Bahan baku "${last.item.name}" berhasil dikembalikan (Undo)`);
    } else if (last.type === 'target') {
      setEditableTargets(prev => {
        if (prev.some(t => t.id === last.item.id)) return prev;
        const copy = [...prev];
        if (typeof last.index === 'number' && last.index >= 0 && last.index <= copy.length) {
          copy.splice(last.index, 0, last.item);
          return copy;
        }
        return [...copy, last.item];
      });
      setHasUnsavedChanges(true);
      showToast(`✓ Target "${last.item.phase}" berhasil dikembalikan (Undo)`);
    } else if (last.type === 'preset') {
      restoreMatrixPreset(last.item, last.index);
      const updatedList = getStoredMatrixPresets();
      setPresetsList(updatedList);
      showToast(`✓ Preset "${last.item.name}" berhasil dikembalikan (Undo)`);
    }
  }, []);

  // Keyboard Shortcuts: Ctrl+Shift+S untuk Simpan, Ctrl+Z untuk Undo
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // 1. Ctrl + Shift + S: Simpan Perubahan Langsung
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'S' || e.key === 's')) {
        e.preventDefault();
        handleSavePresetChanges();
        return;
      }

      // 2. Ctrl + Z (tanpa shift): Undo Hapus Data
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 'z' || e.key === 'Z')) {
        const activeEl = document.activeElement;
        const isEditingInput = activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA');
        if (!isEditingInput && undoStackRef.current.length > 0) {
          e.preventDefault();
          handleUndo();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleSavePresetChanges, handleUndo]);

  // Navigasi atau ganti preset dengan alert konfirmasi jika ada perubahan
  const handleSafeSelectPreset = (preset: MatrixPreset) => {
    if (preset.id === selectedPresetId) {
      setShowPresetDropdown(false);
      return;
    }
    if (hasUnsavedChanges) {
      setPendingInternalAction(() => () => {
        setSelectedPresetId(preset.id);
        setShowPresetDropdown(false);
        showToast(`✓ Preset "${preset.name}" dipilih.`);
      });
      setShowUnsavedPrompt(true);
    } else {
      setSelectedPresetId(preset.id);
      setShowPresetDropdown(false);
      showToast(`✓ Preset "${preset.name}" dipilih.`);
    }
  };

  const handleSafeNavigateTambahPreset = () => {
    if (hasUnsavedChanges) {
      setPendingInternalAction(() => () => onNavigateToTambahPreset());
      setShowUnsavedPrompt(true);
    } else {
      onNavigateToTambahPreset();
    }
  };

  // Navigasi memilih preset dari kartu di halaman awal
  const handleSelectPreset = (preset: MatrixPreset) => {
    setSelectedPresetId(preset.id);
    loadedPresetIdRef.current = preset.id;
    loadPresetData(preset);
    setIsViewingDetail(true);
  };

  // Kembali ke halaman pemilihan kartu preset
  const handleBackToPresetCatalog = () => {
    if (hasUnsavedChanges) {
      setPendingInternalAction(() => () => {
        setIsViewingDetail(false);
      });
      setShowUnsavedPrompt(true);
      return;
    }
    setIsViewingDetail(false);
  };

  // Alerting konfirmasi hapus preset
  const handlePromptDeletePreset = (preset: MatrixPreset, e: React.MouseEvent) => {
    e.stopPropagation();
    setPresetToDelete(preset);
  };

  const handleConfirmDeletePreset = () => {
    if (!presetToDelete) return;
    const targetId = presetToDelete.id;
    const idx = presetsList.findIndex(p => p.id === targetId);

    // Simpan ke history undo
    undoStackRef.current.push({
      type: 'preset',
      item: presetToDelete,
      index: idx
    });

    // Hapus dari localStorage & state
    deleteMatrixPreset(targetId);
    setPresetsList(prev => prev.filter(p => p.id !== targetId));

    if (selectedPresetId === targetId) {
      setSelectedPresetId('builtin-default');
      loadedPresetIdRef.current = null;
    }

    const deletedName = presetToDelete.name;
    setPresetToDelete(null);
    showToastWithUndo(`Preset "${deletedName}" berhasil dihapus.`, handleUndo);
  };

  // ================= INLINE EDIT BAHAN BAKU DI TABEL =================
  const handleUpdateIngredientField = (id: string, field: keyof Ingredient, value: any) => {
    setEditableIngredients(prev =>
      prev.map(ing => {
        if (ing.id === id) {
          return { ...ing, [field]: value };
        }
        return ing;
      })
    );
    setHasUnsavedChanges(true);
  };

  const handleUpdateIngredientCustomNutrient = (id: string, nutId: string, value: number) => {
    setEditableIngredients(prev =>
      prev.map(ing => {
        if (ing.id === id) {
          return {
            ...ing,
            [nutId]: value,
            customValues: {
              ...(ing as any).customValues,
              [nutId]: value
            }
          };
        }
        return ing;
      })
    );
    setHasUnsavedChanges(true);
  };

  // Hapus Bahan Baku Langsung dengan Support Undo (Ctrl+Z)
  const handleDeleteIngredientDirect = (id: string, name: string) => {
    const idx = editableIngredients.findIndex(i => i.id === id);
    const itemToDelete = editableIngredients.find(i => i.id === id);
    if (itemToDelete) {
      undoStackRef.current.push({ type: 'ingredient', item: itemToDelete, index: idx });
    }
    setEditableIngredients(prev => prev.filter(ing => ing.id !== id));
    setHasUnsavedChanges(true);
    showToastWithUndo(`Bahan baku "${name}" dihapus.`, handleUndo);
  };

  // ================= INLINE EDIT TARGET DI TABEL =================
  const handleUpdateTargetField = (id: string, field: keyof PresetTargetSpec, value: any) => {
    setEditableTargets(prev =>
      prev.map(t => {
        if (t.id === id) {
          return { ...t, [field]: value };
        }
        return t;
      })
    );
    setHasUnsavedChanges(true);
  };

  const handleUpdateTargetCustomNutrient = (id: string, nutId: string, value: string) => {
    setEditableTargets(prev =>
      prev.map(t => {
        if (t.id === id) {
          return {
            ...t,
            customNutrientTargets: {
              ...(t.customNutrientTargets || {}),
              [nutId]: value
            }
          };
        }
        return t;
      })
    );
    setHasUnsavedChanges(true);
  };

  // Hapus Target Langsung dengan Support Undo (Ctrl+Z)
  const handleDeleteTargetDirect = (id: string, phaseName: string) => {
    const idx = editableTargets.findIndex(t => t.id === id);
    const itemToDelete = editableTargets.find(t => t.id === id);
    if (itemToDelete) {
      undoStackRef.current.push({ type: 'target', item: itemToDelete, index: idx });
    }
    setEditableTargets(prev => prev.filter(t => t.id !== id));
    setHasUnsavedChanges(true);
    showToastWithUndo(`Target "${phaseName}" dihapus.`, handleUndo);
  };

  // ================= TAMBAH BARIS BAHAN BAKU BARU =================
  const handleAddNewIngredientRow = () => {
    const newId = `custom-ing-${Date.now()}`;
    const newIng: Ingredient = {
      id: newId,
      name: 'Bahan Baku Baru',
      subname: 'Bahan Kustom • ENERGI',
      category: 'energi',
      defaultPrice: 5000,
      currentPrice: 5000,
      protein: 0,
      energy: 0,
      calcium: 0,
      phosphorus: 0,
      fat: 0,
      fiber: 0,
      moisture: 12,
      dryMatter: 88,
      ash: 4,
      sodium: 0.02,
      chloride: 0.05,
      lysine: 0,
      methionine: 0,
      threonine: 0,
      tryptophan: 0,
      icon: 'eco',
      inStockKg: 1000,
      selected: true,
      hasConstraint: false
    };
    setEditableIngredients(prev => [newIng, ...prev]);
    setHasUnsavedChanges(true);
    showToast('✓ Baris bahan baku baru ditambahkan ke tabel.');
  };

  // ================= TAMBAH BARIS TARGET NUTRISI BARU =================
  const handleAddNewTargetRow = () => {
    const newId = `target-row-${Date.now()}`;
    const newTarget: PresetTargetSpec & { id: string } = {
      id: newId,
      phase: 'Target Fase Baru',
      category: 'broiler',
      standardBadge: 'Preset Mandiri',
      pk: '20.0 - 22.0%',
      em: '3.000 kkal/kg',
      ca: '0.90 - 1.10%',
      p: '0.40 - 0.60%',
      fat: '3.0 - 5.0%',
      fiber: '3.0 - 5.0%',
      pati: '35.0%',
      moisture: 'maks 12%',
      ash: 'maks 7%',
      sodium: '0.15 - 0.20%',
      chloride: '0.15 - 0.25%',
      lys: '1.05%',
      met: '0.42%',
      threonine: '0.70%',
      tryptophan: '0.18%',
      note: 'Target spesifikasi nutrisi baru',
      customNutrientTargets: {}
    };
    setEditableTargets(prev => [newTarget, ...prev]);
    setHasUnsavedChanges(true);
    showToast('✓ Baris target baru ditambahkan ke tabel.');
  };

  // ================= TAMBAH KANDUNGAN NUTRISI BARU =================
  const handleStartAddNutrient = () => {
    setNewNutrientName('');
    setNewNutrientUnit('%');
    setNewNutrientCategory('Nutrisi Tambahan');
    setNewNutrientDefaultValue(1.0);
    setShowAddNutrientModal(true);
  };

  const handleCommitNewNutrient = () => {
    const trimmed = newNutrientName.trim();
    if (!trimmed) {
      alert('Mohon masukkan nama kandungan nutrisi.');
      return;
    }

    const nutId = `nut_${Date.now()}`;
    const newDef: CustomNutrientDef = {
      id: nutId,
      name: trimmed,
      unit: newNutrientUnit.trim() || '%',
      category: newNutrientCategory,
      defaultValue: Number(newNutrientDefaultValue) || 0
    };

    // 1. Tambahkan kolom ke customNutrientCols
    setCustomNutrientCols(prev => [...prev, newDef]);

    // 2. Berikan nilai default ke setiap bahan baku di editableIngredients
    setEditableIngredients(prev =>
      prev.map(ing => ({
        ...ing,
        [nutId]: newDef.defaultValue,
        customValues: {
          ...(ing as any).customValues,
          [nutId]: newDef.defaultValue
        }
      }))
    );

    // 3. Siapkan input default untuk tiap target spesifikasi
    const initialTargetVals: Record<string, string> = {};
    editableTargets.forEach(t => {
      initialTargetVals[t.id] = `${(newDef.defaultValue || 1.0).toFixed(1)} - ${(Number(newDef.defaultValue || 1.0) * 1.5).toFixed(1)} ${newDef.unit}`;
    });
    setTargetInputsForNewNutrient(initialTargetVals);

    // 4. Tutup modal input nutrisi, switch view ke target, dan buka Alerting Pop-Up Target secara otomatis!
    setShowAddNutrientModal(false);
    setActiveBox('target');
    setPendingNutrientForTargets(newDef);
  };

  // Simpan Target Nutrisi Baru dari Pop-Up Otomatis
  const handleApplyNewNutrientTargets = () => {
    if (!pendingNutrientForTargets) return;
    const nutDef = pendingNutrientForTargets;

    setEditableTargets(prev =>
      prev.map(target => {
        const val = targetInputsForNewNutrient[target.id] || `${nutDef.defaultValue || 1.0} ${nutDef.unit}`;
        return {
          ...target,
          customNutrientTargets: {
            ...(target.customNutrientTargets || {}),
            [nutDef.id]: val
          }
        };
      })
    );

    setHasUnsavedChanges(true);
    setPendingNutrientForTargets(null);
    showToast(`✓ Kandungan "${nutDef.name}" & Target spesifikasinya berhasil ditambahkan ke preset!`);
  };

  // Hapus preset kustom dari catalog
  const handleDeleteCustomPreset = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    deleteMatrixPreset(id);
    const updated = getStoredMatrixPresets();
    setPresetsList(updated);
    if (selectedPresetId === id) {
      setSelectedPresetId('builtin-default');
    }
    showToast('Preset berhasil dihapus.');
  };

  // Eksekusi Validasi Awal Impor CSV -> Membuka Alert Konfirmasi Ganti Bahan Baku
  const handlePreExecuteImport = () => {
    if (!importInputText.trim()) {
      setImportError('Masukkan data CSV atau unggah file terlebih dahulu');
      return;
    }

    const { overrides, matchedCount, parsedIngredients } = parseCSVToMatrixOverrides(
      importInputText,
      masterIngredients
    );

    if (matchedCount === 0 && parsedIngredients.length === 0) {
      setImportError('Tidak ada data bahan baku yang valid dalam file CSV.');
      return;
    }

    setParsedImportData({ overrides, matchedCount, parsedIngredients });
    setImportError(null);
    setShowImportConfirmAlert(true);
  };

  // Konfirmasi Eksekusi Ganti Bahan Baku Preset dari File CSV
  const handleConfirmApplyImport = () => {
    if (!parsedImportData) return;
    const { overrides, matchedCount, parsedIngredients } = parsedImportData;

    if (isViewingDetail && currentPreset) {
      // Ganti bahan baku di preset aktif saat ini
      let newIngredients: Ingredient[] = [];
      if (parsedIngredients && parsedIngredients.length > 0) {
        newIngredients = parsedIngredients;
      } else {
        newIngredients = masterIngredients.map(ing => {
          const ov = overrides[ing.id];
          return ov ? { ...ing, ...ov } : { ...ing };
        });
      }

      setEditableIngredients(newIngredients);
      setHasUnsavedChanges(true);
      setShowImportConfirmAlert(false);
      setShowImportModal(false);
      setImportInputText('');
      setImportPresetName('');
      setParsedImportData(null);
      showToast(`✓ Bahan baku pada preset "${currentPreset.name}" berhasil diganti dengan data file CSV! (${newIngredients.length} bahan)`);
    } else {
      // Jika di halaman katalog awal, buat preset baru
      const pName = importPresetName.trim() || `Impor Baru (${matchedCount || parsedIngredients.length} Bahan)`;
      const newPreset = saveMatrixPreset(
        pName,
        `Diimpor dari CSV: ${matchedCount || parsedIngredients.length} bahan`,
        overrides,
        'Hasil Impor',
        parsedIngredients.length > 0 ? parsedIngredients : undefined
      );

      const updated = getStoredMatrixPresets();
      setPresetsList(updated);
      setSelectedPresetId(newPreset.id);
      loadedPresetIdRef.current = newPreset.id;
      loadPresetData(newPreset);
      setIsViewingDetail(true);
      setShowImportConfirmAlert(false);
      setShowImportModal(false);
      setImportInputText('');
      setImportPresetName('');
      setParsedImportData(null);
      showToast(`✓ Berhasil mengimpor preset "${pName}"!`);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!importPresetName) setImportPresetName(file.name.replace(/\.[^/.]+$/, ''));
    const reader = new FileReader();
    reader.onload = event => {
      setImportInputText(event.target?.result as string);
      setImportError(null);
    };
    reader.readAsText(file);
  };

  // Filter & Search untuk Target Nutrisi
  const filteredTargets = useMemo(() => {
    if (!targetSearchQuery.trim()) return editableTargets;
    const q = targetSearchQuery.toLowerCase();
    return editableTargets.filter(t =>
      t.phase.toLowerCase().includes(q) ||
      t.standardBadge.toLowerCase().includes(q) ||
      (t.note || '').toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q)
    );
  }, [editableTargets, targetSearchQuery]);

  // Filter & Search Bahan Baku
  const filteredIngredients = useMemo(() => {
    return editableIngredients
      .filter(i => activeFilter === 'semua' || i.category === activeFilter)
      .filter(i => {
        if (!searchQuery) return true;
        const q = searchQuery.toLowerCase();
        return i.name.toLowerCase().includes(q) || (i.subname || '').toLowerCase().includes(q);
      })
      .sort((a, b) => {
        const aVal = a[sortKey] ?? 0;
        const bVal = b[sortKey] ?? 0;
        if (typeof aVal === 'string' && typeof bVal === 'string') {
          return sortAsc ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
        }
        return sortAsc ? (Number(aVal) - Number(bVal)) : (Number(bVal) - Number(aVal));
      });
  }, [editableIngredients, activeFilter, searchQuery, sortKey, sortAsc]);

  const toggleExpand = (id: string) => {
    setExpandedCards(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const totalBahan = editableIngredients.length;

  return (
    <div className="flex-1 min-h-0 w-full overflow-y-auto phone-scrollbar bg-[#f9fafb] flex flex-col pb-24 md:pb-16 relative">
      {/* ================= CONTAINER UTAMA (SEJAJAR & UKURAN SAMA PERSIS) ================= */}
      {/* Background abu-abu sama persis dengan halaman, putih hanya untuk navbar atas */}
      <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-4 sm:pt-5 flex flex-col gap-4 flex-1">
        {!isViewingDetail ? (
          /* ================= PAGE PILIH PRESET TERLEBIH DAHULU (KARTU SAJA) ================= */
          <div className="flex flex-col gap-6 w-full animate-fadeIn">
            {/* Top Bar Header & Aksi */}
            <div className="w-full flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex flex-col min-w-0">
                <h1 className="font-headline-sm text-[20px] sm:text-[22px] font-extrabold text-[#121c2a] leading-tight tracking-tight">
                  Pilih Preset Bahan Baku
                </h1>
                <p className="text-[12px] text-[#6d7b6c] mt-0.5">
                  Pilih salah satu preset untuk melihat atau mengelola matriks bahan baku &amp; target nutrisi
                </p>
              </div>

              {/* Action Buttons: Impor File CSV Langsung & Tambah Preset */}
              <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap w-full sm:w-auto justify-start sm:justify-end">
                {/* Tombol Impor File CSV Langsung */}
                <button
                  type="button"
                  onClick={() => setShowImportModal(true)}
                  className="h-10 px-4 rounded-full bg-white hover:bg-slate-50 text-[#006e2f] border border-[#d9e3f6] font-label-md text-[12px] font-extrabold transition-all flex items-center gap-1.5 shadow-xs active:scale-95 shrink-0 cursor-pointer"
                  title="Impor file CSV langsung untuk membuat preset baru"
                >
                  <span className="material-symbols-outlined text-[18px]">upload_file</span>
                  <span>Impor File CSV</span>
                </button>

                {/* Tombol Tambah Preset */}
                <button
                  type="button"
                  onClick={onNavigateToTambahPreset}
                  className="h-10 px-4 rounded-full bg-[#006e2f] hover:bg-[#005524] text-white font-label-md text-[12px] font-extrabold transition-all flex items-center gap-1.5 shadow-xs active:scale-95 shrink-0 cursor-pointer"
                  title="Tambah preset bahan baku dan target baru"
                >
                  <span className="material-symbols-outlined text-[18px]">add_circle</span>
                  <span>+ Tambah Preset</span>
                </button>
              </div>
            </div>

            {/* Grid Kartu Preset (Hanya Nama dan Jumlah Bahan & Target, Tanpa Tambahan Lainnya) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {presetsList.map(p => {
                const bahanCount = p.customIngredients ? p.customIngredients.length : masterIngredients.length;
                const targetCount = p.targetRows?.length || p.targetSpecs?.length || 4;

                return (
                  <div
                    key={p.id}
                    onClick={() => handleSelectPreset(p)}
                    className="p-5 rounded-[22px] bg-white border border-[#e5e7eb] hover:border-[#006e2f] hover:shadow-md transition-all cursor-pointer flex items-center justify-between gap-3 group relative"
                  >
                    <div className="flex flex-col min-w-0 pr-2">
                      <h3 className="font-extrabold text-[15px] sm:text-[16px] text-[#121c2a] group-hover:text-[#006e2f] transition-colors truncate">
                        {p.name}
                      </h3>
                      <p className="text-[12px] text-[#6d7b6c] mt-1 font-medium">
                        {bahanCount} Bahan Baku • {targetCount} Target Nutrisi
                      </p>
                    </div>

                    {/* Tombol Hapus dengan Alerting Confirmation */}
                    <button
                      type="button"
                      onClick={(e) => handlePromptDeletePreset(p, e)}
                      className="w-9 h-9 rounded-full hover:bg-rose-50 text-slate-400 hover:text-rose-600 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                      title="Hapus preset ini"
                    >
                      <span className="material-symbols-outlined text-[19px]">delete</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* ================= DETAIL MATRIKS & TARGET DARI PRESET TERPILIH ================= */
          <div className="flex flex-col gap-4 w-full animate-fadeIn">
            {/* Top Bar Preset Terpilih & Aksi */}
            <div className="w-full flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={handleBackToPresetCatalog}
                  className="h-10 px-3.5 rounded-full bg-white hover:bg-slate-50 text-[#121c2a] border border-[#d9e3f6] text-[12px] font-bold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer shrink-0"
                  title="Kembali ke Halaman Pilih Preset"
                >
                  <span className="material-symbols-outlined text-[18px] text-[#006e2f]">arrow_back</span>
                  <span>Pilih Preset Lain</span>
                </button>

                <div className="flex items-center gap-2 min-w-0">
                  <h1 className="font-headline-sm text-[18px] sm:text-[20px] font-extrabold text-[#121c2a] leading-tight truncate">
                    {currentPreset?.name || 'Default CluckFeed'}
                  </h1>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-[#006e2f] text-[10px] font-bold shrink-0">
                    {currentPreset?.badge || 'Preset'}
                  </span>
                </div>
              </div>

              {/* Action Header: Preset Selector, Tambah Bahan Baku, Impor CSV */}
              <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap w-full sm:w-auto justify-end">
                {/* Dropdown Preset Terpilih */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowPresetDropdown(prev => !prev)}
                    className="h-10 px-3.5 rounded-full bg-white hover:bg-slate-50 text-[#006e2f] border border-[#d9e3f6] text-[12px] font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
                    title="Ganti Preset Bahan Baku & Target"
                  >
                    <span className="material-symbols-outlined text-[17px]">dataset</span>
                    <span className="truncate max-w-[130px] sm:max-w-[180px]">
                      {currentPreset?.name || 'Pilih Preset'}
                    </span>
                    <span className="material-symbols-outlined text-[15px] text-slate-400">arrow_drop_down</span>
                  </button>

                  {/* Backdrop */}
                  {showPresetDropdown && (
                    <div className="fixed inset-0 z-40" onClick={() => setShowPresetDropdown(false)} />
                  )}

                  {/* Menu Popover */}
                  {showPresetDropdown && (
                    <div className="absolute right-0 mt-1.5 w-80 bg-white rounded-[18px] shadow-2xl border border-slate-200 z-50 p-2.5 flex flex-col gap-1.5 max-h-96 overflow-y-auto phone-scrollbar animate-fadeIn text-left">
                      <div className="flex items-center justify-between pb-1.5 border-b border-slate-100 px-1">
                        <span className="font-bold text-[12px] text-[#121c2a]">Katalog Preset Bahan &amp; Target</span>
                        <span className="text-[10px] text-[#6d7b6c]">{presetsList.length} Tersedia</span>
                      </div>

                      <div className="flex flex-col gap-1">
                        {presetsList.map(p => {
                          const isCurrent = selectedPresetId === p.id;
                          return (
                            <div
                              key={p.id}
                              onClick={() => handleSafeSelectPreset(p)}
                              className={`p-2 rounded-[12px] flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                isCurrent
                                  ? 'bg-[#7cf994]/25 border border-[#22c55e]/50 text-[#006e2f]'
                                  : 'hover:bg-[#eff4ff] text-[#121c2a]'
                              }`}
                            >
                              <div className="flex flex-col min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-[12px] truncate">{p.name}</span>
                                  <span className="px-1.5 py-0.2 rounded-full bg-emerald-100 text-[#007230] text-[9px] font-bold shrink-0">
                                    {p.badge}
                                  </span>
                                </div>
                                <span className="text-[10px] text-[#6d7b6c] truncate mt-0.5">{p.description}</span>
                              </div>

                              {p.isCustom && (
                                <button
                                  type="button"
                                  onClick={(e) => handleDeleteCustomPreset(p.id, e)}
                                  className="w-6 h-6 rounded-full hover:bg-rose-100 text-slate-400 hover:text-rose-600 flex items-center justify-center shrink-0"
                                  title="Hapus preset"
                                >
                                  <span className="material-symbols-outlined text-[15px]">delete</span>
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <div className="pt-1.5 border-t border-slate-100 flex flex-col gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setShowPresetDropdown(false);
                            handleSafeNavigateTambahPreset();
                          }}
                          className="w-full py-1.5 px-2.5 rounded-[10px] bg-[#006e2f] hover:bg-[#005524] text-white text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[15px]">add</span>
                          <span>Tambah Preset Baru (Halaman Baru)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowPresetDropdown(false);
                            setShowImportModal(true);
                          }}
                          className="w-full py-1.5 px-2.5 rounded-[10px] bg-[#eff4ff] hover:bg-[#e6eeff] text-[#006e2f] text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[15px]">upload_file</span>
                          <span>Impor File CSV Bahan Baku</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Tombol Impor File CSV Langsung */}
                <button
                  type="button"
                  onClick={() => setShowImportModal(true)}
                  className="h-10 px-3.5 rounded-full bg-white hover:bg-slate-50 text-[#006e2f] border border-[#d9e3f6] text-[12px] font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs shrink-0"
                  title="Impor file CSV langsung"
                >
                  <span className="material-symbols-outlined text-[18px]">upload_file</span>
                  <span>Impor CSV</span>
                </button>
              </div>
            </div>

        {/* ================= DUA BOX PILIHAN UTAMA (UKURAN SAMA & SEJAJAR) ================= */}
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* BOX 1: BAHAN BAKU */}
          <div
            onClick={() => setActiveBox('bahan-baku')}
            className={`rounded-[20px] p-4 sm:p-4.5 flex items-center justify-between gap-3.5 cursor-pointer transition-all border-2 relative overflow-hidden min-h-[82px] ${
              activeBox === 'bahan-baku'
                ? 'bg-[#006e2f] border-[#006e2f] text-white shadow-md'
                : 'bg-white border-[#e5e7eb] hover:border-[#22c55e]/50 text-[#121c2a] hover:shadow-xs'
            }`}
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className={`w-12 h-12 rounded-[16px] flex items-center justify-center shrink-0 transition-colors ${
                  activeBox === 'bahan-baku'
                    ? 'bg-white/20 text-[#7cf994]'
                    : 'bg-[#7cf994]/30 text-[#006e2f]'
                }`}
              >
                <span className="material-symbols-outlined text-[28px]">grain</span>
              </div>
              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="font-extrabold text-[16px] sm:text-[17px] tracking-tight">
                    Bahan Baku
                  </h2>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      activeBox === 'bahan-baku'
                        ? 'bg-white/25 text-white'
                        : 'bg-emerald-100 text-[#007230]'
                    }`}
                  >
                    {totalBahan} Bahan Terdaftar
                  </span>
                </div>
                <p
                  className={`text-[12px] truncate mt-0.5 ${
                    activeBox === 'bahan-baku' ? 'text-white/85' : 'text-[#6d7b6c]'
                  }`}
                >
                  Matriks Nutrisi Lab, Stok &amp; Harga Master
                </p>
              </div>
            </div>

            <div className="shrink-0 flex items-center">
              <span
                className={`material-symbols-outlined text-[24px] ${
                  activeBox === 'bahan-baku' ? 'text-white' : 'text-slate-300'
                }`}
              >
                {activeBox === 'bahan-baku' ? 'check_circle' : 'radio_button_unchecked'}
              </span>
            </div>
          </div>

          {/* BOX 2: TARGET */}
          <div
            onClick={() => setActiveBox('target')}
            className={`rounded-[20px] p-4 sm:p-4.5 flex items-center justify-between gap-3.5 cursor-pointer transition-all border-2 relative overflow-hidden min-h-[82px] ${
              activeBox === 'target'
                ? 'bg-[#006e2f] border-[#006e2f] text-white shadow-md'
                : 'bg-white border-[#e5e7eb] hover:border-[#22c55e]/50 text-[#121c2a] hover:shadow-xs'
            }`}
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className={`w-12 h-12 rounded-[16px] flex items-center justify-center shrink-0 transition-colors ${
                  activeBox === 'target'
                    ? 'bg-white/20 text-[#7cf994]'
                    : 'bg-[#7cf994]/30 text-[#006e2f]'
                }`}
              >
                <span className="material-symbols-outlined text-[28px]">track_changes</span>
              </div>
              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="font-extrabold text-[16px] sm:text-[17px] tracking-tight">
                    Target Nutrisi
                  </h2>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      activeBox === 'target'
                        ? 'bg-white/25 text-white'
                        : 'bg-emerald-100 text-[#007230]'
                    }`}
                  >
                    {editableTargets.length} Fase Standar
                  </span>
                </div>
                <p
                  className={`text-[12px] truncate mt-0.5 ${
                    activeBox === 'target' ? 'text-white/85' : 'text-[#6d7b6c]'
                  }`}
                >
                  Target SNI &amp; Strain Ayam ({currentPreset?.name})
                </p>
              </div>
            </div>

            <div className="shrink-0 flex items-center">
              <span
                className={`material-symbols-outlined text-[24px] ${
                  activeBox === 'target' ? 'text-white' : 'text-slate-300'
                }`}
              >
                {activeBox === 'target' ? 'check_circle' : 'radio_button_unchecked'}
              </span>
            </div>
          </div>
        </section>

        {/* ================= KONTEN TAMPILAN SESUAI BOX TERPILIH ================= */}

        {/* 1. TAMPILAN JIKA BOX "BAHAN BAKU" TERPILIH */}
        {activeBox === 'bahan-baku' && (
          <div className="flex flex-col gap-4 animate-fadeIn">
            {/* Toolbar: Search & Tombol Simpan Perubahan di sebelah Switcher Kartu / Tabel */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-1 max-w-md bg-white rounded-[14px] border border-[#e5e7eb] px-3.5 py-2 shadow-xs">
                <span className="material-symbols-outlined text-[18px] text-[#6d7b6c]">search</span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Cari bahan baku (Jagung, SBM, MBM, Dedak)..."
                  className="flex-1 outline-none bg-transparent text-[12px] text-[#121c2a] placeholder:text-[#aab4aa]"
                />
                {searchQuery && (
                  <button onClick={() => setSearchQuery('')} className="text-slate-400 hover:text-slate-600">
                    <span className="material-symbols-outlined text-[16px]">close</span>
                  </button>
                )}
              </div>

              {/* ACTION GROUP: Simpan Perubahan + View Switcher Kartu vs Tabel */}
              <div className="flex items-center gap-2 self-end sm:self-center flex-wrap">
                {/* Tombol Simpan Perubahan (Clean, Biasa Saja, dengan Tooltip Ctrl+Shift+S) */}
                <div className="relative group">
                  <button
                    type="button"
                    onClick={handleSavePresetChanges}
                    className={`h-9 px-3.5 rounded-full font-bold text-[12px] flex items-center gap-1.5 transition-all cursor-pointer shadow-xs active:scale-95 ${
                      hasUnsavedChanges
                        ? 'bg-[#006e2f] hover:bg-[#005524] text-white'
                        : 'bg-white hover:bg-slate-50 text-[#121c2a] border border-[#e5e7eb]'
                    }`}
                    title="Simpan Perubahan (Ctrl + Shift + S)"
                  >
                    <span className={`material-symbols-outlined text-[17px] ${hasUnsavedChanges ? 'text-[#7cf994]' : 'text-[#006e2f]'}`}>
                      save
                    </span>
                    <span>Simpan Perubahan</span>
                    {hasUnsavedChanges && (
                      <span className="w-2 h-2 rounded-full bg-amber-400" />
                    )}
                  </button>

                  {/* Tooltip on hover */}
                  <div className="absolute bottom-full mb-1.5 left-1/2 -translate-x-1/2 hidden group-hover:flex items-center gap-1 px-2.5 py-1 bg-[#121c2a] text-white text-[11px] rounded-[8px] whitespace-nowrap shadow-lg z-50 pointer-events-none">
                    <span className="font-mono bg-white/20 px-1 py-0.5 rounded text-[10px]">Ctrl+Shift+S</span>
                    <span>untuk save langsung</span>
                  </div>
                </div>

                {/* View Switcher: Kartu vs Tabel */}
                <div className="bg-[#eff4ff] p-1 rounded-full border border-[#e6eeff] flex items-center">
                  <button
                    type="button"
                    onClick={() => setViewMode('cards')}
                    className={`px-3 py-1 rounded-full text-[12px] font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      viewMode === 'cards'
                        ? 'bg-[#006e2f] text-white shadow-xs'
                        : 'text-[#6d7b6c] hover:text-[#121c2a]'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">grid_view</span>
                    <span>Kartu</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('table')}
                    className={`px-3 py-1 rounded-full text-[12px] font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      viewMode === 'table'
                        ? 'bg-[#006e2f] text-white shadow-xs'
                        : 'text-[#6d7b6c] hover:text-[#121c2a]'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">table_chart</span>
                    <span>Tabel Matrix</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Category Filter Chips */}
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {CATEGORIES.map(cat => {
                const count = editableIngredients.filter(i => cat.key === 'semua' || i.category === cat.key).length;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => setActiveFilter(cat.key)}
                    className={`whitespace-nowrap flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-label-md text-[12px] transition-all shadow-xs cursor-pointer ${
                      activeFilter === cat.key
                        ? 'bg-[#22c55e] text-white font-bold'
                        : 'bg-white text-[#3d4a3d] border border-[#e5e7eb] hover:bg-[#eff4ff]'
                    }`}
                  >
                    <span className={`material-symbols-outlined text-[15px] ${activeFilter === cat.key ? 'text-white' : cat.color}`}>
                      {cat.icon}
                    </span>
                    <span>{cat.label}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                        activeFilter === cat.key ? 'bg-white/30 text-white' : 'bg-slate-100 text-[#3d4a3d]'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* VIEW MODE 1: KARTU BAHAN BAKU */}
            {viewMode === 'cards' && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {filteredIngredients.length === 0 ? (
                  <div className="col-span-full py-16 flex flex-col items-center justify-center text-center bg-white rounded-[24px] border border-dashed border-[#d1d5db] p-8 shadow-xs">
                    <span className="material-symbols-outlined text-[36px] text-slate-400 mb-2">grain</span>
                    <h3 className="font-bold text-[16px] text-slate-800">Bahan Baku Tidak Ditemukan</h3>
                    <p className="text-slate-500 text-[12px] mt-1">Coba sesuaikan kata kunci pencarian atau tambah bahan baru.</p>
                  </div>
                ) : (
                  filteredIngredients.map(ing => {
                    const isExpanded = !!expandedCards[ing.id];
                    return (
                      <div
                        key={ing.id}
                        className="bg-white rounded-[22px] p-4 shadow-xs border border-[#e5e7eb] flex flex-col justify-between transition-all duration-200 hover:shadow-md hover:border-[#22c55e]/50"
                      >
                        <div className="flex flex-col gap-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className={`w-11 h-11 rounded-[14px] flex items-center justify-center shrink-0 ${
                                  ing.category === 'energi' ? 'bg-amber-100 text-amber-800' :
                                  ing.category === 'protein' ? 'bg-[#7cf994]/30 text-[#006e2f]' :
                                  ing.category === 'mineral' ? 'bg-blue-100 text-blue-800' :
                                  'bg-purple-100 text-purple-800'
                                }`}
                              >
                                <span className="material-symbols-outlined text-[22px]">
                                  {ing.icon || 'grain'}
                                </span>
                              </div>
                              <div className="min-w-0">
                                <h4 className="font-bold text-[14px] text-[#121c2a] truncate">{ing.name}</h4>
                                <span className="text-[10px] text-[#6d7b6c] block truncate">{ing.subname || ing.category}</span>
                              </div>
                            </div>
                            <span className="font-mono font-bold text-[13px] text-[#006e2f] shrink-0">
                              Rp {(ing.currentPrice || ing.defaultPrice).toLocaleString('id-ID')}/kg
                            </span>
                          </div>

                          {/* 4 Nutrisi Utama */}
                          <div className="grid grid-cols-2 gap-1.5 bg-[#f8f9ff] p-2.5 rounded-[14px] border border-[#e6eeff] text-[11px]">
                            <div><span className="text-[#6d7b6c]">PK (Protein):</span> <strong className="text-[#006e2f]">{ing.protein}%</strong></div>
                            <div><span className="text-[#6d7b6c]">EM (Energi):</span> <strong className="text-[#006e2f]">{ing.energy} kkal</strong></div>
                            <div><span className="text-[#6d7b6c]">Kalsium (Ca):</span> <strong>{ing.calcium}%</strong></div>
                            <div><span className="text-[#6d7b6c]">Fosfor (P):</span> <strong>{ing.phosphorus}%</strong></div>
                          </div>

                          {/* Expanded Nutrisi Lengkap */}
                          {isExpanded && (
                            <div className="grid grid-cols-2 gap-1 pt-2 border-t border-slate-100 text-[10px] text-slate-600 font-mono">
                              <div>Lemak: <strong>{ing.fat ?? 0}%</strong></div>
                              <div>Serat: <strong>{ing.fiber ?? 0}%</strong></div>
                              <div>Kadar Air: <strong>{ing.moisture ?? 12}%</strong></div>
                              <div>Abu: <strong>{ing.ash ?? 0}%</strong></div>
                              <div>Lysine: <strong>{ing.lysine ?? 0}%</strong></div>
                              <div>Methionine: <strong>{ing.methionine ?? 0}%</strong></div>
                              {customNutrientCols.map(cn => {
                                const val = (ing as any)[cn.id] ?? (ing as any).customValues?.[cn.id] ?? cn.defaultValue ?? 0;
                                return (
                                  <div key={cn.id} className="text-emerald-800 font-bold">
                                    {cn.name}: <strong>{val} {cn.unit}</strong>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* Footer Card: Lihat Detail Pop-up & Hapus */}
                        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => setDetailModalIngredient(ing)}
                            className="text-[11px] font-bold text-[#006e2f] hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[16px]">visibility</span>
                            <span>Detail Nutrisi</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteIngredientDirect(ing.id, ing.name)}
                            className="w-7 h-7 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center transition-all cursor-pointer"
                            title="Hapus Bahan Baku (Bisa di-Undo)"
                          >
                            <span className="material-symbols-outlined text-[15px]">delete</span>
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* VIEW MODE 2: TABEL MATRIKS BAHAN BAKU (INTERAKTIF & INLINE EDIT LANGSUNG DI TABEL TANPA POP UP) */}
            {viewMode === 'table' && (
              <div className="bg-white rounded-[22px] border border-[#e5e7eb] shadow-xs overflow-hidden flex flex-col">
                <div className="overflow-x-auto phone-scrollbar max-h-[62vh]">
                  <table className="w-full text-left border-collapse text-[12px]">
                    <thead className="bg-[#f8f9ff] text-[#121c2a] font-bold border-b border-[#e5e7eb] sticky top-0 z-10 select-none">
                      <tr>
                        <th className="py-3 px-3 min-w-[170px]">Nama Bahan Baku</th>
                        <th className="py-3 px-3 min-w-[100px]">Kategori</th>
                        <th className="py-3 px-3 min-w-[100px] text-right">Harga (Rp)</th>
                        <th className="py-3 px-3 min-w-[90px] text-right text-[#006e2f] bg-emerald-50/60">PK (%)</th>
                        <th className="py-3 px-3 min-w-[95px] text-right text-[#006e2f] bg-emerald-50/60">EM (kkal)</th>
                        <th className="py-3 px-3 min-w-[85px] text-right text-[#006e2f] bg-emerald-50/60">Ca (%)</th>
                        <th className="py-3 px-3 min-w-[85px] text-right text-[#006e2f] bg-emerald-50/60">P (%)</th>
                        <th className="py-3 px-3 min-w-[75px] text-right">Lemak</th>
                        <th className="py-3 px-3 min-w-[75px] text-right">Serat</th>
                        <th className="py-3 px-3 min-w-[75px] text-right">Air</th>
                        <th className="py-3 px-3 min-w-[80px] text-right">Lys</th>
                        <th className="py-3 px-3 min-w-[80px] text-right">Met</th>
                        <th className="py-3 px-3 min-w-[80px] text-right">Thr</th>
                        {/* Kolom Nutrisi Kustom Dinamis */}
                        {customNutrientCols.map(cn => (
                          <th key={cn.id} className="py-3 px-3 min-w-[100px] text-right text-emerald-800 bg-emerald-100/40">
                            {cn.name} ({cn.unit})
                          </th>
                        ))}
                        {/* KOLOM PALING POJOK: "+ TAMBAH NUTRISI" & AKSI HAPUS (Sesuai Instruksi) */}
                        <th className="py-2.5 px-3 min-w-[140px] text-center sticky right-0 bg-[#f8f9ff] shadow-[-4px_0_6px_rgba(0,0,0,0.02)]">
                          <button
                            type="button"
                            onClick={handleStartAddNutrient}
                            className="px-2.5 py-1 rounded-full bg-[#006e2f] hover:bg-[#005524] text-white text-[11px] font-bold flex items-center justify-center gap-1 mx-auto shadow-2xs transition-all active:scale-95 cursor-pointer"
                            title="Tambah kolom nutrisi baru ke matriks"
                          >
                            <span className="material-symbols-outlined text-[14px]">add</span>
                            <span>+ Tambah Nutrisi</span>
                          </button>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono">
                      {filteredIngredients.map(ing => (
                        <tr key={ing.id} className="hover:bg-slate-50/80 transition-colors">
                          {/* Nama Bahan Baku (Inline Edit) */}
                          <td className="py-1 px-2 font-sans font-bold text-[#121c2a]">
                            <input
                              type="text"
                              value={ing.name}
                              onChange={e => handleUpdateIngredientField(ing.id, 'name', e.target.value)}
                              className="w-full bg-transparent px-2 py-1.5 rounded-[8px] font-sans font-bold text-[#121c2a] border border-transparent hover:border-slate-300 focus:border-[#006e2f] focus:bg-white outline-none transition-all"
                            />
                          </td>

                          {/* Kategori (Inline Select) */}
                          <td className="py-1 px-2 font-sans">
                            <select
                              value={ing.category}
                              onChange={e => handleUpdateIngredientField(ing.id, 'category', e.target.value)}
                              className="w-full bg-transparent px-1.5 py-1.5 rounded-[8px] text-[11px] capitalize text-[#6d7b6c] border border-transparent hover:border-slate-300 focus:border-[#006e2f] focus:bg-white outline-none cursor-pointer"
                            >
                              <option value="energi">Energi</option>
                              <option value="protein">Protein</option>
                              <option value="mineral">Mineral</option>
                              <option value="aditif">Aditif</option>
                            </select>
                          </td>

                          {/* Harga (Inline Edit) */}
                          <td className="py-1 px-2 text-right">
                            <input
                              type="number"
                              value={ing.currentPrice ?? ing.defaultPrice ?? 0}
                              onChange={e => handleUpdateIngredientField(ing.id, 'currentPrice', Number(e.target.value))}
                              className="w-full text-right bg-transparent px-2 py-1.5 rounded-[8px] font-mono border border-transparent hover:border-slate-300 focus:border-[#006e2f] focus:bg-white outline-none transition-all"
                            />
                          </td>

                          {/* 4 Nutrisi Utama (PK, EM, Ca, P) - Inline Edit */}
                          <td className="py-1 px-2 text-right bg-emerald-50/30">
                            <input
                              type="number"
                              step="0.1"
                              value={ing.protein}
                              onChange={e => handleUpdateIngredientField(ing.id, 'protein', Number(e.target.value))}
                              className="w-full text-right bg-transparent px-2 py-1.5 rounded-[8px] font-mono font-bold text-[#006e2f] border border-transparent hover:border-emerald-300 focus:border-[#006e2f] focus:bg-white outline-none transition-all"
                            />
                          </td>

                          <td className="py-1 px-2 text-right bg-emerald-50/30">
                            <input
                              type="number"
                              step="10"
                              value={ing.energy}
                              onChange={e => handleUpdateIngredientField(ing.id, 'energy', Number(e.target.value))}
                              className="w-full text-right bg-transparent px-2 py-1.5 rounded-[8px] font-mono font-bold text-[#006e2f] border border-transparent hover:border-emerald-300 focus:border-[#006e2f] focus:bg-white outline-none transition-all"
                            />
                          </td>

                          <td className="py-1 px-2 text-right bg-emerald-50/30">
                            <input
                              type="number"
                              step="0.01"
                              value={ing.calcium}
                              onChange={e => handleUpdateIngredientField(ing.id, 'calcium', Number(e.target.value))}
                              className="w-full text-right bg-transparent px-2 py-1.5 rounded-[8px] font-mono font-bold text-[#006e2f] border border-transparent hover:border-emerald-300 focus:border-[#006e2f] focus:bg-white outline-none transition-all"
                            />
                          </td>

                          <td className="py-1 px-2 text-right bg-emerald-50/30">
                            <input
                              type="number"
                              step="0.01"
                              value={ing.phosphorus}
                              onChange={e => handleUpdateIngredientField(ing.id, 'phosphorus', Number(e.target.value))}
                              className="w-full text-right bg-transparent px-2 py-1.5 rounded-[8px] font-mono font-bold text-[#006e2f] border border-transparent hover:border-emerald-300 focus:border-[#006e2f] focus:bg-white outline-none transition-all"
                            />
                          </td>

                          {/* Nutrisi Pendukung - Inline Edit */}
                          <td className="py-1 px-2 text-right text-slate-600">
                            <input
                              type="number"
                              step="0.1"
                              value={ing.fat ?? 0}
                              onChange={e => handleUpdateIngredientField(ing.id, 'fat', Number(e.target.value))}
                              className="w-full text-right bg-transparent px-1.5 py-1.5 rounded-[8px] font-mono border border-transparent hover:border-slate-300 focus:border-[#006e2f] focus:bg-white outline-none"
                            />
                          </td>

                          <td className="py-1 px-2 text-right text-slate-600">
                            <input
                              type="number"
                              step="0.1"
                              value={ing.fiber ?? 0}
                              onChange={e => handleUpdateIngredientField(ing.id, 'fiber', Number(e.target.value))}
                              className="w-full text-right bg-transparent px-1.5 py-1.5 rounded-[8px] font-mono border border-transparent hover:border-slate-300 focus:border-[#006e2f] focus:bg-white outline-none"
                            />
                          </td>

                          <td className="py-1 px-2 text-right text-slate-600">
                            <input
                              type="number"
                              step="0.1"
                              value={ing.moisture ?? 12}
                              onChange={e => handleUpdateIngredientField(ing.id, 'moisture', Number(e.target.value))}
                              className="w-full text-right bg-transparent px-1.5 py-1.5 rounded-[8px] font-mono border border-transparent hover:border-slate-300 focus:border-[#006e2f] focus:bg-white outline-none"
                            />
                          </td>

                          <td className="py-1 px-2 text-right text-slate-600">
                            <input
                              type="number"
                              step="0.01"
                              value={ing.lysine ?? 0}
                              onChange={e => handleUpdateIngredientField(ing.id, 'lysine', Number(e.target.value))}
                              className="w-full text-right bg-transparent px-1.5 py-1.5 rounded-[8px] font-mono border border-transparent hover:border-slate-300 focus:border-[#006e2f] focus:bg-white outline-none"
                            />
                          </td>

                          <td className="py-1 px-2 text-right text-slate-600">
                            <input
                              type="number"
                              step="0.01"
                              value={ing.methionine ?? 0}
                              onChange={e => handleUpdateIngredientField(ing.id, 'methionine', Number(e.target.value))}
                              className="w-full text-right bg-transparent px-1.5 py-1.5 rounded-[8px] font-mono border border-transparent hover:border-slate-300 focus:border-[#006e2f] focus:bg-white outline-none"
                            />
                          </td>

                          <td className="py-1 px-2 text-right text-slate-600">
                            <input
                              type="number"
                              step="0.01"
                              value={ing.threonine ?? 0}
                              onChange={e => handleUpdateIngredientField(ing.id, 'threonine', Number(e.target.value))}
                              className="w-full text-right bg-transparent px-1.5 py-1.5 rounded-[8px] font-mono border border-transparent hover:border-slate-300 focus:border-[#006e2f] focus:bg-white outline-none"
                            />
                          </td>

                          {/* Nilai Nutrisi Kustom - Inline Edit */}
                          {customNutrientCols.map(cn => {
                            const val = (ing as any)[cn.id] ?? (ing as any).customValues?.[cn.id] ?? cn.defaultValue ?? 0;
                            return (
                              <td key={cn.id} className="py-1 px-2 text-right font-bold text-emerald-800 bg-emerald-50/20">
                                <input
                                  type="number"
                                  step="0.1"
                                  value={val}
                                  onChange={e => handleUpdateIngredientCustomNutrient(ing.id, cn.id, Number(e.target.value))}
                                  className="w-full text-right bg-transparent px-1.5 py-1.5 rounded-[8px] font-mono border border-transparent hover:border-emerald-300 focus:border-[#006e2f] focus:bg-white outline-none text-emerald-800 font-bold"
                                />
                              </td>
                            );
                          })}

                          {/* Tombol Hapus Baris */}
                          <td className="py-1.5 px-3 text-center sticky right-0 bg-white shadow-[-4px_0_6px_rgba(0,0,0,0.02)]">
                            <button
                              type="button"
                              onClick={() => handleDeleteIngredientDirect(ing.id, ing.name)}
                              className="p-1.5 rounded-full hover:bg-rose-50 text-rose-500 hover:text-rose-700 transition-all cursor-pointer inline-flex items-center justify-center"
                              title="Hapus baris bahan baku (Bisa di-Undo Ctrl+Z)"
                            >
                              <span className="material-symbols-outlined text-[17px]">delete</span>
                            </button>
                          </td>
                        </tr>
                      ))}

                      {/* Tombol Tambah Baris di Bawah Tabel Bahan Baku */}
                      <tr>
                        <td colSpan={15 + customNutrientCols.length} className="py-3 px-4 bg-slate-50/70 border-t border-slate-200 text-center">
                          <button
                            type="button"
                            onClick={handleAddNewIngredientRow}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white hover:bg-emerald-50 text-[#006e2f] border border-emerald-300 font-bold text-[12px] shadow-2xs transition-all cursor-pointer active:scale-95"
                          >
                            <span className="material-symbols-outlined text-[17px]">add_circle</span>
                            <span>+ Tambah Baris Bahan Baku Baru</span>
                          </button>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 2. TAMPILAN JIKA BOX "TARGET" TERPILIH */}
        {activeBox === 'target' && (
          <div className="flex flex-col gap-4 animate-fadeIn">
            {/* Toolbar Target: Search, Simpan Perubahan & View Switcher */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-1 max-w-md bg-white rounded-[14px] border border-[#e5e7eb] px-3.5 py-2 shadow-xs">
                <span className="material-symbols-outlined text-[18px] text-[#6d7b6c]">search</span>
                <input
                  type="text"
                  value={targetSearchQuery}
                  onChange={e => setTargetSearchQuery(e.target.value)}
                  placeholder="Cari target nutrisi (Broiler, Starter, Finisher, Layer)..."
                  className="flex-1 outline-none bg-transparent text-[12px] text-[#121c2a] placeholder:text-[#aab4aa]"
                />
                {targetSearchQuery && (
                  <button onClick={() => setTargetSearchQuery('')} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                    <span className="material-symbols-outlined text-[16px]">close</span>
                  </button>
                )}
              </div>

              {/* ACTION GROUP: Simpan Perubahan + View Switcher Kartu vs Tabel */}
              <div className="flex items-center gap-2 self-end sm:self-center flex-wrap">
                {/* Tombol Simpan Perubahan (Clean, Biasa Saja, dengan Tooltip Ctrl+Shift+S) */}
                <div className="relative group">
                  <button
                    type="button"
                    onClick={handleSavePresetChanges}
                    className={`h-9 px-3.5 rounded-full font-bold text-[12px] flex items-center gap-1.5 transition-all cursor-pointer shadow-xs active:scale-95 ${
                      hasUnsavedChanges
                        ? 'bg-[#006e2f] hover:bg-[#005524] text-white'
                        : 'bg-white hover:bg-slate-50 text-[#121c2a] border border-[#e5e7eb]'
                    }`}
                    title="Simpan Perubahan (Ctrl + Shift + S)"
                  >
                    <span className={`material-symbols-outlined text-[17px] ${hasUnsavedChanges ? 'text-[#7cf994]' : 'text-[#006e2f]'}`}>
                      save
                    </span>
                    <span>Simpan Perubahan</span>
                    {hasUnsavedChanges && (
                      <span className="w-2 h-2 rounded-full bg-amber-400" />
                    )}
                  </button>

                  {/* Tooltip on hover */}
                  <div className="absolute bottom-full mb-1.5 left-1/2 -translate-x-1/2 hidden group-hover:flex items-center gap-1 px-2.5 py-1 bg-[#121c2a] text-white text-[11px] rounded-[8px] whitespace-nowrap shadow-lg z-50 pointer-events-none">
                    <span className="font-mono bg-white/20 px-1 py-0.5 rounded text-[10px]">Ctrl+Shift+S</span>
                    <span>untuk save langsung</span>
                  </div>
                </div>

                {/* View Switcher: Kartu vs Tabel */}
                <div className="bg-[#eff4ff] p-1 rounded-full border border-[#e6eeff] flex items-center">
                  <button
                    type="button"
                    onClick={() => setTargetViewMode('cards')}
                    className={`px-3 py-1 rounded-full text-[12px] font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      targetViewMode === 'cards'
                        ? 'bg-[#006e2f] text-white shadow-xs'
                        : 'text-[#6d7b6c] hover:text-[#121c2a]'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">grid_view</span>
                    <span>Kartu</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTargetViewMode('table')}
                    className={`px-3 py-1 rounded-full text-[12px] font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      targetViewMode === 'table'
                        ? 'bg-[#006e2f] text-white shadow-xs'
                        : 'text-[#6d7b6c] hover:text-[#121c2a]'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">table_chart</span>
                    <span>Tabel</span>
                  </button>
                </div>
              </div>
            </div>

            {/* A. TAMPILAN KARTU TARGET */}
            {targetViewMode === 'cards' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredTargets.map((target) => (
                  <div
                    key={target.id}
                    className="bg-white rounded-[22px] p-4.5 sm:p-5 shadow-xs border border-[#e5e7eb] flex flex-col justify-between gap-3 hover:border-[#22c55e] transition-all"
                  >
                    <div className="flex flex-col gap-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-10 h-10 rounded-[14px] bg-[#7cf994]/30 text-[#006e2f] flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined text-[20px]">
                              {target.category === 'broiler' ? 'pets' : 'egg'}
                            </span>
                          </div>
                          <div>
                            <h4 className="font-bold text-[14px] text-[#121c2a]">{target.phase}</h4>
                            <span className="text-[10px] text-[#6d7b6c]">{target.standardBadge}</span>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-[#006e2f] text-[10px] font-bold border border-emerald-200 uppercase">
                          {target.category}
                        </span>
                      </div>

                      <p className="text-[11px] text-[#6d7b6c] leading-relaxed">
                        {target.note}
                      </p>

                      {/* Matriks Target Nutrisi Lengkap */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 bg-[#f8f9ff] p-3 rounded-[16px] border border-[#e6eeff] text-[11px] font-mono">
                        <div>
                          <span className="text-[10px] font-sans text-[#6d7b6c] block">Protein Kasar:</span>
                          <strong className="text-[#006e2f] text-[12px]">{target.pk}</strong>
                        </div>
                        <div>
                          <span className="text-[10px] font-sans text-[#6d7b6c] block">Energi Met.:</span>
                          <strong className="text-[#006e2f] text-[12px]">{target.em}</strong>
                        </div>
                        <div>
                          <span className="text-[10px] font-sans text-[#6d7b6c] block">Kalsium (Ca):</span>
                          <strong className="text-[#121c2a] text-[12px]">{target.ca}</strong>
                        </div>
                        <div>
                          <span className="text-[10px] font-sans text-[#6d7b6c] block">Fosfor (P):</span>
                          <strong className="text-[#121c2a] text-[12px]">{target.p}</strong>
                        </div>
                        <div>
                          <span className="text-[10px] font-sans text-[#6d7b6c] block">Lemak:</span>
                          <strong className="text-[#121c2a] text-[12px]">{target.fat || '-'}</strong>
                        </div>
                        <div>
                          <span className="text-[10px] font-sans text-[#6d7b6c] block">Serat:</span>
                          <strong className="text-[#121c2a] text-[12px]">{target.fiber || '-'}</strong>
                        </div>
                        <div>
                          <span className="text-[10px] font-sans text-[#6d7b6c] block">Pati:</span>
                          <strong className="text-[#121c2a] text-[12px]">{target.pati || '-'}</strong>
                        </div>
                        <div>
                          <span className="text-[10px] font-sans text-[#6d7b6c] block">Kadar Air:</span>
                          <strong className="text-[#121c2a] text-[12px]">{target.moisture || '-'}</strong>
                        </div>
                        <div>
                          <span className="text-[10px] font-sans text-[#6d7b6c] block">Abu:</span>
                          <strong className="text-[#121c2a] text-[12px]">{target.ash || '-'}</strong>
                        </div>
                        <div>
                          <span className="text-[10px] font-sans text-[#6d7b6c] block">Natrium (Na):</span>
                          <strong className="text-[#121c2a] text-[12px]">{target.sodium || '-'}</strong>
                        </div>
                        <div>
                          <span className="text-[10px] font-sans text-[#6d7b6c] block">Klorida (Cl):</span>
                          <strong className="text-[#121c2a] text-[12px]">{target.chloride || '-'}</strong>
                        </div>
                        <div>
                          <span className="text-[10px] font-sans text-[#6d7b6c] block">Lysine:</span>
                          <strong className="text-[#121c2a] text-[12px]">{target.lys}</strong>
                        </div>
                        <div>
                          <span className="text-[10px] font-sans text-[#6d7b6c] block">Methionine:</span>
                          <strong className="text-[#121c2a] text-[12px]">{target.met}</strong>
                        </div>
                        <div>
                          <span className="text-[10px] font-sans text-[#6d7b6c] block">Threonine:</span>
                          <strong className="text-[#121c2a] text-[12px]">{target.threonine || '-'}</strong>
                        </div>
                        <div>
                          <span className="text-[10px] font-sans text-[#6d7b6c] block">Tryptophan:</span>
                          <strong className="text-[#121c2a] text-[12px]">{target.tryptophan || '-'}</strong>
                        </div>
                      </div>

                      {/* Nutrisi Kustom jika ada */}
                      {customNutrientCols.length > 0 && (
                        <div className="grid grid-cols-2 gap-2 mt-1 p-2 bg-emerald-50/40 rounded-[12px] border border-emerald-100 text-[10px]">
                          {customNutrientCols.map(cn => (
                            <div key={cn.id}>
                              <span className="text-slate-500 block">{cn.name}:</span>
                              <strong className="text-[#006e2f]">{target.customNutrientTargets?.[cn.id] || '-'}</strong>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Footer Card: Detail Pop-up & Hapus Target */}
                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                      <button
                        type="button"
                        onClick={() => setDetailModalTarget(target)}
                        className="text-[11px] font-bold text-[#006e2f] hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]">visibility</span>
                        <span>Detail &amp; Tambah Nutrisi</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteTargetDirect(target.id, target.phase)}
                        className="w-7 h-7 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center transition-all cursor-pointer"
                        title="Hapus Target Spesifikasi (Bisa di-Undo)"
                      >
                        <span className="material-symbols-outlined text-[15px]">delete</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* B. TAMPILAN TABEL TARGET (INTERAKTIF & INLINE EDIT LANGSUNG DI TABEL TANPA POP UP) */}
            {targetViewMode === 'table' && (
              <div className="bg-white rounded-[20px] border border-[#e5e7eb] shadow-xs overflow-hidden">
                <div className="overflow-x-auto phone-scrollbar max-h-[62vh]">
                  <table className="w-full text-left border-collapse text-[12px]">
                    <thead className="bg-[#f8f9ff] text-[#121c2a] font-bold border-b border-[#e5e7eb] sticky top-0 z-10 select-none">
                      <tr>
                        <th className="py-3 px-3 w-10 text-center">No</th>
                        <th className="py-3 px-3 min-w-[200px]">Spesifikasi Pakan (Target)</th>
                        <th className="py-3 px-3 min-w-[100px] text-center">Kategori</th>
                        <th className="py-3 px-3 min-w-[130px]">Standar / Badge</th>
                        <th className="py-3 px-3 min-w-[105px] text-right bg-emerald-50 text-[#006e2f]">PK (%)</th>
                        <th className="py-3 px-3 min-w-[115px] text-right bg-emerald-50 text-[#006e2f]">EM (kkal/kg)</th>
                        <th className="py-3 px-3 min-w-[100px] text-right bg-emerald-50 text-[#006e2f]">Ca (%)</th>
                        <th className="py-3 px-3 min-w-[100px] text-right bg-emerald-50 text-[#006e2f]">P (%)</th>
                        <th className="py-3 px-3 min-w-[95px] text-right text-slate-700">Lemak (%)</th>
                        <th className="py-3 px-3 min-w-[95px] text-right text-slate-700">Serat (%)</th>
                        <th className="py-3 px-3 min-w-[90px] text-right text-slate-700">Pati (%)</th>
                        <th className="py-3 px-3 min-w-[90px] text-right text-slate-700">Air (%)</th>
                        <th className="py-3 px-3 min-w-[90px] text-right text-slate-700">Abu (%)</th>
                        <th className="py-3 px-3 min-w-[85px] text-right text-slate-700">Na (%)</th>
                        <th className="py-3 px-3 min-w-[85px] text-right text-slate-700">Cl (%)</th>
                        <th className="py-3 px-3 min-w-[95px] text-right text-slate-700">Lysine (%)</th>
                        <th className="py-3 px-3 min-w-[100px] text-right text-slate-700">Methionine (%)</th>
                        <th className="py-3 px-3 min-w-[95px] text-right text-slate-700">Threonine (%)</th>
                        <th className="py-3 px-3 min-w-[95px] text-right text-slate-700">Tryptophan (%)</th>
                        {/* Kolom Target Nutrisi Kustom */}
                        {customNutrientCols.map(cn => (
                          <th key={cn.id} className="py-3 px-3 min-w-[110px] text-right text-emerald-800 bg-emerald-100/40">
                            {cn.name} ({cn.unit})
                          </th>
                        ))}
                        <th className="py-3 px-3 min-w-[180px]">Catatan Target</th>
                        {/* KOLOM PALING POJOK: "+ TAMBAH NUTRISI" & AKSI HAPUS (Sesuai Instruksi) */}
                        <th className="py-2.5 px-3 min-w-[140px] text-center sticky right-0 bg-[#f8f9ff] shadow-[-4px_0_6px_rgba(0,0,0,0.02)]">
                          <button
                            type="button"
                            onClick={handleStartAddNutrient}
                            className="px-2.5 py-1 rounded-full bg-[#006e2f] hover:bg-[#005524] text-white text-[11px] font-bold flex items-center justify-center gap-1 mx-auto shadow-2xs transition-all active:scale-95 cursor-pointer"
                            title="Tambah kolom nutrisi baru ke matriks"
                          >
                            <span className="material-symbols-outlined text-[14px]">add</span>
                            <span>+ Tambah Nutrisi</span>
                          </button>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono">
                      {filteredTargets.map((target, idx) => (
                        <tr key={target.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2 px-3 text-center font-bold text-slate-500">{idx + 1}</td>

                          {/* Spesifikasi Pakan (Inline Edit) */}
                          <td className="py-1 px-2 font-sans font-bold text-[#121c2a]">
                            <div className="flex items-center gap-1.5">
                              <span className="material-symbols-outlined text-[16px] text-[#006e2f] shrink-0">
                                {target.category === 'broiler' ? 'pets' : 'egg'}
                              </span>
                              <input
                                type="text"
                                value={target.phase}
                                onChange={e => handleUpdateTargetField(target.id, 'phase', e.target.value)}
                                className="w-full bg-white px-2.5 py-1.5 rounded-[8px] font-sans font-bold text-[#121c2a] border border-slate-200 hover:border-slate-400 focus:border-[#006e2f] outline-none transition-all shadow-2xs"
                              />
                            </div>
                          </td>

                          {/* Kategori (Inline Select) */}
                          <td className="py-1 px-2 text-center font-sans">
                            <select
                              value={target.category}
                              onChange={e => handleUpdateTargetField(target.id, 'category', e.target.value)}
                              className="px-2 py-1.5 rounded-[8px] bg-emerald-50 text-[#006e2f] text-[10px] font-bold border border-emerald-300 uppercase cursor-pointer outline-none"
                            >
                              <option value="broiler">BROILER</option>
                              <option value="layer">LAYER</option>
                              <option value="custom">CUSTOM</option>
                            </select>
                          </td>

                          {/* Standar / Badge (Inline Edit) */}
                          <td className="py-1 px-2 font-sans">
                            <input
                              type="text"
                              value={target.standardBadge}
                              onChange={e => handleUpdateTargetField(target.id, 'standardBadge', e.target.value)}
                              className="w-full bg-white px-2 py-1.5 rounded-[8px] font-sans text-slate-700 font-medium border border-slate-200 hover:border-slate-400 focus:border-[#006e2f] outline-none shadow-2xs"
                            />
                          </td>

                          {/* Target Nutrisi (PK, EM, Ca, P) - Inline Edit */}
                          <td className="py-1 px-2 text-right bg-emerald-50/30">
                            <input
                              type="text"
                              value={target.pk}
                              onChange={e => handleUpdateTargetField(target.id, 'pk', e.target.value)}
                              className="w-full text-right bg-white px-2 py-1.5 rounded-[8px] font-mono font-bold text-[#006e2f] border border-emerald-200 hover:border-emerald-400 focus:border-[#006e2f] outline-none shadow-2xs"
                            />
                          </td>

                          <td className="py-1 px-2 text-right bg-emerald-50/30">
                            <input
                              type="text"
                              value={target.em}
                              onChange={e => handleUpdateTargetField(target.id, 'em', e.target.value)}
                              className="w-full text-right bg-white px-2 py-1.5 rounded-[8px] font-mono font-bold text-[#006e2f] border border-emerald-200 hover:border-emerald-400 focus:border-[#006e2f] outline-none shadow-2xs"
                            />
                          </td>

                          <td className="py-1 px-2 text-right bg-emerald-50/30">
                            <input
                              type="text"
                              value={target.ca}
                              onChange={e => handleUpdateTargetField(target.id, 'ca', e.target.value)}
                              className="w-full text-right bg-white px-2 py-1.5 rounded-[8px] font-mono font-bold text-[#006e2f] border border-emerald-200 hover:border-emerald-400 focus:border-[#006e2f] outline-none shadow-2xs"
                            />
                          </td>

                          <td className="py-1 px-2 text-right bg-emerald-50/30">
                            <input
                              type="text"
                              value={target.p}
                              onChange={e => handleUpdateTargetField(target.id, 'p', e.target.value)}
                              className="w-full text-right bg-white px-2 py-1.5 rounded-[8px] font-mono font-bold text-[#006e2f] border border-emerald-200 hover:border-emerald-400 focus:border-[#006e2f] outline-none shadow-2xs"
                            />
                          </td>

                          {/* Lemak */}
                          <td className="py-1 px-2 text-right text-slate-700">
                            <input
                              type="text"
                              value={target.fat ?? ''}
                              placeholder="-"
                              onChange={e => handleUpdateTargetField(target.id, 'fat', e.target.value)}
                              className="w-full text-right bg-white px-2 py-1.5 rounded-[8px] font-mono border border-slate-200 hover:border-slate-400 focus:border-[#006e2f] outline-none shadow-2xs"
                            />
                          </td>

                          {/* Serat */}
                          <td className="py-1 px-2 text-right text-slate-700">
                            <input
                              type="text"
                              value={target.fiber ?? ''}
                              placeholder="-"
                              onChange={e => handleUpdateTargetField(target.id, 'fiber', e.target.value)}
                              className="w-full text-right bg-white px-2 py-1.5 rounded-[8px] font-mono border border-slate-200 hover:border-slate-400 focus:border-[#006e2f] outline-none shadow-2xs"
                            />
                          </td>

                          {/* Pati */}
                          <td className="py-1 px-2 text-right text-slate-700">
                            <input
                              type="text"
                              value={target.pati ?? ''}
                              placeholder="-"
                              onChange={e => handleUpdateTargetField(target.id, 'pati', e.target.value)}
                              className="w-full text-right bg-white px-2 py-1.5 rounded-[8px] font-mono border border-slate-200 hover:border-slate-400 focus:border-[#006e2f] outline-none shadow-2xs"
                            />
                          </td>

                          {/* Air */}
                          <td className="py-1 px-2 text-right text-slate-700">
                            <input
                              type="text"
                              value={target.moisture ?? ''}
                              placeholder="-"
                              onChange={e => handleUpdateTargetField(target.id, 'moisture', e.target.value)}
                              className="w-full text-right bg-white px-2 py-1.5 rounded-[8px] font-mono border border-slate-200 hover:border-slate-400 focus:border-[#006e2f] outline-none shadow-2xs"
                            />
                          </td>

                          {/* Abu */}
                          <td className="py-1 px-2 text-right text-slate-700">
                            <input
                              type="text"
                              value={target.ash ?? ''}
                              placeholder="-"
                              onChange={e => handleUpdateTargetField(target.id, 'ash', e.target.value)}
                              className="w-full text-right bg-white px-2 py-1.5 rounded-[8px] font-mono border border-slate-200 hover:border-slate-400 focus:border-[#006e2f] outline-none shadow-2xs"
                            />
                          </td>

                          {/* Na */}
                          <td className="py-1 px-2 text-right text-slate-700">
                            <input
                              type="text"
                              value={target.sodium ?? ''}
                              placeholder="-"
                              onChange={e => handleUpdateTargetField(target.id, 'sodium', e.target.value)}
                              className="w-full text-right bg-white px-2 py-1.5 rounded-[8px] font-mono border border-slate-200 hover:border-slate-400 focus:border-[#006e2f] outline-none shadow-2xs"
                            />
                          </td>

                          {/* Cl */}
                          <td className="py-1 px-2 text-right text-slate-700">
                            <input
                              type="text"
                              value={target.chloride ?? ''}
                              placeholder="-"
                              onChange={e => handleUpdateTargetField(target.id, 'chloride', e.target.value)}
                              className="w-full text-right bg-white px-2 py-1.5 rounded-[8px] font-mono border border-slate-200 hover:border-slate-400 focus:border-[#006e2f] outline-none shadow-2xs"
                            />
                          </td>

                          {/* Lysine */}
                          <td className="py-1 px-2 text-right text-slate-700">
                            <input
                              type="text"
                              value={target.lys}
                              onChange={e => handleUpdateTargetField(target.id, 'lys', e.target.value)}
                              className="w-full text-right bg-white px-2 py-1.5 rounded-[8px] font-mono border border-slate-200 hover:border-slate-400 focus:border-[#006e2f] outline-none shadow-2xs"
                            />
                          </td>

                          {/* Methionine */}
                          <td className="py-1 px-2 text-right text-slate-700">
                            <input
                              type="text"
                              value={target.met}
                              onChange={e => handleUpdateTargetField(target.id, 'met', e.target.value)}
                              className="w-full text-right bg-white px-2 py-1.5 rounded-[8px] font-mono border border-slate-200 hover:border-slate-400 focus:border-[#006e2f] outline-none shadow-2xs"
                            />
                          </td>

                          {/* Threonine */}
                          <td className="py-1 px-2 text-right text-slate-700">
                            <input
                              type="text"
                              value={target.threonine ?? ''}
                              placeholder="-"
                              onChange={e => handleUpdateTargetField(target.id, 'threonine', e.target.value)}
                              className="w-full text-right bg-white px-2 py-1.5 rounded-[8px] font-mono border border-slate-200 hover:border-slate-400 focus:border-[#006e2f] outline-none shadow-2xs"
                            />
                          </td>

                          {/* Tryptophan */}
                          <td className="py-1 px-2 text-right text-slate-700">
                            <input
                              type="text"
                              value={target.tryptophan ?? ''}
                              placeholder="-"
                              onChange={e => handleUpdateTargetField(target.id, 'tryptophan', e.target.value)}
                              className="w-full text-right bg-white px-2 py-1.5 rounded-[8px] font-mono border border-slate-200 hover:border-slate-400 focus:border-[#006e2f] outline-none shadow-2xs"
                            />
                          </td>

                          {/* Nilai Target Nutrisi Kustom - Inline Edit */}
                          {customNutrientCols.map(cn => (
                            <td key={cn.id} className="py-1 px-2 text-right font-mono text-emerald-800 font-bold bg-emerald-50/20">
                              <input
                                type="text"
                                value={target.customNutrientTargets?.[cn.id] || ''}
                                placeholder="-"
                                onChange={e => handleUpdateTargetCustomNutrient(target.id, cn.id, e.target.value)}
                                className="w-full text-right bg-white px-1.5 py-1.5 rounded-[8px] font-mono border border-emerald-200 hover:border-emerald-400 focus:border-[#006e2f] outline-none text-emerald-800 font-bold shadow-2xs"
                              />
                            </td>
                          ))}

                          {/* Catatan Target */}
                          <td className="py-1 px-2 font-sans">
                            <input
                              type="text"
                              value={target.note || ''}
                              onChange={e => handleUpdateTargetField(target.id, 'note', e.target.value)}
                              className="w-full bg-white px-2 py-1.5 rounded-[8px] text-[11px] text-slate-600 border border-slate-200 hover:border-slate-400 focus:border-[#006e2f] outline-none shadow-2xs"
                            />
                          </td>

                          {/* Tombol Hapus Baris Target (Pasti Terhapus Berdasarkan ID Unik & Bisa di-Undo) */}
                          <td className="py-1.5 px-3 text-center sticky right-0 bg-white shadow-[-4px_0_6px_rgba(0,0,0,0.02)]">
                            <button
                              type="button"
                              onClick={() => handleDeleteTargetDirect(target.id, target.phase)}
                              className="p-1.5 rounded-full hover:bg-rose-50 text-rose-500 hover:text-rose-700 transition-all cursor-pointer inline-flex items-center justify-center"
                              title="Hapus baris target spesifikasi (Bisa di-Undo Ctrl+Z)"
                            >
                              <span className="material-symbols-outlined text-[17px]">delete</span>
                            </button>
                          </td>
                        </tr>
                      ))}

                      {/* Tombol Tambah Baris di Bawah Tabel Target */}
                      <tr>
                        <td colSpan={21 + customNutrientCols.length} className="py-3 px-4 bg-slate-50/70 border-t border-slate-200 text-center">
                          <button
                            type="button"
                            onClick={handleAddNewTargetRow}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white hover:bg-emerald-50 text-[#006e2f] border border-emerald-300 font-bold text-[12px] shadow-2xs transition-all cursor-pointer active:scale-95"
                          >
                            <span className="material-symbols-outlined text-[17px]">add_circle</span>
                            <span>+ Tambah Baris Target Baru</span>
                          </button>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
          </div>
        )}
      </div>

      {/* ================= ALERT MODAL KONFIRMASI HAPUS PRESET ================= */}
      {presetToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-[24px] max-w-sm w-full p-5 sm:p-6 shadow-2xl border border-slate-100 flex flex-col gap-4 text-center animate-scaleUp">
            <div className="w-14 h-14 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <span className="material-symbols-outlined text-[30px]">delete_forever</span>
            </div>
            <div>
              <h3 className="font-extrabold text-[16px] text-[#121c2a]">Hapus Preset?</h3>
              <p className="text-[12px] text-[#6d7b6c] mt-1.5 leading-relaxed">
                Apakah Anda yakin ingin menghapus preset <span className="font-bold text-[#121c2a]">"{presetToDelete.name}"</span>?
                Semua data bahan baku &amp; target pada preset ini akan dihapus. Anda dapat mengurungkannya (Undo Ctrl+Z) setelah menghapus.
              </p>
            </div>
            <div className="flex items-center gap-2.5 justify-center mt-1">
              <button
                type="button"
                onClick={() => setPresetToDelete(null)}
                className="flex-1 py-2.5 rounded-full bg-slate-100 hover:bg-slate-200 text-[#121c2a] text-[12px] font-bold transition-all cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDeletePreset}
                className="flex-1 py-2.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-[12px] font-extrabold transition-all cursor-pointer shadow-xs active:scale-95"
              >
                Hapus Preset
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL DETAIL POP-UP UNTUK TAMPILAN KARTU BAHAN BAKU ================= */}
      {detailModalIngredient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4 animate-fadeIn">
          <div className="bg-white rounded-[24px] max-w-lg w-full p-6 shadow-2xl border border-slate-100 flex flex-col gap-4 max-h-[90vh] overflow-y-auto phone-scrollbar">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-full bg-[#7cf994]/40 text-[#006e2f] flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]">nutrition</span>
                </div>
                <div>
                  <h3 className="font-bold text-[16px] text-[#121c2a]">{detailModalIngredient.name}</h3>
                  <p className="text-[11px] text-[#6d7b6c]">Rincian parameter nutrisi &amp; penambahan nutrisi baru</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailModalIngredient(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="flex flex-col gap-3 text-[12px]">
              <div className="grid grid-cols-2 gap-2 bg-[#f8f9ff] p-3 rounded-[16px] border border-[#e6eeff]">
                <div><span className="text-[#6d7b6c]">Kategori:</span> <strong className="capitalize">{detailModalIngredient.category}</strong></div>
                <div><span className="text-[#6d7b6c]">Harga / kg:</span> <strong className="text-[#006e2f]">Rp {(detailModalIngredient.currentPrice || detailModalIngredient.defaultPrice).toLocaleString('id-ID')}</strong></div>
              </div>

              <div className="pt-2">
                <span className="font-bold text-[11px] text-emerald-800 uppercase tracking-wider block mb-2">
                  4 Nutrisi Utama:
                </span>
                <div className="grid grid-cols-2 gap-2 bg-emerald-50/40 p-3 rounded-[14px] border border-emerald-100">
                  <div><span className="text-[#6d7b6c]">PK (Protein):</span> <strong className="text-[#006e2f] text-[13px]">{detailModalIngredient.protein}%</strong></div>
                  <div><span className="text-[#6d7b6c]">EM (Energi):</span> <strong className="text-[#006e2f] text-[13px]">{detailModalIngredient.energy} kkal</strong></div>
                  <div><span className="text-[#6d7b6c]">Kalsium (Ca):</span> <strong>{detailModalIngredient.calcium}%</strong></div>
                  <div><span className="text-[#6d7b6c]">Fosfor (P):</span> <strong>{detailModalIngredient.phosphorus}%</strong></div>
                </div>
              </div>

              <div className="pt-2">
                <span className="font-bold text-[11px] text-slate-500 uppercase tracking-wider block mb-2">
                  Parameter Nutrisi Lengkap:
                </span>
                <div className="grid grid-cols-3 gap-2 bg-slate-50 p-3 rounded-[14px] border border-slate-200/60 font-mono text-[11px]">
                  <div>Lemak: <strong>{detailModalIngredient.fat ?? 0}%</strong></div>
                  <div>Serat: <strong>{detailModalIngredient.fiber ?? 0}%</strong></div>
                  <div>Air: <strong>{detailModalIngredient.moisture ?? 12}%</strong></div>
                  <div>Abu: <strong>{detailModalIngredient.ash ?? 0}%</strong></div>
                  <div>Lysine: <strong>{detailModalIngredient.lysine ?? 0}%</strong></div>
                  <div>Methionine: <strong>{detailModalIngredient.methionine ?? 0}%</strong></div>
                  <div>Threonine: <strong>{detailModalIngredient.threonine ?? 0}%</strong></div>
                  <div>Pati: <strong>{detailModalIngredient.pati ?? 0}%</strong></div>
                  <div>Sodium (Na): <strong>{detailModalIngredient.sodium ?? 0}%</strong></div>
                </div>
              </div>

              {/* Nutrisi Kustom jika ada */}
              {customNutrientCols.length > 0 && (
                <div className="pt-2">
                  <span className="font-bold text-[11px] text-emerald-800 uppercase tracking-wider block mb-2">
                    Nutrisi Kustom:
                  </span>
                  <div className="grid grid-cols-2 gap-2 bg-emerald-50/30 p-2.5 rounded-[12px] border border-emerald-100 font-mono text-[11px]">
                    {customNutrientCols.map(cn => {
                      const val = (detailModalIngredient as any)[cn.id] ?? (detailModalIngredient as any).customValues?.[cn.id] ?? cn.defaultValue ?? 0;
                      return (
                        <div key={cn.id}>
                          <span className="text-slate-500">{cn.name}:</span> <strong className="text-emerald-800">{val} {cn.unit}</strong>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Tombol Tambah Nutrisi Baru di dalam Pop-up Detail */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setDetailModalIngredient(null);
                  handleStartAddNutrient();
                }}
                className="py-2 px-4 rounded-full bg-[#006e2f] hover:bg-[#005524] text-white text-[12px] font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm"
              >
                <span className="material-symbols-outlined text-[16px]">add_chart</span>
                <span>+ Tambah Nutrisi Baru</span>
              </button>

              <button
                type="button"
                onClick={() => setDetailModalIngredient(null)}
                className="px-4 py-2 rounded-full border border-slate-200 text-slate-600 text-[12px] font-bold hover:bg-slate-50 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL DETAIL POP-UP UNTUK TAMPILAN KARTU TARGET ================= */}
      {detailModalTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4 animate-fadeIn">
          <div className="bg-white rounded-[24px] max-w-lg w-full p-6 shadow-2xl border border-slate-100 flex flex-col gap-4 max-h-[90vh] overflow-y-auto phone-scrollbar">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-full bg-[#7cf994]/40 text-[#006e2f] flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]">track_changes</span>
                </div>
                <div>
                  <h3 className="font-bold text-[16px] text-[#121c2a]">{detailModalTarget.phase}</h3>
                  <p className="text-[11px] text-[#6d7b6c]">Spesifikasi target nutrisi pakan</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailModalTarget(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="flex flex-col gap-3 text-[12px]">
              <div className="grid grid-cols-2 gap-2 bg-[#f8f9ff] p-3 rounded-[16px] border border-[#e6eeff]">
                <div><span className="text-[#6d7b6c]">Kategori:</span> <strong className="uppercase">{detailModalTarget.category}</strong></div>
                <div><span className="text-[#6d7b6c]">Standar:</span> <strong>{detailModalTarget.standardBadge}</strong></div>
              </div>

              <div className="pt-2">
                <span className="font-bold text-[11px] text-emerald-800 uppercase tracking-wider block mb-2">
                  Target Nutrisi Spesifikasi:
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 bg-emerald-50/40 p-3.5 rounded-[16px] border border-emerald-100 font-mono text-[12px]">
                  <div><span className="text-slate-500 font-sans block text-[10px]">Protein Kasar:</span> <strong className="text-[#006e2f]">{detailModalTarget.pk}</strong></div>
                  <div><span className="text-slate-500 font-sans block text-[10px]">Energi Metabolis:</span> <strong className="text-[#006e2f]">{detailModalTarget.em}</strong></div>
                  <div><span className="text-slate-500 font-sans block text-[10px]">Kalsium (Ca):</span> <strong>{detailModalTarget.ca}</strong></div>
                  <div><span className="text-slate-500 font-sans block text-[10px]">Fosfor (P):</span> <strong>{detailModalTarget.p}</strong></div>
                  <div><span className="text-slate-500 font-sans block text-[10px]">Lemak:</span> <strong>{detailModalTarget.fat || '-'}</strong></div>
                  <div><span className="text-slate-500 font-sans block text-[10px]">Serat:</span> <strong>{detailModalTarget.fiber || '-'}</strong></div>
                  <div><span className="text-slate-500 font-sans block text-[10px]">Pati:</span> <strong>{detailModalTarget.pati || '-'}</strong></div>
                  <div><span className="text-slate-500 font-sans block text-[10px]">Kadar Air:</span> <strong>{detailModalTarget.moisture || '-'}</strong></div>
                  <div><span className="text-slate-500 font-sans block text-[10px]">Abu:</span> <strong>{detailModalTarget.ash || '-'}</strong></div>
                  <div><span className="text-slate-500 font-sans block text-[10px]">Natrium (Na):</span> <strong>{detailModalTarget.sodium || '-'}</strong></div>
                  <div><span className="text-slate-500 font-sans block text-[10px]">Klorida (Cl):</span> <strong>{detailModalTarget.chloride || '-'}</strong></div>
                  <div><span className="text-slate-500 font-sans block text-[10px]">Lysine:</span> <strong>{detailModalTarget.lys}</strong></div>
                  <div><span className="text-slate-500 font-sans block text-[10px]">Methionine:</span> <strong>{detailModalTarget.met}</strong></div>
                  <div><span className="text-slate-500 font-sans block text-[10px]">Threonine:</span> <strong>{detailModalTarget.threonine || '-'}</strong></div>
                  <div><span className="text-slate-500 font-sans block text-[10px]">Tryptophan:</span> <strong>{detailModalTarget.tryptophan || '-'}</strong></div>
                </div>
              </div>

              {/* Nutrisi Kustom jika ada */}
              {customNutrientCols.length > 0 && (
                <div className="pt-2">
                  <span className="font-bold text-[11px] text-emerald-800 uppercase tracking-wider block mb-2">
                    Target Nutrisi Kustom:
                  </span>
                  <div className="grid grid-cols-2 gap-2 bg-emerald-50/30 p-2.5 rounded-[12px] border border-emerald-100 font-mono text-[11px]">
                    {customNutrientCols.map(cn => (
                      <div key={cn.id}>
                        <span className="text-slate-500 font-sans">{cn.name}:</span> <strong className="text-emerald-800">{detailModalTarget.customNutrientTargets?.[cn.id] || '-'}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Tombol Tambah Nutrisi Baru di dalam Pop-up Detail */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setDetailModalTarget(null);
                  handleStartAddNutrient();
                }}
                className="py-2 px-4 rounded-full bg-[#006e2f] hover:bg-[#005524] text-white text-[12px] font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm"
              >
                <span className="material-symbols-outlined text-[16px]">add_chart</span>
                <span>+ Tambah Nutrisi Baru</span>
              </button>

              <button
                type="button"
                onClick={() => setDetailModalTarget(null)}
                className="px-4 py-2 rounded-full border border-slate-200 text-slate-600 text-[12px] font-bold hover:bg-slate-50 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL TAMBAH KANDUNGAN NUTRISI BARU ================= */}
      {showAddNutrientModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4 animate-fadeIn">
          <div className="bg-white rounded-[24px] max-w-md w-full p-6 shadow-2xl border border-slate-100 flex flex-col gap-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-full bg-[#7cf994]/40 text-[#006e2f] flex items-center justify-center">
                  <span className="material-symbols-outlined text-[22px]">science</span>
                </div>
                <div>
                  <h3 className="font-bold text-[16px] text-[#121c2a]">Tambah Kandungan Nutrisi Baru</h3>
                  <p className="text-[11px] text-[#6d7b6c]">Tambahkan parameter nutrisi kustom ke preset</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAddNutrientModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="flex flex-col gap-3 text-[12px]">
              <div>
                <label className="font-bold text-[#121c2a] block mb-1">
                  Nama Kandungan Nutrisi <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="Contoh: Serat Kasar, Kolin, Zinc, Omega 3, Asam Amino..."
                  value={newNutrientName}
                  onChange={e => setNewNutrientName(e.target.value)}
                  className="w-full px-3 py-2 rounded-[12px] border border-slate-200 outline-none focus:border-[#006e2f] font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-[#121c2a] block mb-1">Satuan</label>
                  <select
                    value={newNutrientUnit}
                    onChange={e => setNewNutrientUnit(e.target.value)}
                    className="w-full px-3 py-2 rounded-[12px] border border-slate-200 outline-none focus:border-[#006e2f] bg-white font-mono"
                  >
                    <option value="%">% (Persen)</option>
                    <option value="kkal/kg">kkal/kg (Energi)</option>
                    <option value="ppm">ppm (Part Per Million)</option>
                    <option value="mg/kg">mg/kg</option>
                    <option value="g/kg">g/kg</option>
                    <option value="IU/kg">IU/kg (Vitamin)</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-[#121c2a] block mb-1">Kategori</label>
                  <select
                    value={newNutrientCategory}
                    onChange={e => setNewNutrientCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-[12px] border border-slate-200 outline-none focus:border-[#006e2f] bg-white"
                  >
                    <option value="Serat & Energi">Serat &amp; Energi</option>
                    <option value="Protein & Asam Amino">Protein &amp; Asam Amino</option>
                    <option value="Makro Mineral">Makro Mineral</option>
                    <option value="Mikro Mineral">Mikro Mineral</option>
                    <option value="Vitamin & Aditif">Vitamin &amp; Aditif</option>
                    <option value="Nutrisi Tambahan">Nutrisi Tambahan</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-[#121c2a] block mb-1">
                  Kandungan Rata-rata Awal di Bahan Baku
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.1"
                    value={newNutrientDefaultValue}
                    onChange={e => setNewNutrientDefaultValue(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-[12px] border border-slate-200 outline-none focus:border-[#006e2f] font-mono pr-14"
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-[11px]">
                    {newNutrientUnit}
                  </span>
                </div>
                <p className="text-[10px] text-[#6d7b6c] mt-1">
                  Nilai ini akan diisikan ke bahan baku yang ada dan bisa Anda edit kapan saja langsung di tabel.
                </p>
              </div>

              <div className="p-3 bg-emerald-50 rounded-[14px] border border-emerald-200 flex items-start gap-2 text-[11px] text-[#006e2f]">
                <span className="material-symbols-outlined text-[17px] shrink-0 mt-0.5">info</span>
                <p className="leading-snug">
                  Setelah nutrisi disimpan, Anda akan <strong>otomatis diarahkan ke popup target</strong> untuk mengisi batas kebutuhan nutrisi ini pada spesifikasi pakan Anda.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowAddNutrientModal(false)}
                className="px-4 py-2 rounded-full border border-slate-200 text-slate-600 text-[12px] font-bold hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleCommitNewNutrient}
                className="px-5 py-2 rounded-full bg-[#006e2f] hover:bg-[#005524] text-white text-[12px] font-bold cursor-pointer transition-all shadow-sm flex items-center gap-1.5"
              >
                <span>Lanjut &amp; Atur Target</span>
                <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL POP-UP OTOMATIS ALERTING UNTUK MENGISI TARGET NUTRISI BARU ================= */}
      {pendingNutrientForTargets && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4 animate-fadeIn">
          <div className="bg-white rounded-[26px] max-w-lg w-full p-6 shadow-2xl border border-emerald-200 flex flex-col gap-4 max-h-[90vh] overflow-y-auto phone-scrollbar animate-scaleUp">
            {/* Header Alerting Pop-Up */}
            <div className="p-4 bg-emerald-50 rounded-[20px] border border-emerald-200 flex items-start gap-3">
              <div className="w-11 h-11 rounded-full bg-[#7cf994] text-[#006e2f] flex items-center justify-center shrink-0 shadow-xs">
                <span className="material-symbols-outlined text-[24px]">verified</span>
              </div>
              <div>
                <h3 className="font-extrabold text-[15px] text-[#121c2a]">
                  Kandungan Nutrisi Baru Ditambahkan!
                </h3>
                <p className="text-[11px] text-[#006e2f] leading-relaxed mt-0.5">
                  Nutrisi <strong>{pendingNutrientForTargets.name} ({pendingNutrientForTargets.unit})</strong> telah dimasukkan ke matriks bahan baku. Sekarang tentukan target kebutuhan nutrisi ini pada masing-masing fase pakan agar Linear Programming dapat menghitung formulasinya secara presisi.
                </p>
              </div>
            </div>

            {/* Form Input Target Tiap Fase */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between pb-1 border-b border-slate-100">
                <span className="font-bold text-[12px] text-[#121c2a]">
                  Tentukan Target untuk "{pendingNutrientForTargets.name}"
                </span>
                <span className="text-[10px] text-[#6d7b6c]">{editableTargets.length} Fase Pakan</span>
              </div>

              <div className="flex flex-col gap-2.5 max-h-[45vh] overflow-y-auto pr-1 phone-scrollbar">
                {editableTargets.map((target) => (
                  <div
                    key={target.id}
                    className="p-3 rounded-[16px] bg-[#f8f9ff] border border-[#e6eeff] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[16px] text-[#006e2f]">
                          {target.category === 'broiler' ? 'pets' : 'egg'}
                        </span>
                        <h4 className="font-bold text-[12px] text-[#121c2a] truncate">{target.phase}</h4>
                      </div>
                      <span className="text-[10px] text-[#6d7b6c] block mt-0.5">{target.standardBadge}</span>
                    </div>

                    <div className="w-full sm:w-44 shrink-0">
                      <input
                        type="text"
                        value={targetInputsForNewNutrient[target.id] ?? ''}
                        onChange={e => {
                          const val = e.target.value;
                          setTargetInputsForNewNutrient(prev => ({
                            ...prev,
                            [target.id]: val
                          }));
                        }}
                        placeholder={`misal: 3.5 - 5.0 ${pendingNutrientForTargets.unit}`}
                        className="w-full px-3 py-1.5 rounded-[10px] border border-emerald-300 bg-white text-[12px] font-mono font-bold text-[#006e2f] outline-none focus:border-[#006e2f]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Aksi Selesai */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={handleApplyNewNutrientTargets}
                className="w-full py-2.5 rounded-full bg-[#006e2f] hover:bg-[#005524] text-white font-bold text-[13px] flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-all active:scale-95"
              >
                <span className="material-symbols-outlined text-[18px]">check_circle</span>
                <span>Terapkan Target Nutrisi Baru</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL KONFIRMASI SIMPAN PERUBAHAN SEBELUM BERPINDAH ================= */}
      {showUnsavedPrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-fadeIn">
          <div className="bg-white rounded-[24px] max-w-md w-full p-6 shadow-2xl border border-slate-100 flex flex-col gap-4 text-center">
            <div className="w-14 h-14 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
              <span className="material-symbols-outlined text-[30px]">warning</span>
            </div>
            <div>
              <h3 className="font-extrabold text-[17px] text-[#121c2a]">Simpan Perubahan di Preset Ini?</h3>
              <p className="text-[12px] text-[#6d7b6c] mt-1">
                Anda memiliki perubahan pada bahan baku atau target di preset <strong>{currentPreset.name}</strong> yang belum disimpan. Apakah Anda ingin menyimpannya sekarang?
              </p>
            </div>
            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  handleSavePresetChanges();
                  setShowUnsavedPrompt(false);
                  if (pendingInternalAction) {
                    pendingInternalAction();
                    setPendingInternalAction(null);
                  }
                }}
                className="w-full py-2.5 px-4 rounded-full bg-[#006e2f] hover:bg-[#005524] text-white font-bold text-[13px] flex items-center justify-center gap-1.5 shadow-sm cursor-pointer transition-all active:scale-95"
              >
                <span className="material-symbols-outlined text-[17px]">save</span>
                <span>Simpan Perubahan &amp; Lanjutkan</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowUnsavedPrompt(false);
                  setHasUnsavedChanges(false);
                  onDirtyStateChange?.(false);
                  if (pendingInternalAction) {
                    pendingInternalAction();
                    setPendingInternalAction(null);
                  }
                }}
                className="w-full py-2.5 px-4 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[13px] flex items-center justify-center gap-1.5 cursor-pointer transition-all"
              >
                <span className="material-symbols-outlined text-[17px]">delete_sweep</span>
                <span>Buang Perubahan</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowUnsavedPrompt(false);
                  setPendingInternalAction(null);
                }}
                className="w-full py-2 px-4 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[12px] cursor-pointer transition-all"
              >
                Batal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL IMPOR CSV ================= */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4 animate-fadeIn">
          <div className="bg-white rounded-[24px] max-w-lg w-full p-6 shadow-2xl border border-slate-100 flex flex-col gap-4 max-h-[90vh] overflow-y-auto phone-scrollbar">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-full bg-[#7cf994]/40 text-[#006e2f] flex items-center justify-center">
                  <span className="material-symbols-outlined text-[22px]">upload_file</span>
                </div>
                <div>
                  <h3 className="font-bold text-[16px] text-[#121c2a]">Impor Matriks Bahan Baku (CSV)</h3>
                  <p className="text-[11px] text-[#6d7b6c]">Unggah file CSV atau tempel teks data uji lab</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowImportModal(false);
                  setImportError(null);
                }}
                className="text-slate-400 hover:text-slate-600"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="flex flex-col gap-3 text-[12px]">
              <div>
                <label className="font-bold text-[#121c2a] block mb-1">Nama Preset Impor</label>
                <input
                  type="text"
                  placeholder="Contoh: Hasil Uji Lab Nutrisi Mandiri 2026"
                  value={importPresetName}
                  onChange={e => setImportPresetName(e.target.value)}
                  className="w-full px-3 py-2 rounded-[12px] border border-slate-200 outline-none focus:border-[#006e2f]"
                />
              </div>

              <div>
                <label className="font-bold text-[#121c2a] block mb-1">Unggah File CSV</label>
                <input
                  type="file"
                  accept=".csv,.txt"
                  onChange={handleFileUpload}
                  className="w-full text-[12px] file:mr-3 file:py-1.5 file:px-3 file:rounded-full file:border-0 file:text-[11px] file:font-bold file:bg-[#eff4ff] file:text-[#006e2f] hover:file:bg-[#dbe7ff] cursor-pointer"
                />
              </div>

              <div>
                <label className="font-bold text-[#121c2a] block mb-1">Atau Tempel Teks CSV di Sini</label>
                <textarea
                  rows={5}
                  placeholder={`Nama Bahan,PK,EM,Ca,P,Harga\nJagung Kuning,8.8,3380,0.03,0.30,4800\nBungkil Kedelai (SBM),45.5,2250,0.30,0.65,9200`}
                  value={importInputText}
                  onChange={e => {
                    setImportInputText(e.target.value);
                    setImportError(null);
                  }}
                  className="w-full p-3 rounded-[14px] border border-slate-200 font-mono text-[11px] outline-none focus:border-[#006e2f]"
                />
              </div>

              {importError && (
                <div className="p-2.5 rounded-[10px] bg-rose-50 border border-rose-200 text-rose-700 text-[11px] flex items-center gap-2">
                  <span className="material-symbols-outlined text-[16px]">error</span>
                  <span>{importError}</span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setShowImportModal(false);
                  setImportError(null);
                }}
                className="px-4 py-2 rounded-full border border-slate-200 text-slate-600 text-[12px] font-bold hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handlePreExecuteImport}
                className="px-5 py-2 rounded-full bg-[#006e2f] hover:bg-[#005524] text-white text-[12px] font-bold cursor-pointer transition-all shadow-sm"
              >
                Simpan &amp; Terapkan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= ALERTING POP-UP KONFIRMASI GANTI BAHAN BAKU DARI CSV ================= */}
      {showImportConfirmAlert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-[24px] max-w-md w-full p-6 shadow-2xl border border-slate-100 flex flex-col gap-4 text-center animate-scaleUp">
            <div className="w-14 h-14 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto shadow-xs">
              <span className="material-symbols-outlined text-[32px]">warning</span>
            </div>
            <div>
              <h3 className="font-extrabold text-[17px] text-[#121c2a]">
                {isViewingDetail ? 'Ganti Bahan Baku Preset Ini?' : 'Konfirmasi Impor CSV'}
              </h3>
              <p className="text-[12px] text-[#6d7b6c] mt-1.5 leading-relaxed">
                {isViewingDetail ? (
                  <>
                    Apakah bahan baku di preset <strong className="text-[#121c2a]">"{currentPreset?.name}"</strong> akan diganti dengan data dari file CSV ini?
                    <br />
                    <span className="text-emerald-700 font-semibold mt-1 inline-block">
                      {parsedImportData?.parsedIngredients.length || parsedImportData?.matchedCount} bahan baku dari file akan menggantikan daftar bahan baku saat ini.
                    </span>
                  </>
                ) : (
                  <>
                    Apakah Anda ingin mengimpor file CSV ini untuk membuat preset bahan baku baru?
                    <br />
                    <span className="text-emerald-700 font-semibold mt-1 inline-block">
                      {parsedImportData?.parsedIngredients.length || parsedImportData?.matchedCount} bahan baku terdeteksi.
                    </span>
                  </>
                )}
              </p>
            </div>
            <div className="flex items-center gap-2.5 justify-center mt-2">
              <button
                type="button"
                onClick={() => setShowImportConfirmAlert(false)}
                className="flex-1 py-2.5 rounded-full bg-slate-100 hover:bg-slate-200 text-[#121c2a] text-[12px] font-bold transition-all cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmApplyImport}
                className="flex-1 py-2.5 rounded-full bg-[#006e2f] hover:bg-[#005524] text-white text-[12px] font-extrabold transition-all cursor-pointer shadow-xs active:scale-95"
              >
                {isViewingDetail ? 'Ganti Bahan Baku' : 'Impor Preset'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification with Interactive Undo Button */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#121c2a] text-white px-4 py-2.5 rounded-full shadow-2xl border border-slate-700 text-[12px] font-semibold flex items-center gap-2.5 animate-fadeIn">
          <span className="material-symbols-outlined text-[#7cf994] text-[18px]">info</span>
          <span>{toast.message}</span>
          {toast.onUndo && (
            <button
              type="button"
              onClick={() => {
                toast.onUndo?.();
                setToast(null);
              }}
              className="ml-1 px-2.5 py-0.5 rounded-full bg-[#7cf994] text-[#005524] text-[11px] font-bold hover:bg-emerald-300 transition-colors cursor-pointer flex items-center gap-1 shadow-xs active:scale-95"
            >
              <span className="material-symbols-outlined text-[14px]">undo</span>
              <span>Urungkan (Ctrl+Z)</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
