import { Ingredient } from '../types';

export interface CustomNutrientDef {
  id: string;
  name: string;
  unit: string;
  category?: string;
  defaultValue?: number;
}

export interface PresetTargetSpec {
  id?: string;
  phase: string;
  category: 'broiler' | 'layer' | 'custom';
  standardBadge: string;
  pk: string;
  em: string;
  ca: string;
  p: string;
  fat?: string;
  fiber?: string;
  pati?: string;
  moisture?: string;
  ash?: string;
  sodium?: string;
  chloride?: string;
  lys: string;
  met: string;
  threonine?: string;
  tryptophan?: string;
  note: string;
  customNutrientTargets?: Record<string, string>;
  [key: string]: any;
}

export interface MatrixPreset {
  id: string;
  name: string;
  badge: string;
  description: string;
  createdAt: string;
  isCustom: boolean;
  overrides: Record<string, Record<string, number>>; // ingId -> field -> value
  customIngredients?: Partial<Ingredient>[];
  targetSpecs?: PresetTargetSpec[];
  targetRows?: any[]; // Baris target lengkap (multi-target)
  icon?: string;
  customNutrients?: CustomNutrientDef[];
}

export const BUILTIN_MATRIX_PRESETS: MatrixPreset[] = [
  {
    id: 'builtin-default',
    name: 'Default CluckFeed (Standar SNI)',
    badge: 'Default CluckFeed',
    description: 'Matriks 22 nutrisi baku berbasis database Balai Penelitian Ternak & SNI Kementan.',
    createdAt: '2026-01-01',
    isCustom: false,
    overrides: {},
    targetSpecs: [
      {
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
        note: 'Fase pertumbuhan awal dengan kebutuhan protein & energi prima.'
      },
      {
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
        note: 'Fase penggemukan akhir dengan energi metabolis tinggi.'
      },
      {
        phase: 'Layer Starter (0 - 6 Minggu)',
        category: 'layer',
        standardBadge: 'SNI Layer Standar',
        pk: '18.0 - 20.0%',
        em: '2.800 kkal/kg',
        ca: '0.90 - 1.10%',
        p: '0.40 - 0.60%',
        fat: '3.0 - 4.5%',
        fiber: '5.5 - 6.5%',
        pati: '35.0%',
        moisture: '14.0%',
        ash: '7.0 - 8.0%',
        sodium: '0.18%',
        chloride: '0.20%',
        lys: '0.90 - 0.95%',
        met: '0.35 - 0.40%',
        threonine: '0.70 - 0.75%',
        tryptophan: '0.18 - 0.20%',
        note: 'Fase starter pullet ayam petelur untuk rangka tubuh ideal.'
      },
      {
        phase: 'Layer Masa Produksi (Layer Fase 1)',
        category: 'layer',
        standardBadge: 'SNI 01-3929-2006',
        pk: '16.5 - 18.5%',
        em: '2.750 kkal/kg',
        ca: '3.60 - 4.20%',
        p: '0.40 - 0.55%',
        fat: '3.0 - 5.0%',
        fiber: '6.0 - 7.0%',
        pati: '34.0%',
        moisture: '14.0%',
        ash: '10.0 - 12.0%',
        sodium: '0.18%',
        chloride: '0.20%',
        lys: '0.80 - 0.85%',
        met: '0.35 - 0.38%',
        threonine: '0.65 - 0.70%',
        tryptophan: '0.18 - 0.19%',
        note: 'Kebutuhan kalsium tinggi untuk pembentukan cangkang telur kuat.'
      }
    ]
  }
];

const STORAGE_KEY = 'cluckfeed_matrix_presets';

// Helper deduplikasi bahan kustom
function deduplicatePresetIngredients(list?: Partial<Ingredient>[]): Partial<Ingredient>[] | undefined {
  if (!list || list.length === 0) return list;
  const seen = new Set<string>();
  return list.filter(item => {
    const key = (item.name || '').trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// Ambil semua preset bahan baku (bawaan + kustom dari localStorage) dengan deduplikasi bahan
export function getStoredMatrixPresets(): MatrixPreset[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return BUILTIN_MATRIX_PRESETS;
    const customs: MatrixPreset[] = JSON.parse(raw);
    let hadDuplicates = false;
    const cleanedCustoms = customs.map(preset => {
      if (preset.customIngredients && preset.customIngredients.length > 0) {
        const originalLen = preset.customIngredients.length;
        const deduped = deduplicatePresetIngredients(preset.customIngredients) || [];
        if (deduped.length !== originalLen) {
          hadDuplicates = true;
        }
        return {
          ...preset,
          customIngredients: deduped,
          description: preset.description || `${deduped.length} bahan baku & ${preset.targetRows ? preset.targetRows.length : (preset.targetSpecs ? preset.targetSpecs.length : 2)} target`
        };
      }
      return preset;
    });

    if (hadDuplicates) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(cleanedCustoms));
      } catch (_) {}
    }

    return [...BUILTIN_MATRIX_PRESETS, ...cleanedCustoms];
  } catch (e) {
    console.error('Gagal membaca matrix presets dari localStorage', e);
    return BUILTIN_MATRIX_PRESETS;
  }
}

// Simpan preset kustom baru ke localStorage
export function saveMatrixPreset(
  name: string,
  description: string,
  overrides: Record<string, Record<string, number>>,
  badge = 'Preset Kustom',
  customIngredients?: Partial<Ingredient>[],
  targetSpecs?: PresetTargetSpec[],
  targetRows?: any[],
  icon?: string
): MatrixPreset {
  // Jika targetSpecs tidak diberikan, buat target default yang selaras
  const defaultCustomTargets: PresetTargetSpec[] = targetSpecs && targetSpecs.length > 0 ? targetSpecs : [
    {
      phase: `${name.trim() || 'Preset'} - Broiler`,
      category: 'broiler',
      standardBadge: badge,
      pk: '20.0 - 22.0%',
      em: '3.050 kkal/kg',
      ca: '0.90 - 1.10%',
      p: '0.40 - 0.60%',
      lys: '1.05%',
      met: '0.42%',
      note: `Target khusus yang disesuaikan dengan racikan matriks ${name}.`
    },
    {
      phase: `${name.trim() || 'Preset'} - Layer`,
      category: 'layer',
      standardBadge: badge,
      pk: '17.0 - 18.0%',
      em: '2.780 kkal/kg',
      ca: '3.70 - 4.15%',
      p: '0.42 - 0.55%',
      lys: '0.83%',
      met: '0.36%',
      note: `Target khusus petelur yang disesuaikan dengan racikan matriks ${name}.`
    }
  ];

  const newPreset: MatrixPreset = {
    id: `preset-mat-${Date.now()}`,
    name: name.trim() || 'Preset Bahan Baku Baru',
    badge,
    description: description.trim() || `${Object.keys(overrides).length || (customIngredients ? customIngredients.length : 0)} bahan baku & ${targetRows ? targetRows.length : defaultCustomTargets.length} target`,
    createdAt: new Date().toISOString().split('T')[0],
    isCustom: true,
    overrides,
    customIngredients: deduplicatePresetIngredients(customIngredients),
    targetSpecs: defaultCustomTargets,
    targetRows,
    icon: icon || 'grain'
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const customs: MatrixPreset[] = raw ? JSON.parse(raw) : [];
    const updated = [newPreset, ...customs.filter(p => p.id !== newPreset.id)];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch (e) {
    console.error('Gagal menyimpan matrix preset ke localStorage', e);
  }

  return newPreset;
}

// Perbarui preset kustom atau simpan perubahan preset di localStorage
export function updateMatrixPreset(updatedPreset: MatrixPreset): MatrixPreset {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const customs: MatrixPreset[] = raw ? JSON.parse(raw) : [];
    const sanitizedPreset = {
      ...updatedPreset,
      customIngredients: deduplicatePresetIngredients(updatedPreset.customIngredients),
      isCustom: true
    };
    const index = customs.findIndex(p => p.id === updatedPreset.id);
    if (index >= 0) {
      customs[index] = sanitizedPreset;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(customs));
    } else {
      // Jika preset sebelumnya adalah builtin atau belum tersimpan di custom, buat sebagai custom baru/override
      customs.unshift(sanitizedPreset);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(customs));
    }
    return sanitizedPreset;
  } catch (e) {
    console.error('Gagal memperbarui matrix preset', e);
  }
  return updatedPreset;
}

// Hapus preset kustom dari localStorage
export function deleteMatrixPreset(id: string): void {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const customs: MatrixPreset[] = JSON.parse(raw);
    const filtered = customs.filter(p => p.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
  } catch (e) {
    console.error('Gagal menghapus matrix preset', e);
  }
}

// Kembalikan preset kustom yang terhapus (Undo)
export function restoreMatrixPreset(preset: MatrixPreset, atIndex?: number): void {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const customs: MatrixPreset[] = raw ? JSON.parse(raw) : [];
    // Jangan duplikat jika sudah ada
    if (customs.some(p => p.id === preset.id)) return;
    if (typeof atIndex === 'number' && atIndex >= 0 && atIndex <= customs.length) {
      customs.splice(atIndex, 0, preset);
    } else {
      customs.unshift(preset);
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(customs));
  } catch (e) {
    console.error('Gagal mengembalikan matrix preset', e);
  }
}

// Helper untuk parsing file CSV impor bahan baku
export function parseCSVToMatrixOverrides(
  csvText: string,
  masterIngredients: Ingredient[]
): {
  overrides: Record<string, Record<string, number>>;
  matchedCount: number;
  totalParsed: number;
  parsedIngredients: Ingredient[];
} {
  const lines = csvText.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
  if (lines.length < 2) {
    return { overrides: {}, matchedCount: 0, totalParsed: 0, parsedIngredients: [] };
  }

  // Header line
  const header = lines[0].toLowerCase().split(/[,;\t]/).map(h => h.trim().replace(/^["']|["']$/g, ''));

  const overrides: Record<string, Record<string, number>> = {};
  const parsedIngredients: Ingredient[] = [];
  let matchedCount = 0;
  let totalParsed = 0;

  // Pemetaan kolom header ke properti Ingredient
  const colMap: Record<string, keyof Ingredient> = {
    'energi': 'energy',
    'energy': 'energy',
    'me': 'energy',
    'protein': 'protein',
    'pk': 'protein',
    'cp': 'protein',
    'lemak': 'fat',
    'fat': 'fat',
    'serat': 'fiber',
    'fiber': 'fiber',
    'sk': 'fiber',
    'pati': 'pati',
    'starch': 'pati',
    'air': 'moisture',
    'kadar air': 'moisture',
    'moisture': 'moisture',
    'bk': 'dryMatter',
    'bahan kering': 'dryMatter',
    'dry matter': 'dryMatter',
    'abu': 'ash',
    'ash': 'ash',
    'kalsium': 'calcium',
    'ca': 'calcium',
    'calcium': 'calcium',
    'fosfor': 'phosphorus',
    'p': 'phosphorus',
    'phosphorus': 'phosphorus',
    'fosfor tersedia': 'phosAvailable',
    'ap': 'phosAvailable',
    'natrium': 'sodium',
    'na': 'sodium',
    'klorida': 'chloride',
    'cl': 'chloride',
    'chlorine': 'chloride',
    'lysine': 'lysine',
    'lisin': 'lysine',
    'methionine': 'methionine',
    'metionin': 'methionine',
    'threonine': 'threonine',
    'treonin': 'threonine',
    'tryptophan': 'tryptophan',
    'triptofan': 'tryptophan',
    'arginine': 'arginine',
    'isoleucine': 'isoleucine',
    'valine': 'valine',
    'choline': 'choline',
    'harga': 'defaultPrice',
    'price': 'defaultPrice'
  };

  // Iterasi baris data
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(/[,;\t]/).map(c => c.trim().replace(/^["']|["']$/g, ''));
    if (cols.length < 2) continue;

    const rawName = cols[0];
    const ingName = rawName.toLowerCase();
    totalParsed++;

    const ingValues: Record<string, any> = {};
    for (let j = 1; j < cols.length; j++) {
      const headerKey = header[j];
      const targetField = colMap[headerKey];
      if (targetField) {
        const num = parseFloat(cols[j].replace(',', '.'));
        if (!isNaN(num)) {
          ingValues[targetField as string] = num;
        }
      }
    }

    // Cari matching ingredient dari master
    const matched = masterIngredients.find(m =>
      m.name.toLowerCase() === ingName ||
      ingName.includes(m.name.toLowerCase()) ||
      m.name.toLowerCase().includes(ingName)
    );

    if (matched) {
      matchedCount++;
      if (Object.keys(ingValues).length > 0) {
        overrides[matched.id] = ingValues;
      }
      parsedIngredients.push({
        ...matched,
        ...ingValues,
        currentPrice: ingValues.defaultPrice ?? matched.currentPrice ?? matched.defaultPrice
      });
    } else {
      matchedCount++;
      parsedIngredients.push({
        id: `custom-csv-${Date.now()}-${i}`,
        name: rawName,
        subname: 'Bahan Kustom Impor CSV',
        category: 'energi',
        defaultPrice: ingValues.defaultPrice ?? 5000,
        currentPrice: ingValues.defaultPrice ?? 5000,
        protein: ingValues.protein ?? 0,
        energy: ingValues.energy ?? 0,
        calcium: ingValues.calcium ?? 0,
        phosphorus: ingValues.phosphorus ?? 0,
        fat: ingValues.fat ?? 0,
        fiber: ingValues.fiber ?? 0,
        moisture: ingValues.moisture ?? 12,
        dryMatter: ingValues.dryMatter ?? 88,
        ash: ingValues.ash ?? 4,
        sodium: ingValues.sodium ?? 0.02,
        chloride: ingValues.chloride ?? 0.05,
        lysine: ingValues.lysine ?? 0,
        methionine: ingValues.methionine ?? 0,
        threonine: ingValues.threonine ?? 0,
        tryptophan: ingValues.tryptophan ?? 0,
        icon: 'eco',
        inStockKg: 1000,
        selected: true,
        hasConstraint: false,
        ...ingValues
      });
    }
  }

  return { overrides, matchedCount, totalParsed, parsedIngredients };
}

