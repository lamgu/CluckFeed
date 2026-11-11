import React, { useState, useMemo, useEffect } from 'react';
import { Ingredient, LivestockType, AgeUnit, TargetNutrisi } from '../types';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { OfflineAiNotice } from '../components/OfflineAiNotice';
import {
  NutrientConstraintSpec,
  NUTRIENT_SPECS,
  PHASE_PRESETS,
  buildConstraintsFromPreset
} from '../utils/lpSolver';
import {
  getStoredMatrixPresets,
  saveMatrixPreset,
  MatrixPreset,
  PresetTargetSpec
} from '../data/matrixPresets';

interface TargetRowItem {
  id: string;
  name: string; // Spesifikasi Pakan (Kolom 1)
  ageWeek: string; // Umur Pakan dalam satuan Minggu (Kolom 2)
  category: LivestockType; // Pedaging / Petelur
  protein: string;
  energy: string;
  calcium: string;
  phosphorus: string;
  fat: string;
  fiber: string;
  pati: string;
  moisture: string;
  ash: string;
  sodium: string;
  chloride: string;
  lysine: string;
  methionine: string;
  threonine: string;
  tryptophan: string;
  isAiFilled?: boolean;
}

interface WorkflowStep2TargetMatchingProps {
  ingredients: Ingredient[];
  masterIngredients: Ingredient[];
  presetTargets?: any[];
  activePresetName?: string;
  livestock: LivestockType;
  setLivestock: (l: LivestockType) => void;
  ageValue: number;
  setAgeValue: (a: number) => void;
  ageUnit: AgeUnit;
  setAgeUnit: (u: AgeUnit) => void;
  batchKg: number;
  setBatchKg: (b: number) => void;
  onAddIngredient: (ing: any) => Promise<any>;
  onApplyRecommendedAndReturnToStep1?: (updatedIngredients: Ingredient[], currentTargets?: any[]) => void;
  onSavePresetTarget?: (preset: any) => Promise<any> | any;
  onSaveSuccess?: () => void;
  onProceedToFormulation: (customNutrients?: Partial<TargetNutrisi>, customConstraints?: NutrientConstraintSpec[], targetPhaseName?: string) => void;
  onBack: () => void;
  onGoHome?: () => void;
}

// Preset Berbagai Target Default CluckFeed (Multi-Target Rows)
const DEFAULT_CLUCKFEED_TARGET_ROWS: TargetRowItem[] = [
  {
    id: 'sni-broiler-starter',
    name: 'Broiler Starter',
    ageWeek: '0 - 2 Minggu',
    category: 'broiler',
    protein: '21.0',
    energy: '2900',
    calcium: '0.95',
    phosphorus: '0.45',
    fat: '3.0',
    fiber: '5.0',
    pati: '37.0',
    moisture: '14.0',
    ash: '8.0',
    sodium: '0.18',
    chloride: '0.20',
    lysine: '1.20',
    methionine: '0.48',
    threonine: '0.85',
    tryptophan: '0.21'
  },
  {
    id: 'sni-broiler-grower',
    name: 'Broiler Grower',
    ageWeek: '3 - 4 Minggu',
    category: 'broiler',
    protein: '19.0',
    energy: '2950',
    calcium: '0.85',
    phosphorus: '0.40',
    fat: '3.0',
    fiber: '5.5',
    pati: '36.0',
    moisture: '14.0',
    ash: '8.0',
    sodium: '0.18',
    chloride: '0.20',
    lysine: '1.10',
    methionine: '0.45',
    threonine: '0.78',
    tryptophan: '0.20'
  },
  {
    id: 'sni-broiler-finisher',
    name: 'Broiler Finisher',
    ageWeek: '5 - 6 Minggu',
    category: 'broiler',
    protein: '18.0',
    energy: '3050',
    calcium: '0.80',
    phosphorus: '0.35',
    fat: '3.0',
    fiber: '6.0',
    pati: '36.0',
    moisture: '14.0',
    ash: '8.0',
    sodium: '0.18',
    chloride: '0.20',
    lysine: '1.00',
    methionine: '0.42',
    threonine: '0.70',
    tryptophan: '0.19'
  },
  {
    id: 'sni-layer-starter',
    name: 'Layer Starter',
    ageWeek: '0 - 5 Minggu',
    category: 'layer',
    protein: '20.0',
    energy: '2950',
    calcium: '0.90',
    phosphorus: '0.45',
    fat: '3.0',
    fiber: '6.0',
    pati: '37.0',
    moisture: '14.0',
    ash: '8.0',
    sodium: '0.18',
    chloride: '0.20',
    lysine: '1.00',
    methionine: '0.50',
    threonine: '0.71',
    tryptophan: '0.22'
  },
  {
    id: 'sni-layer-grower',
    name: 'Layer Grower (Pullet)',
    ageWeek: '6 - 17 Minggu',
    category: 'layer',
    protein: '16.0',
    energy: '2800',
    calcium: '0.85',
    phosphorus: '0.40',
    fat: '3.0',
    fiber: '7.0',
    pati: '35.0',
    moisture: '14.0',
    ash: '8.0',
    sodium: '0.18',
    chloride: '0.20',
    lysine: '0.85',
    methionine: '0.40',
    threonine: '0.65',
    tryptophan: '0.19'
  },
  {
    id: 'sni-layer-production',
    name: 'Layer Fase Produksi Bertelur',
    ageWeek: '> 18 Minggu',
    category: 'layer',
    protein: '17.5',
    energy: '2750',
    calcium: '3.80',
    phosphorus: '0.42',
    fat: '3.0',
    fiber: '7.0',
    pati: '35.0',
    moisture: '14.0',
    ash: '12.0',
    sodium: '0.18',
    chloride: '0.20',
    lysine: '0.85',
    methionine: '0.42',
    threonine: '0.68',
    tryptophan: '0.20'
  }
];

// Bahan Baku Rekomendasi AI saat defisit bahan
const AI_RECOMMENDED_INGREDIENTS = [
  {
    id: 'tepung-batu',
    name: 'Tepung Batu Kapur (CaCO3)',
    category: 'mineral',
    price: 850,
    protein: 0,
    energy: 0,
    calcium: 38.0,
    phosphorus: 0.02,
    phosAvailable: 0.02,
    sodium: 0.05,
    chloride: 0.02,
    fiber: 0,
    fat: 0,
    lysine: 0,
    methionine: 0,
    inStockKg: 200,
    reason: 'Solusi Kalsium (Ca 38%): Menutupi defisit kalsium agar mencapai standar SNI tanpa menaikkan biaya.'
  },
  {
    id: 'sbm-impor',
    name: 'Bungkil Kedelai (SBM 46%)',
    category: 'protein',
    price: 9400,
    protein: 46.0,
    energy: 2350,
    calcium: 0.30,
    phosphorus: 0.65,
    phosAvailable: 0.25,
    sodium: 0.02,
    chloride: 0.05,
    fiber: 5.5,
    fat: 1.5,
    lysine: 2.85,
    methionine: 0.62,
    inStockKg: 300,
    reason: 'Solusi Protein Kasar (PK 46%): Meningkatkan kandungan protein dan asam amino esensial.'
  },
  {
    id: 'dcp',
    name: 'Dicalcium Phosphate (DCP)',
    category: 'mineral',
    price: 13500,
    protein: 0,
    energy: 0,
    calcium: 24.0,
    phosphorus: 18.0,
    phosAvailable: 18.0,
    sodium: 0.05,
    chloride: 0.02,
    fiber: 0,
    fat: 0,
    lysine: 0,
    methionine: 0,
    inStockKg: 100,
    reason: 'Solusi Fosfor & Kalsium: Memenuhi kebutuhan Fosfor Tersedia (aP 18%) dan Kalsium (24%).'
  },
  {
    id: 'cpo-oil',
    name: 'Minyak Sawit / CPO',
    category: 'energi',
    price: 14000,
    protein: 0,
    energy: 8000,
    calcium: 0,
    phosphorus: 0,
    phosAvailable: 0,
    sodium: 0,
    chloride: 0,
    fiber: 0,
    fat: 99.0,
    lysine: 0,
    methionine: 0,
    inStockKg: 150,
    reason: 'Solusi Energi Metabolis (8000 kkal): Mendongkrak energi ransum dengan cepat.'
  }
];

// Helper: Konversi data preset menjadi TargetRowItem[]
const convertPresetToTargetRows = (items: any[]): TargetRowItem[] => {
  return items.map((item, idx) => {
    if (item.protein !== undefined && item.name) {
      return {
        id: item.id || `preset-target-${Date.now()}-${idx}`,
        name: item.name,
        ageWeek: item.ageWeek || '0 - 4 Minggu',
        category: (item.category === 'layer' ? 'layer' : 'broiler') as LivestockType,
        protein: String(item.protein || '20.0'),
        energy: String(item.energy || '2950'),
        calcium: String(item.calcium || '0.90'),
        phosphorus: String(item.phosphorus || '0.40'),
        fat: String(item.fat || '3.0'),
        fiber: String(item.fiber || '5.5'),
        pati: String(item.pati || '36.0'),
        moisture: String(item.moisture || '14.0'),
        ash: String(item.ash || '8.0'),
        sodium: String(item.sodium || '0.18'),
        chloride: String(item.chloride || '0.20'),
        lysine: String(item.lysine || '1.10'),
        methionine: String(item.methionine || '0.45'),
        threonine: String(item.threonine || '0.78'),
        tryptophan: String(item.tryptophan || '0.20'),
        isAiFilled: item.isAiFilled
      };
    }
    return {
      id: `spec-target-${Date.now()}-${idx}`,
      name: item.phase || `Target ${idx + 1}`,
      ageWeek: item.phase?.includes('Minggu') || item.phase?.includes('Hari') ? item.phase : '0 - 4 Minggu',
      category: (item.category === 'layer' ? 'layer' : 'broiler') as LivestockType,
      protein: String(item.pk || '20.0').replace(/[^0-9.]/g, '') || '20.0',
      energy: String(item.em || '2950').replace(/[^0-9.]/g, '') || '2950',
      calcium: String(item.ca || '0.90').replace(/[^0-9.]/g, '') || '0.90',
      phosphorus: String(item.p || '0.40').replace(/[^0-9.]/g, '') || '0.40',
      fat: '3.0',
      fiber: '5.5',
      pati: '36.0',
      moisture: '14.0',
      ash: '8.0',
      sodium: '0.18',
      chloride: '0.20',
      lysine: String(item.lys || '1.10').replace(/[^0-9.]/g, '') || '1.10',
      methionine: String(item.met || '0.45').replace(/[^0-9.]/g, '') || '0.45',
      threonine: '0.78',
      tryptophan: '0.20'
    };
  });
};

export const WorkflowStep2TargetMatching: React.FC<WorkflowStep2TargetMatchingProps> = ({
  ingredients,
  masterIngredients,
  presetTargets,
  activePresetName,
  livestock,
  setLivestock,
  ageValue,
  setAgeValue,
  ageUnit,
  setAgeUnit,
  batchKg,
  setBatchKg,
  onAddIngredient,
  onApplyRecommendedAndReturnToStep1,
  onSavePresetTarget,
  onSaveSuccess,
  onProceedToFormulation,
  onBack,
  onGoHome
}) => {
  const { isOnline } = useOnlineStatus();
  // Stored presets list for choosing targets from previous presets
  const [storedPresets, setStoredPresets] = useState<MatrixPreset[]>(() => getStoredMatrixPresets());

  useEffect(() => {
    setStoredPresets(getStoredMatrixPresets());
  }, []);

  // Mode selection state: 'default' | 'custom' | 'preset'
  const [targetMode, setTargetMode] = useState<'default' | 'custom' | 'preset'>(() => {
    return presetTargets && presetTargets.length > 0 ? 'preset' : 'default';
  });

  // Pop-up awal pilihan target (jika preset sudah ada, jangan otomatis pop-up)
  const [showChoiceModal, setShowChoiceModal] = useState<boolean>(() => {
    return !presetTargets || presetTargets.length === 0;
  });

  // Modal Rekomendasi Bahan Baku AI
  const [showAiRecommendationModal, setShowAiRecommendationModal] = useState<boolean>(false);
  const [isApplyingRecommendation, setIsApplyingRecommendation] = useState<boolean>(false);

  // Active ingredients list in this screen (allows dynamic addition of recommended items)
  const [activeIngredients, setActiveIngredients] = useState<Ingredient[]>(ingredients);

  useEffect(() => {
    setActiveIngredients(ingredients);
  }, [ingredients]);

  // Target Rows State (Tabel Berbagai Target)
  const [targetRows, setTargetRows] = useState<TargetRowItem[]>(() => {
    if (presetTargets && presetTargets.length > 0) {
      return convertPresetToTargetRows(presetTargets);
    }
    return DEFAULT_CLUCKFEED_TARGET_ROWS.map(r => ({ ...r }));
  });

  useEffect(() => {
    if (presetTargets && presetTargets.length > 0) {
      setTargetRows(convertPresetToTargetRows(presetTargets));
      setTargetMode('preset');
      setShowChoiceModal(false);
    }
  }, [presetTargets]);

  // Modal Simpan Preset (Nama Preset & Icon Selector)
  const [showSavePresetModal, setShowSavePresetModal] = useState<boolean>(false);
  const [presetNameInput, setPresetNameInput] = useState<string>('');
  const [selectedIcon, setSelectedIcon] = useState<string>('grain');

  // Kotak Informasi Alerting yang Muncul Hanya Ketika Diklik
  const [showDeficitAlert, setShowDeficitAlert] = useState<boolean>(false);

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Target pertama untuk fallback formulasi / header label
  const primaryTarget = useMemo(() => {
    return targetRows[0] || DEFAULT_CLUCKFEED_TARGET_ROWS[0];
  }, [targetRows]);

  // =========================================================================
  // VERIFIKASI BAHAN BAKU: Apakah Bahan Baku Memenuhi Seluruh Target dalam Tabel?
  // =========================================================================
  const verificationResult = useMemo(() => {
    const list = activeIngredients.filter(i => i.selected !== false);
    if (list.length === 0) {
      return {
        isSatisfied: false,
        deficits: [
          {
            nutrientId: 'empty',
            name: 'Bahan Baku Kosong',
            currentMax: 0,
            requiredMin: 1,
            unit: 'bahan',
            msg: 'Belum ada bahan baku yang dipilih atau ditambahkan.'
          }
        ]
      };
    }

    const maxProtein = Math.max(...list.map(i => Number(i.protein) || 0));
    const maxEnergy = Math.max(...list.map(i => Number(i.energy) || 0));
    const maxCalcium = Math.max(...list.map(i => Number(i.calcium) || 0));
    const maxPhosphorus = Math.max(...list.map(i => Number(i.phosAvailable || i.phosphorus) || 0));

    const deficits: {
      nutrientId: string;
      name: string;
      currentMax: number;
      requiredMin: number;
      unit: string;
      msg: string;
    }[] = [];

    // Evaluasi kecukupan bahan baku terhadap seluruh target yang ada
    targetRows.forEach(target => {
      const reqPK = parseFloat(target.protein) || 0;
      const reqEM = parseFloat(target.energy) || 0;
      const reqCa = parseFloat(target.calcium) || 0;
      const reqP = parseFloat(target.phosphorus) || 0;

      // 1. Kalsium
      if (maxCalcium < reqCa && !deficits.some(d => d.nutrientId === 'calcium')) {
        deficits.push({
          nutrientId: 'calcium',
          name: 'Kalsium (Ca)',
          currentMax: Number(maxCalcium.toFixed(2)),
          requiredMin: reqCa,
          unit: '%',
          msg: `Kandungan Kalsium tertinggi hanya ${maxCalcium.toFixed(2)}%, sedangkan target "${target.name}" butuh minimal ${reqCa}%.`
        });
      }

      // 2. Protein Kasar
      if (maxProtein < reqPK && !deficits.some(d => d.nutrientId === 'protein')) {
        deficits.push({
          nutrientId: 'protein',
          name: 'Protein Kasar (PK)',
          currentMax: Number(maxProtein.toFixed(1)),
          requiredMin: reqPK,
          unit: '%',
          msg: `Kandungan Protein tertinggi hanya ${maxProtein.toFixed(1)}%, sedangkan target "${target.name}" butuh minimal ${reqPK}%.`
        });
      }

      // 3. Energi Metabolis
      if (maxEnergy < reqEM && !deficits.some(d => d.nutrientId === 'em')) {
        deficits.push({
          nutrientId: 'em',
          name: 'Energi Metabolis (EM)',
          currentMax: Math.round(maxEnergy),
          requiredMin: reqEM,
          unit: 'kkal',
          msg: `Kandungan Energi tertinggi hanya ${Math.round(maxEnergy)} kkal, sedangkan target "${target.name}" butuh minimal ${reqEM} kkal.`
        });
      }

      // 4. Fosfor
      if (maxPhosphorus < reqP && !deficits.some(d => d.nutrientId === 'phosphorus')) {
        deficits.push({
          nutrientId: 'phosphorus',
          name: 'Fosfor (P)',
          currentMax: Number(maxPhosphorus.toFixed(2)),
          requiredMin: reqP,
          unit: '%',
          msg: `Fosfor tertinggi hanya ${maxPhosphorus.toFixed(2)}%, sedangkan target "${target.name}" butuh minimal ${reqP}%.`
        });
      }
    });

    return {
      isSatisfied: deficits.length === 0,
      deficits
    };
  }, [activeIngredients, targetRows]);

  // Handler: Muat Target dari Preset Tersimpan
  const handleLoadTargetsFromPreset = (preset: MatrixPreset) => {
    const raw = preset.targetRows || preset.targetSpecs;
    if (!raw || raw.length === 0) {
      showToast(`Preset "${preset.name}" tidak memiliki data target tersimpan.`);
      return;
    }
    const converted = convertPresetToTargetRows(raw);
    setTargetRows(converted);
    setTargetMode('preset');
    setShowChoiceModal(false);
    showToast(`✓ Berhasil memuat ${converted.length} target dari preset "${preset.name}"!`);
  };

  // Handler: Ganti Mode Target dari Pop-up
  const handleSelectMode = (mode: 'default' | 'custom') => {
    setTargetMode(mode);
    setShowChoiceModal(false);

    if (mode === 'default') {
      setTargetRows(DEFAULT_CLUCKFEED_TARGET_ROWS.map(r => ({ ...r })));
      showToast('✓ Memuat berbagai Target Standar CluckFeed (SNI)');
    } else {
      // Mode Target Baru: Siapkan target kustom awal yang bisa ditambah bebas oleh user
      const initialCustomRows: TargetRowItem[] = [
        {
          id: `custom-target-${Date.now()}-1`,
          name: 'Target Broiler Mandiri (Starter)',
          ageWeek: '0 - 2 Minggu',
          category: 'broiler',
          protein: '21.0',
          energy: '2950',
          calcium: '0.95',
          phosphorus: '0.45',
          fat: '3.0',
          fiber: '5.0',
          pati: '37.0',
          moisture: '14.0',
          ash: '8.0',
          sodium: '0.18',
          chloride: '0.20',
          lysine: '1.20',
          methionine: '0.48',
          threonine: '0.80',
          tryptophan: '0.20'
        },
        {
          id: `custom-target-${Date.now()}-2`,
          name: 'Target Broiler Mandiri (Finisher)',
          ageWeek: '4 - 6 Minggu',
          category: 'broiler',
          protein: '18.5',
          energy: '3050',
          calcium: '0.80',
          phosphorus: '0.35',
          fat: '3.0',
          fiber: '6.0',
          pati: '36.0',
          moisture: '14.0',
          ash: '8.0',
          sodium: '0.18',
          chloride: '0.20',
          lysine: '1.05',
          methionine: '0.42',
          threonine: '0.72',
          tryptophan: '0.19'
        }
      ];
      setTargetRows(initialCustomRows);
      showToast('✓ Mode Target Baru: Anda dapat menambahkan berbagai target nutrisi');
    }
  };

  // Handler: Tambah Baris Target Baru
  const handleAddTargetRow = () => {
    const newId = `custom-target-${Date.now()}-${targetRows.length + 1}`;
    const isBroiler = livestock === 'broiler';
    const newRow: TargetRowItem = {
      id: newId,
      name: `Target Ransum Khusus ${targetRows.length + 1}`,
      ageWeek: isBroiler ? '3 - 4 Minggu' : '18 - 80 Minggu',
      category: isBroiler ? 'broiler' : 'layer',
      protein: isBroiler ? '19.0' : '17.5',
      energy: isBroiler ? '2950' : '2750',
      calcium: isBroiler ? '0.85' : '3.80',
      phosphorus: '0.40',
      fat: '3.0',
      fiber: '5.5',
      pati: '36.0',
      moisture: '14.0',
      ash: '8.0',
      sodium: '0.18',
      chloride: '0.20',
      lysine: '1.10',
      methionine: '0.45',
      threonine: '0.78',
      tryptophan: '0.20'
    };

    setTargetRows(prev => [...prev, newRow]);
    showToast(`✓ Baris target "${newRow.name}" berhasil ditambahkan.`);
  };

  // Handler: Hapus Baris Target
  const handleRemoveTargetRow = (id: string) => {
    if (targetRows.length <= 1) {
      showToast('Minimal harus ada 1 baris target nutrisi.');
      return;
    }
    setTargetRows(prev => prev.filter(r => r.id !== id));
    showToast('Baris target telah dihapus.');
  };

  // Handler: Update Nilai Sel Tabel Target
  const handleCellChange = (id: string, field: keyof TargetRowItem, value: any) => {
    setTargetRows(prev => prev.map(r => (r.id === id ? { ...r, [field]: value } : r)));
  };

  // Handler: AI Auto-fill Baris Target
  const handleAiAutoFillRow = (id: string) => {
    if (!isOnline) {
      showToast('Offline: tidak dapat menggunakan fitur AI');
      return;
    }

    const row = targetRows.find(r => r.id === id);
    if (!row) return;

    const lowerName = row.name.toLowerCase();
    const isLayer = row.category === 'layer' || lowerName.includes('layer') || lowerName.includes('telur') || lowerName.includes('pullet');

    let pk = '20.0';
    let em = '2950';
    let ca = '0.90';
    let p = '0.45';

    if (isLayer) {
      if (lowerName.includes('starter')) {
        pk = '20.0'; em = '2950'; ca = '0.95'; p = '0.45';
      } else if (lowerName.includes('grower') || lowerName.includes('pullet')) {
        pk = '16.0'; em = '2800'; ca = '0.90'; p = '0.40';
      } else {
        pk = '17.5'; em = '2750'; ca = '3.80'; p = '0.42';
      }
    } else {
      if (lowerName.includes('starter')) {
        pk = '21.5'; em = '2900'; ca = '0.95'; p = '0.45';
      } else if (lowerName.includes('finisher')) {
        pk = '18.0'; em = '3050'; ca = '0.80'; p = '0.35';
      } else {
        pk = '19.5'; em = '2950'; ca = '0.85'; p = '0.40';
      }
    }

    setTargetRows(prev => prev.map(r => {
      if (r.id !== id) return r;
      return {
        ...r,
        protein: pk,
        energy: em,
        calcium: ca,
        phosphorus: p,
        isAiFilled: true
      };
    }));

    showToast(`✨ AI berhasil melengkapi nilai target untuk "${row.name}"!`);
  };

  // Handler: AI Auto-fill Semua Baris Target
  const handleAiAutoFillAllRows = () => {
    if (!isOnline) {
      showToast('Offline: tidak dapat menggunakan fitur AI');
      return;
    }
    targetRows.forEach(r => handleAiAutoFillRow(r.id));
    showToast('✨ Seluruh baris target berhasil dilengkapi oleh AI!');
  };

  // Handler: Tambahkan Bahan Baku Rekomendasi AI secara Otomatis
  const handleApplyRecommendedIngredients = async () => {
    if (!isOnline) {
      showToast('Offline: tidak dapat menggunakan fitur AI');
      return;
    }
    setIsApplyingRecommendation(true);
    try {
      const addedItems: Ingredient[] = [];
      for (const rec of AI_RECOMMENDED_INGREDIENTS) {
        const alreadyExists = activeIngredients.some(i => i.name.toLowerCase().includes(rec.name.toLowerCase().slice(0, 8)));
        if (!alreadyExists) {
          const newIng: Partial<Ingredient> = {
            id: `rec-${rec.id}-${Date.now()}`,
            name: rec.name,
            subname: `Bahan Rekomendasi AI • ${rec.category.toUpperCase()}`,
            category: rec.category as any,
            defaultPrice: rec.price,
            currentPrice: rec.price,
            protein: rec.protein,
            energy: rec.energy,
            calcium: rec.calcium,
            phosphorus: rec.phosphorus,
            phosAvailable: rec.phosAvailable,
            sodium: rec.sodium,
            chloride: rec.chloride,
            fiber: rec.fiber,
            fat: rec.fat,
            lysine: rec.lysine,
            methionine: rec.methionine,
            inStockKg: rec.inStockKg,
            selected: true,
            minConstraint: 0,
            maxConstraint: rec.category === 'mineral' ? 5 : 35
          };
          
          addedItems.push(newIng as Ingredient);
        }
      }

      const updatedList = [...activeIngredients, ...addedItems];
      setActiveIngredients(updatedList);
      setShowAiRecommendationModal(false);
      showToast('✓ Bahan rekomendasi berhasil ditambahkan! Mengalihkan ke Tahap 1 untuk penyesuaian harga & nama...');

      if (onApplyRecommendedAndReturnToStep1) {
        onApplyRecommendedAndReturnToStep1(updatedList, targetRows);
      } else {
        onBack();
      }
    } catch (e) {
      console.error('Gagal menambahkan bahan rekomendasi', e);
      showToast('Gagal menambahkan bahan rekomendasi');
    } finally {
      setIsApplyingRecommendation(false);
    }
  };

  // Handler: Lanjut ke Formulasi Ransum (Hitung Ransum)
  const handleProceedFormulation = () => {
    if (!verificationResult.isSatisfied) {
      showToast('⚠️ Bahan baku belum memenuhi target nutrisi. Silakan cek Rekomendasi Bahan Baku.');
      setShowAiRecommendationModal(true);
      return;
    }

    // Bangun constraints dari baris target utama
    const target = primaryTarget;
    const reqPK = parseFloat(target.protein) || null;
    const reqEM = parseFloat(target.energy) || null;
    const reqCa = parseFloat(target.calcium) || null;
    const reqP = parseFloat(target.phosphorus) || null;
    const reqFat = parseFloat(target.fat) || null;
    const reqFiber = parseFloat(target.fiber) || null;
    const reqLys = parseFloat(target.lysine) || null;
    const reqMet = parseFloat(target.methionine) || null;
    const reqNa = parseFloat(target.sodium) || null;
    const reqCl = parseFloat(target.chloride) || null;

    const customConstraints: NutrientConstraintSpec[] = [
      { id: 'protein', name: 'Protein Kasar (PK)', unit: '%', field: 'protein', min: reqPK, max: null, enabled: reqPK !== null },
      { id: 'em', name: 'Energi Metabolis', unit: 'kkal/kg', field: 'energy', min: reqEM, max: null, enabled: reqEM !== null },
      { id: 'calcium', name: 'Calcium (Ca)', unit: '%', field: 'calcium', min: reqCa ? reqCa * 0.95 : null, max: reqCa ? reqCa * 1.15 : null, enabled: reqCa !== null },
      { id: 'phosAvailable', name: 'Phosphorus Available (aP)', unit: '%', field: 'phosAvailable', min: reqP, max: null, enabled: reqP !== null },
      { id: 'fat', name: 'Lemak', unit: '%', field: 'fat', min: reqFat, max: 8.0, enabled: reqFat !== null },
      { id: 'fiber', name: 'Serat Kasar', unit: '%', field: 'fiber', min: null, max: reqFiber || 6.0, enabled: reqFiber !== null },
      { id: 'lysine', name: 'Lysine Tercerna', unit: '%', field: 'lysine', min: reqLys, max: null, enabled: reqLys !== null },
      { id: 'methionine', name: 'Methionine Tercerna', unit: '%', field: 'methionine', min: reqMet, max: null, enabled: reqMet !== null },
      { id: 'sodium', name: 'Natrium (Na)', unit: '%', field: 'sodium', min: reqNa, max: 0.25, enabled: reqNa !== null },
      { id: 'chloride', name: 'Chlorida (Cl)', unit: '%', field: 'chloride', min: reqCl, max: 0.30, enabled: reqCl !== null },
    ];

    // Sinkronkan state ternak di parent
    setLivestock(target.category);
    
    // Parse perkiraan minggu dari umur pakan (misal "0 - 2 Minggu" -> 14 hari)
    const matchWeek = target.ageWeek.match(/\d+/);
    const parsedWeek = matchWeek ? parseInt(matchWeek[0]) : 2;
    setAgeValue(parsedWeek);
    setAgeUnit('minggu');

    onProceedToFormulation(undefined, customConstraints, target.name);
  };

  // Handler: Konfirmasi Simpan Preset dari Pop-up Modal (Nama Preset & Icon)
  // Otomatis menyimpan SEMUA bahan baku dari Tahap 1 dan SEMUA baris target dari Tahap 2
  const handleConfirmSavePreset = async () => {
    const finalName = presetNameInput.trim() || 'Preset Racikan & Target Mandiri';

    try {
      const specs: PresetTargetSpec[] = targetRows.map(r => ({
        phase: `${r.name} (${r.ageWeek})`,
        category: r.category as any,
        standardBadge: targetMode === 'default' ? 'Standar CluckFeed' : 'Preset Mandiri',
        pk: `${r.protein}%`,
        em: `${r.energy} kkal/kg`,
        ca: `${r.calcium}%`,
        p: `${r.phosphorus}%`,
        lys: `${r.lysine}%`,
        met: `${r.methionine}%`,
        note: `Target ${r.name} (${r.ageWeek})`
      }));

      // 1. Simpan matriks preset (bahan baku + SEMUA target) ke localStorage
      saveMatrixPreset(
        finalName,
        `${activeIngredients.length} bahan baku & ${targetRows.length} target nutrisi`,
        {},
        'Preset Mandiri',
        activeIngredients,
        specs,
        targetRows,
        selectedIcon
      );

      // 2. Simpan juga ke AppContext / Database
      if (onSavePresetTarget) {
        await onSavePresetTarget({
          title: finalName,
          phase: `${targetRows.length} Target (${targetRows.slice(0, 2).map(t => t.name).join(', ')}${targetRows.length > 2 ? '...' : ''})`,
          category: targetRows[0]?.category || 'broiler',
          standardBadge: 'Preset Mandiri',
          pk: `${targetRows[0]?.protein || 20}%`,
          em: `${targetRows[0]?.energy || 2950} kkal`,
          ca: `${targetRows[0]?.calcium || 0.9}%`,
          note: `Berisi ${activeIngredients.length} bahan baku dan ${targetRows.length} target nutrisi`,
          icon: selectedIcon,
          isCustom: true,
          isFavorite: true
        });
      }

      setShowSavePresetModal(false);
      showToast(`✓ Preset "${finalName}" berhasil disimpan dengan ${activeIngredients.length} bahan baku & ${targetRows.length} target!`);
      setTimeout(() => {
        if (onSaveSuccess) {
          onSaveSuccess();
        } else {
          onBack();
        }
      }, 600);
    } catch (e) {
      console.error(e);
      showToast('Gagal menyimpan preset target');
    }
  };

  return (
    <div className="flex-1 min-h-0 w-full overflow-y-auto phone-scrollbar bg-[#f9fafb] flex flex-col">
      {/* Top Header Sticky Bar */}
      <div className="bg-white border-b border-[#e5e7eb] px-4 sm:px-6 lg:px-8 py-3.5 sticky top-0 z-30 shadow-2xs">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="w-10 h-10 rounded-full bg-[#eff4ff] hover:bg-[#e6eeff] flex items-center justify-center text-[#121c2a] transition-colors cursor-pointer active:scale-90 shrink-0"
              title="Kembali ke Pengaturan Bahan Baku"
            >
              <span className="material-symbols-outlined text-[20px]">arrow_back</span>
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-[17px] sm:text-[19px] font-black text-[#121c2a] tracking-tight">
                  Tahap 2: Pemenuhan Target Nutrisi
                </h1>
                <span className="px-2.5 py-0.5 rounded-full bg-[#7cf994]/40 text-[#007230] text-[10px] font-extrabold uppercase tracking-wide">
                  {targetMode === 'default' ? 'Standar CluckFeed' : 'Target Baru'}
                </span>
              </div>
            </div>
          </div>

          {/* Mode Switcher Pill */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowChoiceModal(true)}
              className="h-9 px-3.5 rounded-full bg-[#eff4ff] hover:bg-[#e6eeff] text-[#006e2f] border border-[#d9e3f6] text-[11px] sm:text-[12px] font-bold flex items-center gap-1.5 transition-all cursor-pointer active:scale-95"
            >
              <span className="material-symbols-outlined text-[17px]">swap_horiz</span>
              <span className="hidden sm:inline">Pilih Mode Target</span>
            </button>
            {onGoHome && (
              <button
                type="button"
                onClick={onGoHome}
                className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 transition-colors"
                title="Kembali ke Beranda"
              >
                <span className="material-symbols-outlined text-[18px]">home</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content Area - Generous Bottom Padding agar tabel naik ke atas */}
      <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-4 pb-28 sm:pb-36 flex flex-col gap-4 flex-1">
        
        {/* Offline Warning Notice */}
        {!isOnline && (
          <div className="animate-fadeIn">
            <OfflineAiNotice message="Offline: tidak dapat menggunakan fitur AI" />
          </div>
        )}

        {/* Tombol Peringatan Defisit: Hanya muncul sebagai tombol, terbuka rinciannya HANYA saat diklik user */}
        {!verificationResult.isSatisfied && (
          <div className="flex flex-col gap-2.5 animate-fadeIn">
            <button
              type="button"
              onClick={() => setShowDeficitAlert(!showDeficitAlert)}
              className="w-full sm:w-auto self-start px-4 py-2 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 text-[12px] font-bold flex items-center justify-between sm:justify-start gap-2.5 shadow-2xs transition-all cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[17px] text-rose-600">warning</span>
                <span>Peringatan: {verificationResult.deficits.length} Nutrisi Bahan Baku Belum Memenuhi Target (Klik untuk Rincian)</span>
              </div>
              <span className="material-symbols-outlined text-[18px] transition-transform">
                {showDeficitAlert ? 'expand_less' : 'expand_more'}
              </span>
            </button>

            {/* Kotak Rincian Informasi: Terbuka HANYA ketika user mengklik tombol di atas */}
            {showDeficitAlert && (
              <div className="rounded-[22px] bg-gradient-to-r from-rose-50 via-rose-50/95 to-amber-50/80 border-2 border-rose-300 p-4 sm:p-5 shadow-lg flex flex-col gap-3 animate-fadeIn relative">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-full bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                      <span className="material-symbols-outlined text-[24px]">warning</span>
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-[14px] sm:text-[15px] font-black text-rose-950">
                          Peringatan: Bahan Baku Belum Memenuhi Syarat Target Nutrisi
                        </h3>
                        <span className="px-2 py-0.5 rounded-full bg-rose-200 text-rose-900 text-[10px] font-bold">
                          {verificationResult.deficits.length} Defisit
                        </span>
                      </div>
                      <p className="text-[12px] text-rose-800 mt-1 leading-snug">
                        {activeIngredients.length === 1
                          ? `Anda hanya menginputkan 1 bahan baku (${activeIngredients[0]?.name || 'Bahan Baku'}). Kandungan nutrisi bahan ini belum mencukupi standar target pakan:`
                          : `Kombinasi ${activeIngredients.length} bahan baku yang diinput belum mampu memenuhi batas nutrisi target:`}
                      </p>
                    </div>
                  </div>

                  {/* Close Button */}
                  <button
                    type="button"
                    onClick={() => setShowDeficitAlert(false)}
                    className="w-8 h-8 rounded-full bg-white/80 hover:bg-white text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors shadow-2xs shrink-0 cursor-pointer"
                    title="Tutup Rincian"
                  >
                    <span className="material-symbols-outlined text-[18px]">close</span>
                  </button>
                </div>

                {/* Grid Nutrisi yang Defisit */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 pt-1">
                  {verificationResult.deficits.map((def, idx) => (
                    <div
                      key={idx}
                      className="bg-white/95 rounded-[14px] p-2.5 border border-rose-200 flex flex-col justify-between gap-1 shadow-2xs"
                    >
                      <span className="text-[11px] font-bold text-slate-800">{def.name}</span>
                      <div className="flex items-baseline justify-between">
                        <span className="text-[10px] text-slate-500">Tersedia Maks:</span>
                        <span className="text-[12px] font-mono font-bold text-rose-700">{def.currentMax}{def.unit}</span>
                      </div>
                      <div className="flex items-baseline justify-between border-t border-slate-100 pt-0.5">
                        <span className="text-[10px] text-slate-500">Target Min:</span>
                        <span className="text-[12px] font-mono font-bold text-slate-900">{def.requiredMin}{def.unit}</span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Action Buttons: Edit Bahan Baku & Rekomendasi Bahan (AI) */}
                <div className="flex items-center justify-end gap-2.5 pt-1 border-t border-rose-200/60">
                  <button
                    type="button"
                    onClick={onBack}
                    className="h-9 px-3.5 rounded-full bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-[11px] font-bold flex items-center justify-center gap-1.5 shadow-2xs transition-all cursor-pointer active:scale-95"
                  >
                    <span className="material-symbols-outlined text-[16px]">edit</span>
                    <span>Edit Bahan Baku</span>
                  </button>

                  <button
                    type="button"
                    disabled={!isOnline}
                    onClick={() => {
                      if (!isOnline) {
                        showToast('Offline: tidak dapat menggunakan fitur AI');
                        return;
                      }
                      setShowAiRecommendationModal(true);
                    }}
                    title={!isOnline ? "Offline: tidak dapat menggunakan fitur AI" : "Rekomendasi Bahan (AI)"}
                    className={`h-9 px-4 rounded-full text-[11px] font-bold flex items-center justify-center gap-1.5 shadow-sm transition-all ${
                      isOnline
                        ? 'bg-rose-700 hover:bg-rose-800 text-white cursor-pointer active:scale-95'
                        : 'bg-slate-200 text-slate-400 cursor-not-allowed opacity-60'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
                    <span>Rekomendasi Bahan (AI)</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TABEL MULTI-TARGET INTERAKTIF (SEJAJAR PERSIS SEPERTI TABEL BAHAN BAKU) */}
        <div className="bg-white rounded-[22px] border border-[#e5e7eb] shadow-xs overflow-hidden flex flex-col">
          <div className="px-5 py-3 border-b border-[#e5e7eb] bg-slate-50/70 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[#006e2f] text-[20px]">table_chart</span>
              <h3 className="font-bold text-[14px] text-[#121c2a]">
                Tabel Target Nutrisi Pakan ({targetRows.length} Target Tersedia)
              </h3>
            </div>
          </div>

          {/* Table Container */}
          <div className="overflow-x-auto phone-scrollbar max-h-[55vh]">
            <table className="w-full text-left border-collapse text-[12px]">
              <thead className="bg-[#f8f9ff] text-[#121c2a] font-bold border-b border-[#e5e7eb] sticky top-0 z-10">
                <tr>
                  <th className="py-3 px-3 w-10 text-center">No</th>

                  {/* KOLOM 1: SPESIFIKASI PAKAN */}
                  <th className="py-3 px-3 min-w-[200px] bg-slate-100/90 text-slate-900 border-r border-slate-200">
                    <div className="flex items-center gap-1">
                      <span>Spesifikasi Pakan (Nama Target)</span>
                      <span className="text-rose-600 font-extrabold">*</span>
                    </div>
                  </th>

                  {/* KOLOM 2: UMUR PAKAN DALAM SATUAN MINGGU */}
                  <th className="py-3 px-3 min-w-[150px] bg-slate-100/90 text-slate-900 border-r border-slate-200">
                    <div className="flex items-center gap-1">
                      <span>Umur Pakan (Minggu)</span>
                      <span className="text-rose-600 font-extrabold">*</span>
                    </div>
                  </th>

                  {/* KATEGORI */}
                  <th className="py-3 px-3 min-w-[120px]">Kategori</th>

                  {/* 4 NUTRISI UTAMA (WAJIB - EMERALD HIGHLIGHT) */}
                  <th className="py-3 px-3 min-w-[105px] bg-emerald-50 text-[#006e2f] border-x border-emerald-200">
                    <div className="flex items-center gap-1">
                      <span>PK / Protein (%)</span>
                      <span className="text-rose-600 font-extrabold">*</span>
                    </div>
                  </th>
                  <th className="py-3 px-3 min-w-[110px] bg-emerald-50 text-[#006e2f] border-r border-emerald-200">
                    <div className="flex items-center gap-1">
                      <span>EM (kkal/kg)</span>
                      <span className="text-rose-600 font-extrabold">*</span>
                    </div>
                  </th>
                  <th className="py-3 px-3 min-w-[105px] bg-emerald-50 text-[#006e2f] border-r border-emerald-200">
                    <div className="flex items-center gap-1">
                      <span>Kalsium (Ca %)</span>
                      <span className="text-rose-600 font-extrabold">*</span>
                    </div>
                  </th>
                  <th className="py-3 px-3 min-w-[105px] bg-emerald-50 text-[#006e2f] border-r border-emerald-200">
                    <div className="flex items-center gap-1">
                      <span>Fosfor (P %)</span>
                      <span className="text-rose-600 font-extrabold">*</span>
                    </div>
                  </th>

                  {/* NUTRISI LAB LAINNYA */}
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

                  {/* KOLOM AKSI STICKY RIGHT */}
                  <th className="py-3 px-3 min-w-[110px] text-center sticky right-0 bg-[#f8f9ff] z-20 shadow-[-4px_0_8px_rgba(0,0,0,0.03)]">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {targetRows.map((row, index) => {
                  return (
                    <tr
                      key={row.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      {/* No */}
                      <td className="py-2.5 px-3 text-center font-bold text-slate-500">
                        {index + 1}
                      </td>

                      {/* KOLOM 1: SPESIFIKASI PAKAN (INPUT NAMA TARGET) */}
                      <td className="py-2.5 px-3 bg-slate-50/40 border-r border-slate-100">
                        <input
                          type="text"
                          value={row.name}
                          onChange={e => handleCellChange(row.id, 'name', e.target.value)}
                          placeholder="Contoh: Broiler Starter"
                          className="w-full px-2.5 py-1.5 rounded-[8px] bg-white border border-[#d9e3f6] font-bold text-[#121c2a] outline-none focus:border-[#006e2f]"
                        />
                      </td>

                      {/* KOLOM 2: UMUR PAKAN DALAM SATUAN MINGGU */}
                      <td className="py-2.5 px-3 bg-slate-50/40 border-r border-slate-100">
                        <input
                          type="text"
                          value={row.ageWeek}
                          onChange={e => handleCellChange(row.id, 'ageWeek', e.target.value)}
                          placeholder="Misal: 0 - 2 Minggu"
                          className="w-full px-2.5 py-1.5 rounded-[8px] bg-white border border-[#d9e3f6] font-semibold text-[#121c2a] outline-none focus:border-[#006e2f]"
                        />
                      </td>

                      {/* Kategori Ternak */}
                      <td className="py-2.5 px-3">
                        <select
                          value={row.category}
                          onChange={e => handleCellChange(row.id, 'category', e.target.value as LivestockType)}
                          className="w-full px-2 py-1.5 rounded-[8px] bg-[#eff4ff] border border-[#d9e3f6] text-[11px] font-bold text-[#121c2a] outline-none"
                        >
                          <option value="broiler">Pedaging (Broiler)</option>
                          <option value="layer">Petelur (Layer)</option>
                        </select>
                      </td>

                      {/* 4 NUTRISI UTAMA WAJIB */}
                      {/* PK / Protein */}
                      <td className="py-2.5 px-3 bg-emerald-50/30 border-x border-emerald-100">
                        <input
                          type="number"
                          step="0.1"
                          value={row.protein}
                          onChange={e => handleCellChange(row.id, 'protein', e.target.value)}
                          placeholder="21.0"
                          className="w-20 px-2 py-1.5 rounded-[8px] bg-white border border-emerald-300 font-mono font-bold text-right text-emerald-950 outline-none focus:border-[#006e2f]"
                        />
                      </td>

                      {/* EM (Energi Metabolis) */}
                      <td className="py-2.5 px-3 bg-emerald-50/30 border-r border-emerald-100">
                        <input
                          type="number"
                          step="10"
                          value={row.energy}
                          onChange={e => handleCellChange(row.id, 'energy', e.target.value)}
                          placeholder="2900"
                          className="w-20 px-2 py-1.5 rounded-[8px] bg-white border border-emerald-300 font-mono font-bold text-right text-emerald-950 outline-none focus:border-[#006e2f]"
                        />
                      </td>

                      {/* Kalsium (Ca) */}
                      <td className="py-2.5 px-3 bg-emerald-50/30 border-r border-emerald-100">
                        <input
                          type="number"
                          step="0.01"
                          value={row.calcium}
                          onChange={e => handleCellChange(row.id, 'calcium', e.target.value)}
                          placeholder="0.95"
                          className="w-20 px-2 py-1.5 rounded-[8px] bg-white border border-emerald-300 font-mono font-bold text-right text-emerald-950 outline-none focus:border-[#006e2f]"
                        />
                      </td>

                      {/* Fosfor (P) */}
                      <td className="py-2.5 px-3 bg-emerald-50/30 border-r border-emerald-100">
                        <input
                          type="number"
                          step="0.01"
                          value={row.phosphorus}
                          onChange={e => handleCellChange(row.id, 'phosphorus', e.target.value)}
                          placeholder="0.45"
                          className="w-20 px-2 py-1.5 rounded-[8px] bg-white border border-emerald-300 font-mono font-bold text-right text-emerald-950 outline-none focus:border-[#006e2f]"
                        />
                      </td>

                      {/* NUTRISI LAB LAINNYA */}
                      {/* Lemak */}
                      <td className="py-2.5 px-3">
                        <input
                          type="number"
                          step="0.1"
                          value={row.fat}
                          onChange={e => handleCellChange(row.id, 'fat', e.target.value)}
                          placeholder="3"
                          className="w-16 px-1.5 py-1.5 rounded-[8px] bg-slate-50 border border-slate-200 font-mono text-right text-slate-700 outline-none focus:bg-white"
                        />
                      </td>

                      {/* Serat */}
                      <td className="py-2.5 px-3">
                        <input
                          type="number"
                          step="0.1"
                          value={row.fiber}
                          onChange={e => handleCellChange(row.id, 'fiber', e.target.value)}
                          placeholder="5"
                          className="w-16 px-1.5 py-1.5 rounded-[8px] bg-slate-50 border border-slate-200 font-mono text-right text-slate-700 outline-none focus:bg-white"
                        />
                      </td>

                      {/* Pati */}
                      <td className="py-2.5 px-3">
                        <input
                          type="number"
                          step="0.1"
                          value={row.pati}
                          onChange={e => handleCellChange(row.id, 'pati', e.target.value)}
                          placeholder="37"
                          className="w-16 px-1.5 py-1.5 rounded-[8px] bg-slate-50 border border-slate-200 font-mono text-right text-slate-700 outline-none focus:bg-white"
                        />
                      </td>

                      {/* Air */}
                      <td className="py-2.5 px-3">
                        <input
                          type="number"
                          step="0.1"
                          value={row.moisture}
                          onChange={e => handleCellChange(row.id, 'moisture', e.target.value)}
                          placeholder="14"
                          className="w-16 px-1.5 py-1.5 rounded-[8px] bg-slate-50 border border-slate-200 font-mono text-right text-slate-700 outline-none focus:bg-white"
                        />
                      </td>

                      {/* Abu */}
                      <td className="py-2.5 px-3">
                        <input
                          type="number"
                          step="0.1"
                          value={row.ash}
                          onChange={e => handleCellChange(row.id, 'ash', e.target.value)}
                          placeholder="8"
                          className="w-16 px-1.5 py-1.5 rounded-[8px] bg-slate-50 border border-slate-200 font-mono text-right text-slate-700 outline-none focus:bg-white"
                        />
                      </td>

                      {/* Na */}
                      <td className="py-2.5 px-3">
                        <input
                          type="number"
                          step="0.01"
                          value={row.sodium}
                          onChange={e => handleCellChange(row.id, 'sodium', e.target.value)}
                          placeholder="0.18"
                          className="w-16 px-1.5 py-1.5 rounded-[8px] bg-slate-50 border border-slate-200 font-mono text-right text-slate-700 outline-none focus:bg-white"
                        />
                      </td>

                      {/* Cl */}
                      <td className="py-2.5 px-3">
                        <input
                          type="number"
                          step="0.01"
                          value={row.chloride}
                          onChange={e => handleCellChange(row.id, 'chloride', e.target.value)}
                          placeholder="0.20"
                          className="w-16 px-1.5 py-1.5 rounded-[8px] bg-slate-50 border border-slate-200 font-mono text-right text-slate-700 outline-none focus:bg-white"
                        />
                      </td>

                      {/* Lysine */}
                      <td className="py-2.5 px-3">
                        <input
                          type="number"
                          step="0.01"
                          value={row.lysine}
                          onChange={e => handleCellChange(row.id, 'lysine', e.target.value)}
                          placeholder="1.20"
                          className="w-16 px-1.5 py-1.5 rounded-[8px] bg-slate-50 border border-slate-200 font-mono text-right text-slate-700 outline-none focus:bg-white"
                        />
                      </td>

                      {/* Methionine */}
                      <td className="py-2.5 px-3">
                        <input
                          type="number"
                          step="0.01"
                          value={row.methionine}
                          onChange={e => handleCellChange(row.id, 'methionine', e.target.value)}
                          placeholder="0.48"
                          className="w-16 px-1.5 py-1.5 rounded-[8px] bg-slate-50 border border-slate-200 font-mono text-right text-slate-700 outline-none focus:bg-white"
                        />
                      </td>

                      {/* Threonine */}
                      <td className="py-2.5 px-3">
                        <input
                          type="number"
                          step="0.01"
                          value={row.threonine}
                          onChange={e => handleCellChange(row.id, 'threonine', e.target.value)}
                          placeholder="0.85"
                          className="w-16 px-1.5 py-1.5 rounded-[8px] bg-slate-50 border border-slate-200 font-mono text-right text-slate-700 outline-none focus:bg-white"
                        />
                      </td>

                      {/* Tryptophan */}
                      <td className="py-2.5 px-3">
                        <input
                          type="number"
                          step="0.01"
                          value={row.tryptophan}
                          onChange={e => handleCellChange(row.id, 'tryptophan', e.target.value)}
                          placeholder="0.21"
                          className="w-16 px-1.5 py-1.5 rounded-[8px] bg-slate-50 border border-slate-200 font-mono text-right text-slate-700 outline-none focus:bg-white"
                        />
                      </td>

                      {/* AKSI STICKY RIGHT */}
                      <td className="py-2.5 px-3 text-center sticky right-0 bg-white/95 backdrop-blur-xs z-20 shadow-[-4px_0_8px_rgba(0,0,0,0.03)]">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            disabled={!isOnline}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!isOnline) {
                                showToast('Offline: tidak dapat menggunakan fitur AI');
                                return;
                              }
                              handleAiAutoFillRow(row.id);
                            }}
                            title={!isOnline ? "Offline: tidak dapat menggunakan fitur AI" : "Lengkapi nilai nutrisi baris target ini dengan AI"}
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
                            onClick={(e) => { e.stopPropagation(); handleRemoveTargetRow(row.id); }}
                            title="Hapus baris target ini"
                            className="w-7 h-7 rounded-full hover:bg-rose-100 text-slate-400 hover:text-rose-600 flex items-center justify-center transition-colors"
                          >
                            <span className="material-symbols-outlined text-[16px]">delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Fixed Sticky Bottom Action Bar: + Tambah Target Baru (Kiri) dan Simpan Preset (Kanan Bawah) */}
      <div className="sticky bottom-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#e5e7eb] px-4 sm:px-6 lg:px-8 py-3 shadow-[0_-4px_20px_rgba(0,0,0,0.06)]">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleAddTargetRow}
            className="w-full sm:w-auto h-11 px-5 rounded-full bg-white hover:bg-slate-100 text-[#121c2a] border border-[#d1d5db] text-[12px] sm:text-[13px] font-bold flex items-center justify-center gap-2 shadow-2xs transition-all active:scale-95 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[19px] text-[#006e2f]">add_circle</span>
            <span>+ Tambah Target Baru</span>
          </button>

          {/* Tombol Simpan Preset di Pojok Kanan Bawah */}
          <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={() => {
                setPresetNameInput(primaryTarget.name || 'Preset Target & Racikan Mandiri');
                setSelectedIcon(primaryTarget.category === 'layer' ? 'egg' : 'grain');
                setShowSavePresetModal(true);
              }}
              className="w-full sm:w-auto h-11 px-6 rounded-full bg-[#006e2f] hover:bg-[#005524] text-white text-[12px] sm:text-[13px] font-extrabold flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all active:scale-95 cursor-pointer"
              title="Simpan preset ini ke database"
            >
              <span className="material-symbols-outlined text-[19px]">bookmark_add</span>
              <span>Simpan Preset</span>
            </button>
          </div>
        </div>
      </div>

      {/* =========================================================================
          POP-UP MODAL AWAL: PILIHAN TARGET (DEFAULT CLUCKFEED vs TARGET BARU vs DARI PRESET)
         ========================================================================= */}
      {showChoiceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fadeIn">
          <div className="bg-white rounded-[28px] max-w-xl w-full p-5 sm:p-6 shadow-2xl border border-[#e5e7eb] flex flex-col gap-4">
            
            {/* Header Modal */}
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-[18px] bg-[#7cf994]/30 text-[#006e2f] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[28px]">tune</span>
              </div>
              <div className="flex flex-col">
                <span className="text-[11px] font-extrabold text-[#006e2f] uppercase tracking-wider">Tahap 2 Formulasi</span>
                <h3 className="text-[18px] font-black text-[#121c2a] leading-tight">
                  Pilih Penentuan Target Nutrisi
                </h3>
              </div>
            </div>

            <p className="text-[13px] text-[#6d7b6c] leading-relaxed">
              Tentukan target nutrisi yang sesuai dengan <strong>{activeIngredients.length} bahan baku</strong> yang telah Anda tentukan:
            </p>

            {/* 3 Pilihan: Default CluckFeed, Target Baru, & Preset Sebelumnya */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {/* Opsi 1: Default CluckFeed */}
              <div
                onClick={() => handleSelectMode('default')}
                className={`p-4 rounded-[20px] border-2 flex flex-col justify-between gap-3 cursor-pointer transition-all hover:scale-[1.02] active:scale-95 ${
                  targetMode === 'default'
                    ? 'border-[#006e2f] bg-[#f0fdf4] shadow-sm'
                    : 'border-slate-200 bg-white hover:border-[#006e2f]'
                }`}
              >
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-full bg-[#006e2f] text-white flex items-center justify-center shadow-xs">
                      <span className="material-symbols-outlined text-[22px]">verified</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-[#007230] text-[10px] font-extrabold">
                      Multi-Target SNI
                    </span>
                  </div>
                  <h4 className="text-[15px] font-black text-[#121c2a]">Default CluckFeed</h4>
                  <p className="text-[11px] text-[#6d7b6c] leading-normal">
                    Menyediakan berbagai target standar SNI (Broiler Starter, Grower, Finisher &amp; Layer).
                  </p>
                </div>

                <div className="pt-2 border-t border-emerald-100 flex items-center justify-between text-[#006e2f] text-[12px] font-bold">
                  <span>Gunakan Standar SNI</span>
                  <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                </div>
              </div>

              {/* Opsi 2: Target Baru */}
              <div
                onClick={() => handleSelectMode('custom')}
                className={`p-4 rounded-[20px] border-2 flex flex-col justify-between gap-3 cursor-pointer transition-all hover:scale-[1.02] active:scale-95 ${
                  targetMode === 'custom'
                    ? 'border-[#006e2f] bg-[#f0fdf4] shadow-sm'
                    : 'border-slate-200 bg-white hover:border-[#006e2f]'
                }`}
              >
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-full bg-[#eff4ff] text-[#006e2f] border border-[#d9e3f6] flex items-center justify-center shadow-xs">
                      <span className="material-symbols-outlined text-[22px]">edit_note</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-extrabold">
                      Kustom Mandiri
                    </span>
                  </div>
                  <h4 className="text-[15px] font-black text-[#121c2a]">Target Baru</h4>
                  <p className="text-[11px] text-[#6d7b6c] leading-normal">
                    Buat berbagai target sendiri dalam tabel: Kolom 1 Spesifikasi, Kolom 2 Umur Pakan (Minggu), dan kolom nutrisi bebas.
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[#006e2f] text-[12px] font-bold">
                  <span>Buat Target Baru</span>
                  <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                </div>
              </div>

              {/* Opsi 3: Target dari Preset Tersimpan */}
              <div className="sm:col-span-2 p-4 rounded-[20px] border-2 border-slate-200 bg-white hover:border-[#006e2f] flex flex-col justify-between gap-3 transition-all shadow-xs">
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center shadow-xs">
                        <span className="material-symbols-outlined text-[22px]">bookmarks</span>
                      </div>
                      <div>
                        <h4 className="text-[15px] font-black text-[#121c2a]">Gunakan Target dari Preset Sebelumnya</h4>
                        <span className="text-[11px] text-[#6d7b6c]">Pilih target dari preset yang sudah dibuat atau disimpan sebelumnya</span>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px] font-extrabold shrink-0">
                      Preset Tersimpan
                    </span>
                  </div>

                  {/* Dropdown Preset */}
                  <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <div className="relative flex-1">
                      <select
                        onChange={(e) => {
                          const p = storedPresets.find(pr => pr.id === e.target.value);
                          if (p) handleLoadTargetsFromPreset(p);
                        }}
                        defaultValue=""
                        className="w-full px-3.5 py-2.5 pr-8 rounded-[12px] bg-slate-50 border border-slate-300 font-bold text-[12px] text-slate-800 outline-none focus:border-[#006e2f] focus:bg-white cursor-pointer appearance-none"
                      >
                        <option value="" disabled>-- Pilih Preset Target Tersimpan ({storedPresets.length} Preset Tersedia) --</option>
                        {storedPresets.map(p => (
                          <option key={p.id} value={p.id}>
                            {p.name} {p.targetRows ? `(${p.targetRows.length} target)` : (p.targetSpecs ? `(${p.targetSpecs.length} target)` : '')}
                          </option>
                        ))}
                      </select>
                      <span className="material-symbols-outlined absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none text-[18px]">
                        unfold_more
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setShowChoiceModal(false)}
                className="text-[12px] font-bold text-slate-500 hover:text-slate-800 px-3 py-1.5"
              >
                Tutup Pop-up
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          POP-UP MODAL: REKOMENDASI BAHAN BAKU AI
         ========================================================================= */}
      {showAiRecommendationModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fadeIn">
          <div className="bg-white rounded-[28px] max-w-xl w-full p-5 sm:p-6 shadow-2xl border border-[#e5e7eb] flex flex-col gap-4 max-h-[90vh] overflow-y-auto phone-scrollbar">
            
            {/* Header Modal */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-[18px] bg-[#7cf994]/30 text-[#006e2f] flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[28px]">auto_awesome</span>
                </div>
                <div>
                  <h3 className="text-[17px] font-black text-[#121c2a]">
                    Rekomendasi Bahan Baku AI
                  </h3>
                  <p className="text-[12px] text-[#6d7b6c]">
                    Bahan tambahan terpilih untuk menutupi defisit target nutrisi pakan
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowAiRecommendationModal(false)}
                className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            {/* Rekomendasi List */}
            <div className="flex flex-col gap-2.5">
              {AI_RECOMMENDED_INGREDIENTS.map(item => (
                <div
                  key={item.id}
                  className="bg-slate-50 rounded-[18px] p-3.5 border border-slate-200 flex items-start justify-between gap-3"
                >
                  <div className="flex flex-col min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[13px] text-[#121c2a]">{item.name}</span>
                      <span className="px-2 py-0.2 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold uppercase">
                        {item.category}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#3d4a3d] mt-1 leading-snug">
                      {item.reason}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[12px] font-mono font-bold text-[#006e2f]">
                      Rp {item.price.toLocaleString('id-ID')}/kg
                    </span>
                    <span className="block text-[10px] text-slate-400">Stok: {item.inStockKg} kg</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Action Buttons */}
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-end gap-2.5 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowAiRecommendationModal(false)}
                className="w-full sm:w-auto h-11 px-5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-[12px] font-bold transition-all cursor-pointer"
              >
                Batal
              </button>

              <button
                type="button"
                disabled={isApplyingRecommendation}
                onClick={handleApplyRecommendedIngredients}
                className="w-full sm:w-auto h-11 px-6 rounded-full bg-[#006e2f] hover:bg-[#005524] text-white text-[12px] sm:text-[13px] font-extrabold flex items-center justify-center gap-2 shadow-md transition-all active:scale-95 cursor-pointer disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[18px]">add_circle</span>
                <span>{isApplyingRecommendation ? 'Menambahkan...' : 'Tambahkan Bahan & Sesuaikan di Tahap 1'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          POP-UP MODAL: SIMPAN PRESET (NAMA PRESET & ICON)
         ========================================================================= */}
      {showSavePresetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fadeIn">
          <div className="bg-white rounded-[28px] max-w-md w-full p-5 sm:p-6 shadow-2xl border border-[#e5e7eb] flex flex-col gap-4">
            
            {/* Header Modal */}
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-[18px] bg-[#7cf994]/30 text-[#006e2f] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[28px]">bookmark_add</span>
              </div>
              <div className="flex flex-col">
                <span className="text-[11px] font-extrabold text-[#006e2f] uppercase tracking-wider">Simpan Preset Baru</span>
                <h3 className="text-[18px] font-black text-[#121c2a] leading-tight">
                  Simpan Preset Racikan &amp; Target
                </h3>
              </div>
            </div>

            <p className="text-[12px] text-[#6d7b6c] leading-relaxed">
              Beri nama preset dan pilih ikon representatif untuk mempermudah identifikasi racikan ini di kemudian hari:
            </p>

            {/* Input Nama Preset */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-bold text-[#6d7b6c] uppercase tracking-wider">
                Nama Preset:
              </label>
              <input
                type="text"
                value={presetNameInput}
                onChange={e => setPresetNameInput(e.target.value)}
                placeholder="Contoh: Preset Broiler Starter Super 2026"
                className="w-full px-3.5 py-2.5 rounded-[14px] bg-slate-50 border border-slate-300 font-bold text-[14px] text-slate-900 outline-none focus:border-[#006e2f] focus:bg-white transition-colors"
                autoFocus
              />
            </div>

            {/* Pilihan Icon Preset */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-bold text-[#6d7b6c] uppercase tracking-wider">
                Pilih Icon Preset:
              </label>
              <div className="grid grid-cols-4 gap-2">
                {[
                  { id: 'grain', label: 'Pedaging' },
                  { id: 'egg', label: 'Petelur' },
                  { id: 'science', label: 'Formula' },
                  { id: 'psychology', label: 'AI Ransum' },
                  { id: 'dataset', label: 'Matriks' },
                  { id: 'spa', label: 'Herbal' },
                  { id: 'inventory_2', label: 'Gudang' },
                  { id: 'tune', label: 'Kustom' },
                ].map(item => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedIcon(item.id)}
                    className={`p-2.5 rounded-[14px] border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                      selectedIcon === item.id
                        ? 'border-[#006e2f] bg-[#7cf994]/25 text-[#006e2f] font-bold ring-2 ring-[#006e2f]/20 shadow-xs'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[22px]">{item.id}</span>
                    <span className="text-[10px] truncate w-full text-center">{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowSavePresetModal(false)}
                className="h-10 px-4 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-[12px] font-bold transition-all cursor-pointer"
              >
                Batal
              </button>

              <button
                type="button"
                onClick={handleConfirmSavePreset}
                className="h-10 px-6 rounded-full bg-[#006e2f] hover:bg-[#005524] text-white text-[12px] sm:text-[13px] font-extrabold flex items-center justify-center gap-2 shadow-md transition-all active:scale-95 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">check</span>
                <span>Simpan</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 pointer-events-none transition-all">
          <div className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#27313f] text-white shadow-xl text-[12px] font-medium animate-fadeIn">
            <span className="material-symbols-outlined text-[18px] text-[#6bff8f]">info</span>
            <span>{toastMessage}</span>
          </div>
        </div>
      )}
    </div>
  );
};
