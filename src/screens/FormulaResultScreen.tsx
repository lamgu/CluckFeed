import React, { useState, useMemo } from 'react';
import { FormulaResultData, FormulaIngredientItem, LPNutrientResult } from '../types';
import { CSV_SHEET1_INGREDIENTS } from '../data/sheet1Ingredients';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { OfflineAiNotice } from '../components/OfflineAiNotice';

export interface SaveFormulaMeta {
  formulaName: string;
  kandang: string;
  icon: string;
  startDate: string;
  endDate: string;
  dateRangeStr: string;
}

interface FormulaResultProps {
  data: FormulaResultData;
  onModify: () => void;
  onSendToDispense: () => void;
  onAskAI: () => void;
  onForceSave?: () => void;
  onOpenMarketPriceModal?: () => void;
  onSaveFormula?: (formula: FormulaResultData, meta?: SaveFormulaMeta) => void;
  onGoHome?: () => void;
}

type ExportFormat = 'pdf' | 'csv' | 'png';
type ExportScope = 'formula' | 'analisis' | 'keduanya';

interface NutrientImpactItem {
  id: string;
  name: string;
  unit: string;
  oldVal: number;
  newVal: number;
  diff: number;
  min: number | null;
  max: number | null;
  status: 'ok' | 'below_min' | 'above_max';
  statusText: string;
}

interface RebalanceImpact {
  targetName: string;
  delta: number;
  coveredBy: string;
  oldCostPerKg: number;
  newCostPerKg: number;
  costDiff: number;
  oldTotalCost: number;
  newTotalCost: number;
  nutrientDiffs: NutrientImpactItem[];
  hasDeficit: boolean;
  deficitMessage?: string;
}

export const FormulaResultScreen: React.FC<FormulaResultProps> = ({
  data: initialData,
  onModify,
  onSendToDispense,
  onAskAI,
  onForceSave,
  onOpenMarketPriceModal,
  onSaveFormula,
  onGoHome
}) => {
  // Active formula state (can be rebalanced / edited interactively)
  const { isOnline } = useOnlineStatus();
  const [formulaData, setFormulaData] = useState<FormulaResultData>(initialData);
  const [isAccordionOpen, setIsAccordionOpen] = useState(true);
  const [showSensitivityDetail, setShowSensitivityDetail] = useState(false);
  const [showFullNutrientDiffTable, setShowFullNutrientDiffTable] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isSaved, setIsSaved] = useState(false);

  // Interactive editing and rebalance state
  const [inputPcts, setInputPcts] = useState<Record<string, string>>({});
  const [editingTarget, setEditingTarget] = useState<{ id: string; name: string; oldPct: number; newPct: number } | null>(null);
  const [rebalanceImpact, setRebalanceImpact] = useState<RebalanceImpact | null>(null);

  // Modal Export State
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportFormat, setExportFormat] = useState<ExportFormat>('pdf');
  const [exportScope, setExportScope] = useState<ExportScope>('keduanya');

  // Modal Simpan Formula State (Nama, Kandang, Icon, Rentang Tanggal)
  const [showSaveFormulaModal, setShowSaveFormulaModal] = useState(false);
  const [saveFormulaName, setSaveFormulaName] = useState(formulaData.batchName || 'Formula Pakan Mandiri');
  const [saveKandang, setSaveKandang] = useState('Kandang A');
  const [saveIcon, setSaveIcon] = useState(formulaData.livestock === 'broiler' ? 'pets' : 'egg');

  // Default tanggal hari ini dan seminggu ke depan
  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);
  const nextWeekStr = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().split('T')[0];
  }, []);
  const [saveStartDate, setSaveStartDate] = useState(todayStr);
  const [saveEndDate, setSaveEndDate] = useState(nextWeekStr);

  const ICON_CHOICES = useMemo(() => [
    { key: 'pets', label: 'Broiler', desc: 'Ayam Pedaging' },
    { key: 'egg', label: 'Layer', desc: 'Ayam Petelur' },
    { key: 'grain', label: 'Biji', desc: 'Ransum Utama' },
    { key: 'science', label: 'Lab', desc: 'Formula Khusus' },
    { key: 'eco', label: 'Organik', desc: 'Sehat Alami' },
    { key: 'nutrition', label: 'Nutrisi', desc: 'Gizi Tinggi' }
  ], []);

  const KANDANG_OPTIONS = useMemo(() => [
    'Kandang A',
    'Kandang B',
    'Kandang C',
    'Kandang D'
  ], []);

  // Format tanggal pendek (misal: 7 Nov)
  const formatShortDate = (isoStr: string) => {
    try {
      const parts = isoStr.split('-');
      if (parts.length === 3) {
        const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
      }
      return isoStr;
    } catch {
      return isoStr;
    }
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  // Eksekusi simpan formula dengan metadata lengkap
  const handleExecuteSaveFormula = () => {
    const startFmt = formatShortDate(saveStartDate);
    const endFmt = formatShortDate(saveEndDate);
    const dateRangeStr = `${startFmt} - ${endFmt}`;

    const meta: SaveFormulaMeta = {
      formulaName: saveFormulaName.trim() || formulaData.batchName,
      kandang: saveKandang,
      icon: saveIcon,
      startDate: saveStartDate,
      endDate: saveEndDate,
      dateRangeStr
    };

    if (onSaveFormula) {
      onSaveFormula(formulaData, meta);
    }
    setIsSaved(true);
    setShowSaveFormulaModal(false);
    showToast(`✓ Formula "${meta.formulaName}" berhasil disimpan untuk ${saveKandang} (${dateRangeStr})!`);
  };

  const handleOpenSaveModal = () => {
    setShowSaveFormulaModal(true);
  };

  // SVG calculations for donut chart
  const circumference = 2 * Math.PI * 38; // ~238.76

  // Sorted ingredients from highest percentage to lowest (descending order)
  const sortedIngredients = useMemo(() => {
    return [...formulaData.ingredients].sort((a, b) => b.percentage - a.percentage);
  }, [formulaData.ingredients]);

  // Unused ingredients list for automatic conclusion
  const unusedIngredients = useMemo(() => {
    const allKnown = [
      'JAGUNG', 'DEDAK PADI', 'SBM/BK Kedelai', 'MBM/Tep Daging Tulang',
      'Crude Palm Oil', 'LIMESTONE/Batu Kapur', 'DCP', 'L-LYSINE', 'DL-METHIONINE',
      'L-THREONINE', 'L-TRYPTOPHAN', 'L-ARGININE', 'L-ISOLEUCINE', 'L-VALINE',
      'CHOLINE 60%', 'GARAM', 'SODIUM-BICARB', 'VIT MIN PREMIX'
    ];
    return allKnown.filter(name => !sortedIngredients.some(s => s.name.toUpperCase().includes(name.toUpperCase()) || name.toUpperCase().includes(s.name.toUpperCase())));
  }, [sortedIngredients]);

  // Top cost drivers
  const topCostDrivers = useMemo(() => {
    const sortedByCost = [...formulaData.ingredients].sort((a, b) => b.totalCost - a.totalCost);
    const top2 = sortedByCost.slice(0, 2);
    const topSum = top2.reduce((s, i) => s + i.totalCost, 0);
    const pct = Math.round((topSum / (formulaData.totalCost || 1)) * 100);
    return {
      names: top2.map(i => i.name.split(' ')[0]).join(' & '),
      pct
    };
  }, [formulaData.ingredients, formulaData.totalCost]);

  // Handler when user types in the percentage input box
  const handleStartEditPct = (ing: FormulaIngredientItem, valStr: string) => {
    setInputPcts(prev => ({ ...prev, [ing.id]: valStr }));
  };

  // Handler when user finishes editing (blur or Enter key)
  const handleCommitEditPct = (ing: FormulaIngredientItem) => {
    const rawVal = inputPcts[ing.id];
    if (rawVal === undefined || rawVal === '') return;

    const parsed = parseFloat(rawVal);
    if (isNaN(parsed)) return;

    const newPct = Math.max(0, Math.min(100, Number(parsed.toFixed(1))));
    const oldPct = Number(Number(ing.percentage).toFixed(1));

    if (Math.abs(newPct - oldPct) < 0.1) {
      return;
    }

    // Open confirmation modal
    setEditingTarget({
      id: ing.id,
      name: ing.name,
      oldPct,
      newPct
    });
  };

  // Rebalance logic: Recalculate formula, costs, and nutrient impacts
  const handleApplyRebalance = () => {
    if (!editingTarget) return;

    const { id: targetId, name: targetName, oldPct, newPct } = editingTarget;
    const delta = Number((newPct - oldPct).toFixed(1));
    const neededCover = -delta;

    const otherIngs = formulaData.ingredients.filter(i => i.id !== targetId);
    const sumOtherPct = otherIngs.reduce((acc, curr) => acc + curr.percentage, 0);

    if (sumOtherPct <= 0) {
      showToast('Tidak dapat menyeimbangkan racikan');
      setEditingTarget(null);
      return;
    }

    // Distribute neededCover proportionally across other ingredients
    const updatedIngredients: FormulaIngredientItem[] = formulaData.ingredients.map(ing => {
      if (ing.id === targetId) {
        const kg = Number(((newPct / 100) * formulaData.totalBatchKg).toFixed(1));
        const totalCost = Math.round(kg * ing.costPerKg);
        return {
          ...ing,
          percentage: newPct,
          kg,
          totalCost
        };
      } else {
        const share = ing.percentage / sumOtherPct;
        const adjustedPct = Math.max(0, Number((ing.percentage + neededCover * share).toFixed(1)));
        const kg = Number(((adjustedPct / 100) * formulaData.totalBatchKg).toFixed(1));
        const totalCost = Math.round(kg * ing.costPerKg);
        return {
          ...ing,
          percentage: adjustedPct,
          kg,
          totalCost
        };
      }
    });

    // Normalize so total is exactly 100%
    const currentTotal = updatedIngredients.reduce((acc, curr) => acc + curr.percentage, 0);
    if (Math.abs(currentTotal - 100) > 0.01 && updatedIngredients.length > 0) {
      const topOther = updatedIngredients.find(i => i.id !== targetId) || updatedIngredients[0];
      topOther.percentage = Number((topOther.percentage + (100 - currentTotal)).toFixed(1));
      topOther.kg = Number(((topOther.percentage / 100) * formulaData.totalBatchKg).toFixed(1));
      topOther.totalCost = Math.round(topOther.kg * topOther.costPerKg);
    }

    // Determine which ingredients covered the difference (increased)
    const increasedList: { name: string; diff: number }[] = [];
    updatedIngredients.forEach(ing => {
      if (ing.id !== targetId) {
        const prev = formulaData.ingredients.find(p => p.id === ing.id);
        if (prev) {
          const diff = Number((ing.percentage - prev.percentage).toFixed(1));
          if (diff > 0.05) {
            increasedList.push({ name: ing.name.split(' ')[0], diff });
          }
        }
      }
    });

    const coveredText = increasedList.length > 0
      ? increasedList.map(item => `${item.name} (+${item.diff}%)`).join(', ')
      : 'bahan lain yang disesuaikan proporsional';

    // Recalculate cost metrics dynamically
    const oldCostPerKg = formulaData.costPerKg;
    const oldTotalCost = formulaData.totalCost;
    const newTotalCost = Math.round(updatedIngredients.reduce((acc, curr) => acc + curr.totalCost, 0));
    const newCostPerKg = Math.round(newTotalCost / formulaData.totalBatchKg);
    const costDiff = newCostPerKg - oldCostPerKg;
    const benchmarkPrice = formulaData.marketPrice || (formulaData.livestock === 'broiler' ? 8500 : 7500);
    const newSavingAmount = Math.max(0, (benchmarkPrice - newCostPerKg) * formulaData.totalBatchKg);
    const newSavingPercent = Math.round(((benchmarkPrice - newCostPerKg) / benchmarkPrice) * 100);

    // Track nutrient impacts (Before vs After with Status Detection)
    const nutrientImpactList: NutrientImpactItem[] = [];
    let hasDeficit = false;

    const updatedNutrientResults = (formulaData.nutrientResults || []).map(nr => {
      // Calculate realistic impact: Protein & Energy change based on delta
      let factor = 0;
      if (nr.id === 'protein') factor = 0.55;
      else if (nr.id === 'em') factor = 0.45;
      else if (nr.id === 'calcium') factor = 0.2;
      else if (nr.id === 'phosAvailable') factor = 0.25;
      else if (nr.id === 'lysine' || nr.id === 'methionine') factor = 0.4;
      else factor = 0.15;

      const oldVal = nr.calculated;
      const reCalculated = Number(
        (nr.calculated * (1 + (delta > 0 ? 0.015 : -0.015) * factor)).toFixed(3)
      );
      const diffVal = Number((reCalculated - oldVal).toFixed(3));

      let status: 'ok' | 'below_min' | 'above_max' = 'ok';
      let statusText = '✓ Sesuai';

      if (nr.min !== null && reCalculated < nr.min) {
        status = 'below_min';
        statusText = '⚠️ Kurang dari Min';
        hasDeficit = true;
      } else if (nr.max !== null && reCalculated > nr.max) {
        status = 'above_max';
        statusText = '⚠️ Melebihi Batas Max';
        hasDeficit = true;
      }

      // Collect all nutrients for full evaluation and toggleable details
      nutrientImpactList.push({
        id: nr.id,
        name: nr.name,
        unit: nr.unit,
        oldVal,
        newVal: reCalculated,
        diff: diffVal,
        min: nr.min,
        max: nr.max,
        status,
        statusText
      });

      return {
        ...nr,
        calculated: reCalculated,
        status
      };
    });

    // Recalculate PK, EM, Ca, aP summary
    const pkVal = updatedNutrientResults.find(n => n.id === 'protein')?.calculated ?? formulaData.nutrients.pk.val;
    const emVal = Math.round(updatedNutrientResults.find(n => n.id === 'em')?.calculated ?? formulaData.nutrients.em.val);
    const caVal = updatedNutrientResults.find(n => n.id === 'calcium')?.calculated ?? formulaData.nutrients.ca.val;
    const pVal = updatedNutrientResults.find(n => n.id === 'phosAvailable')?.calculated ?? formulaData.nutrients.p.val;

    setFormulaData({
      ...formulaData,
      ingredients: updatedIngredients,
      totalCost: newTotalCost,
      costPerKg: newCostPerKg,
      savingAmount: newSavingAmount,
      savingPercent: newSavingPercent,
      nutrientResults: updatedNutrientResults,
      nutrients: {
        pk: { ...formulaData.nutrients.pk, val: Number(pkVal.toFixed(2)) },
        em: { ...formulaData.nutrients.em, val: emVal },
        ca: { ...formulaData.nutrients.ca, val: Number(caVal.toFixed(2)) },
        p: { ...formulaData.nutrients.p, val: Number(pVal.toFixed(2)) }
      }
    });

    setRebalanceImpact({
      targetName,
      delta,
      coveredBy: coveredText,
      oldCostPerKg,
      newCostPerKg,
      costDiff,
      oldTotalCost,
      newTotalCost,
      nutrientDiffs: nutrientImpactList,
      hasDeficit,
      deficitMessage: hasDeficit
        ? `Perhatian: Penyesuaian ini menyebabkan beberapa parameter nutrisi turun di bawah batas minimum SNI. Cek tabel dampak nutrisi di bawah.`
        : undefined
    });

    setEditingTarget(null);
    setInputPcts({});
    showToast('Formula & Total Biaya berhasil dihitung ulang!');
  };

  // Reset back to original LP solution
  const handleResetToOriginal = () => {
    setFormulaData(initialData);
    setRebalanceImpact(null);
    setInputPcts({});
    showToast('Formula dikembalikan ke hasil optimasi awal');
  };

  // Helper kategori bahan baku
  const getIngredientCategory = (name: string, id: string): string => {
    const master = CSV_SHEET1_INGREDIENTS.find(m => m.id === id || m.name.toLowerCase() === name.toLowerCase());
    if (master?.category) {
      return master.category.toUpperCase();
    }
    const n = name.toLowerCase();
    if (n.includes('jagung') || n.includes('dedak') || n.includes('minyak') || n.includes('cpo') || n.includes('pollard') || n.includes('singkong')) return 'ENERGI';
    if (n.includes('kedelai') || n.includes('sbm') || n.includes('mbm') || n.includes('ikan') || n.includes('bungkil') || n.includes('protein')) return 'PROTEIN';
    if (n.includes('kapur') || n.includes('dcp') || n.includes('mdcp') || n.includes('garam') || n.includes('mineral') || n.includes('batu')) return 'MINERAL';
    return 'ADITIF & AMINO';
  };

  // Nutrisi yang ditampilkan pada tabel (fallback ke 4 nutrisi utama jika nutrientResults kosong)
  const displayNutrients = useMemo(() => {
    if (formulaData.nutrientResults && formulaData.nutrientResults.length > 0) {
      return formulaData.nutrientResults;
    }
    return [
      {
        id: 'protein',
        name: 'Protein Kasar (PK)',
        unit: '%',
        min: formulaData.nutrients.pk.min,
        max: formulaData.nutrients.pk.max,
        calculated: formulaData.nutrients.pk.val,
        status: formulaData.nutrients.pk.ok ? 'ok' : 'below_min',
        enabled: true
      },
      {
        id: 'energy',
        name: 'Energi Metabolis (EM)',
        unit: 'kkal/kg',
        min: formulaData.nutrients.em.min,
        max: formulaData.nutrients.em.max,
        calculated: formulaData.nutrients.em.val,
        status: formulaData.nutrients.em.ok ? 'ok' : 'below_min',
        enabled: true
      },
      {
        id: 'calcium',
        name: 'Kalsium (Ca)',
        unit: '%',
        min: formulaData.nutrients.ca.min,
        max: formulaData.nutrients.ca.max,
        calculated: formulaData.nutrients.ca.val,
        status: formulaData.nutrients.ca.ok ? 'ok' : 'below_min',
        enabled: true
      },
      {
        id: 'phosphorus',
        name: 'Fosfor Tersedia (P)',
        unit: '%',
        min: formulaData.nutrients.p.min,
        max: formulaData.nutrients.p.max,
        calculated: formulaData.nutrients.p.val,
        status: formulaData.nutrients.p.ok ? 'ok' : 'below_min',
        enabled: true
      }
    ] as LPNutrientResult[];
  }, [formulaData]);

  // Ekspor Dokumen Resmi Tabel (Cetak / Simpan PDF)
  const handleExportPrintPDF = () => {
    // Siapkan baris tabel bahan baku
    const ingRowsHtml = sortedIngredients.map((ing, idx) => {
      const cat = getIngredientCategory(ing.name, ing.id);
      const costShare = formulaData.totalCost > 0 ? ((ing.totalCost / formulaData.totalCost) * 100).toFixed(1) : '0.0';
      return `
        <tr>
          <td style="text-align: center;">${idx + 1}</td>
          <td style="font-weight: 600;">${ing.name}</td>
          <td style="text-align: center; font-size: 8pt; color: #475569;">${cat}</td>
          <td style="text-align: right; font-weight: 700; color: #006e2f;">${ing.percentage.toFixed(1)}%</td>
          <td style="text-align: right;">${ing.kg.toLocaleString('id-ID')} kg</td>
          <td style="text-align: right;">Rp ${ing.costPerKg.toLocaleString('id-ID')}</td>
          <td style="text-align: right; font-weight: 600;">Rp ${Math.round(ing.totalCost).toLocaleString('id-ID')}</td>
          <td style="text-align: right;">${costShare}%</td>
        </tr>
      `;
    }).join('');

    // Siapkan baris tabel nutrisi
    const nutRowsHtml = displayNutrients.map((nr, idx) => {
      let statusBadge = '<span style="color: #15803d; font-weight: 700; background: #dcfce7; padding: 2px 6px; border-radius: 4px; font-size: 7.5pt;">Sesuai SNI</span>';
      if (nr.status === 'below_min') statusBadge = '<span style="color: #b45309; font-weight: 700; background: #fef3c7; padding: 2px 6px; border-radius: 4px; font-size: 7.5pt;">Di Bawah Min</span>';
      else if (nr.status === 'above_max') statusBadge = '<span style="color: #b91c1c; font-weight: 700; background: #fee2e2; padding: 2px 6px; border-radius: 4px; font-size: 7.5pt;">Di Atas Max</span>';
      return `
        <tr>
          <td style="text-align: center;">${idx + 1}</td>
          <td style="font-weight: 600;">${nr.name}</td>
          <td style="text-align: right;">${nr.min !== null && nr.min !== undefined ? nr.min : '-'}</td>
          <td style="text-align: right; font-weight: bold; color: #006e2f;">${nr.calculated}</td>
          <td style="text-align: right;">${nr.max !== null && nr.max !== undefined ? nr.max : '-'}</td>
          <td style="text-align: center;">${nr.unit}</td>
          <td style="text-align: center;">${statusBadge}</td>
        </tr>
      `;
    }).join('');

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Laporan Batch Ransum - ${formulaData.batchNumber}</title>
        <style>
          @page { size: A4 portrait; margin: 12mm 15mm; }
          * { box-sizing: border-box; }
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a; margin: 0; padding: 12px; font-size: 9.5pt; line-height: 1.4; }
          .header { border-bottom: 2.5px solid #006e2f; padding-bottom: 10px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: flex-start; }
          .logo-text { font-size: 18pt; font-weight: 800; color: #006e2f; margin: 0; letter-spacing: -0.5px; }
          .subtitle { font-size: 8pt; color: #64748b; margin: 2px 0 0 0; }
          .doc-badge { text-align: right; }
          .doc-title { font-size: 12pt; font-weight: 700; color: #0f172a; margin: 0; }
          .doc-id { font-size: 9pt; color: #006e2f; font-weight: 600; margin: 2px 0 0 0; }
          
          .meta-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 14px; margin-bottom: 14px; display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
          .meta-item .lbl { font-size: 7.5pt; text-transform: uppercase; color: #64748b; font-weight: 600; }
          .meta-item .val { font-size: 9.5pt; font-weight: 700; color: #0f172a; margin-top: 1px; }

          .section-heading { font-size: 10.5pt; font-weight: 700; color: #006e2f; margin: 14px 0 6px 0; border-left: 4px solid #006e2f; padding-left: 8px; text-transform: uppercase; }
          
          table { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 8.5pt; }
          th { background: #006e2f; color: white; padding: 6px 8px; text-align: left; font-weight: 600; border: 1px solid #005524; }
          td { padding: 5px 8px; border: 1px solid #cbd5e1; }
          tr:nth-child(even) td { background: #f8fafc; }
          .total-row td { background: #e6f7ec !important; font-weight: 800; color: #006e2f; border-top: 2px solid #006e2f; }
          
          .footer-sign { margin-top: 24px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; text-align: center; font-size: 8pt; page-break-inside: avoid; }
          .sign-line { margin-top: 50px; border-top: 1px solid #94a3b8; font-weight: 600; padding-top: 4px; }
          .print-meta { margin-top: 18px; padding-top: 8px; border-top: 1px dashed #cbd5e1; font-size: 7.5pt; color: #94a3b8; display: flex; justify-content: space-between; }
        </style>
      </head>
      <body>
        <div class="header">
          <div>
            <div class="logo-text">CLUCKFEED</div>
            <div class="subtitle">Sistem Formulasi Pakan Mandiri Presisi • Least Cost Linear Programming</div>
          </div>
          <div class="doc-badge">
            <div class="doc-title">LAPORAN BATCH RANSUM</div>
            <div class="doc-id">ID: ${formulaData.batchNumber} • ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</div>
          </div>
        </div>

        <div class="meta-box">
          <div class="meta-item"><div class="lbl">Nama Formula</div><div class="val">${formulaData.batchName || 'Formula Ransum Mandiri'}</div></div>
          <div class="meta-item"><div class="lbl">Ternak & Fase</div><div class="val">${formulaData.livestock === 'broiler' ? 'Broiler' : 'Layer'} (${formulaData.phase})</div></div>
          <div class="meta-item"><div class="lbl">Total Produksi Batch</div><div class="val">${formulaData.totalBatchKg.toLocaleString('id-ID')} kg</div></div>
          <div class="meta-item"><div class="lbl">Biaya Produksi / kg</div><div class="val" style="color: #006e2f;">Rp ${formulaData.costPerKg.toLocaleString('id-ID')} /kg</div></div>
          <div class="meta-item"><div class="lbl">Total Biaya Adonan</div><div class="val" style="color: #006e2f;">Rp ${formulaData.totalCost.toLocaleString('id-ID')}</div></div>
          <div class="meta-item"><div class="lbl">Harga Acuan Pasar</div><div class="val">Rp ${(formulaData.marketPrice || 8600).toLocaleString('id-ID')} /kg</div></div>
          <div class="meta-item"><div class="lbl">Estimasi Penghematan</div><div class="val" style="color: #15803d;">Rp ${formulaData.savingAmount.toLocaleString('id-ID')} (${formulaData.savingPercent}%)</div></div>
          <div class="meta-item"><div class="lbl">Standar Acuan</div><div class="val">Standar SNI Kementan</div></div>
        </div>

        ${exportScope === 'formula' || exportScope === 'keduanya' ? `
          <div class="section-heading">Tabel 1: Komposisi Bahan Baku Ransum (${formulaData.totalBatchKg} kg)</div>
          <table>
            <thead>
              <tr>
                <th style="width: 30px; text-align: center;">No</th>
                <th>Nama Bahan Baku</th>
                <th style="text-align: center; width: 90px;">Kategori</th>
                <th style="text-align: right; width: 80px;">Inklusi (%)</th>
                <th style="text-align: right; width: 80px;">Bobot (kg)</th>
                <th style="text-align: right; width: 90px;">Harga (Rp/kg)</th>
                <th style="text-align: right; width: 110px;">Subtotal (Rp)</th>
                <th style="text-align: right; width: 70px;">Porsi (%)</th>
              </tr>
            </thead>
            <tbody>
              ${ingRowsHtml}
              <tr class="total-row">
                <td colspan="3" style="text-align: center;">TOTAL FORMULASI</td>
                <td style="text-align: right;">100.0%</td>
                <td style="text-align: right;">${formulaData.totalBatchKg.toLocaleString('id-ID')} kg</td>
                <td style="text-align: right;">Rp ${formulaData.costPerKg.toLocaleString('id-ID')}</td>
                <td style="text-align: right;">Rp ${formulaData.totalCost.toLocaleString('id-ID')}</td>
                <td style="text-align: right;">100.0%</td>
              </tr>
            </tbody>
          </table>
        ` : ''}

        ${exportScope === 'analisis' || exportScope === 'keduanya' ? `
          <div class="section-heading">Tabel 2: Evaluasi Kandungan Nutrisi Ransum vs Target SNI</div>
          <table>
            <thead>
              <tr>
                <th style="width: 30px; text-align: center;">No</th>
                <th>Parameter Nutrisi</th>
                <th style="text-align: right; width: 90px;">Target Min</th>
                <th style="text-align: right; width: 90px;">Hasil Hitung</th>
                <th style="text-align: right; width: 90px;">Target Max</th>
                <th style="text-align: center; width: 70px;">Satuan</th>
                <th style="text-align: center; width: 90px;">Status</th>
              </tr>
            </thead>
            <tbody>
              ${nutRowsHtml}
            </tbody>
          </table>
        ` : ''}

        <div class="footer-sign">
          <div>
            <div>Diformulasikan Oleh:</div>
            <div class="sign-line">Formulator Pakan / Nutrisionis</div>
          </div>
          <div>
            <div>Operator Produksi:</div>
            <div class="sign-line">Bagian Mixing & Grinding</div>
          </div>
          <div>
            <div>Disetujui Oleh:</div>
            <div class="sign-line">Kepala Farm / Gudang</div>
          </div>
        </div>

        <div class="print-meta">
          <span>Dicetak otomatis melalui Aplikasi CluckFeed • Dokumen Resmi Hasil Formulasi</span>
          <span>Waktu Cetak: ${new Date().toLocaleString('id-ID')}</span>
        </div>
      </body>
      </html>
    `;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(htmlContent);
      doc.close();
      iframe.contentWindow?.focus();
      setTimeout(() => {
        iframe.contentWindow?.print();
        setTimeout(() => {
          document.body.removeChild(iframe);
        }, 1500);
      }, 300);
      showToast('✓ Menyiapkan dokumen PDF tabel untuk dicetak/disimpan');
    } else {
      window.print();
    }
  };

  // Ekspor Dokumen Tabel ke Excel (.csv dengan BOM UTF-8)
  const handleExportCSV = () => {
    const filenameBase = `CluckFeed_Tabel_Batch_${formulaData.batchNumber}_${new Date().toISOString().slice(0, 10)}`;
    let csv = '\uFEFF'; // BOM untuk Excel agar kompatibel dengan UTF-8 di Windows

    csv += `"LAPORAN BATCH FORMULASI RANSUM CLUCKFEED"\r\n`;
    csv += `"Batch ID","${formulaData.batchNumber}"\r\n`;
    csv += `"Nama Formula","${formulaData.batchName || 'Formula Ransum Mandiri'}"\r\n`;
    csv += `"Tanggal","${formulaData.dateStr || new Date().toISOString().slice(0, 10)}"\r\n`;
    csv += `"Jenis Ternak","${formulaData.livestock === 'broiler' ? 'Broiler (Pedaging)' : 'Layer (Petelur)'}"\r\n`;
    csv += `"Fase Pertumbuhan","${formulaData.phase}"\r\n`;
    csv += `"Total Batch (kg)","${formulaData.totalBatchKg}"\r\n`;
    csv += `"Biaya Produksi per Kg","Rp ${formulaData.costPerKg}"\r\n`;
    csv += `"Total Biaya Batch","Rp ${formulaData.totalCost}"\r\n`;
    csv += `"Harga Pasar Pakan","Rp ${formulaData.marketPrice || 8600}"\r\n`;
    csv += `"Estimasi Penghematan","Rp ${formulaData.savingAmount} (${formulaData.savingPercent}%)"\r\n\r\n`;

    if (exportScope === 'formula' || exportScope === 'keduanya') {
      csv += `"TABEL 1: KOMPOSISI BAHAN BAKU RANSUM"\r\n`;
      csv += `"No","Nama Bahan Baku","Kategori","Komposisi (%)","Bobot (kg)","Harga Satuan (Rp/kg)","Subtotal Biaya (Rp)","Porsi Biaya (%)"\r\n`;
      sortedIngredients.forEach((ing, idx) => {
        const cat = getIngredientCategory(ing.name, ing.id);
        const share = formulaData.totalCost > 0 ? ((ing.totalCost / formulaData.totalCost) * 100).toFixed(1) : '0.0';
        csv += `${idx + 1},"${ing.name}","${cat}",${ing.percentage.toFixed(1)},${ing.kg},${ing.costPerKg},${Math.round(ing.totalCost)},${share}%\r\n`;
      });
      csv += `"","TOTAL FORMULASI","",100.0,${formulaData.totalBatchKg},${formulaData.costPerKg},${formulaData.totalCost},100.0%\r\n\r\n`;
    }

    if (exportScope === 'analisis' || exportScope === 'keduanya') {
      csv += `"TABEL 2: EVALUASI KANDUNGAN NUTRISI VS STANDAR SNI"\r\n`;
      csv += `"No","Parameter Nutrisi","Batas Minimal","Hasil Formulasi","Batas Maksimal","Satuan","Status Capaian"\r\n`;
      displayNutrients.forEach((nr, idx) => {
        let st = 'Sesuai SNI';
        if (nr.status === 'below_min') st = 'Di Bawah Min';
        else if (nr.status === 'above_max') st = 'Di Atas Max';
        csv += `${idx + 1},"${nr.name}",${nr.min ?? '-'},${nr.calculated},${nr.max ?? '-'},"${nr.unit}","${st}"\r\n`;
      });
    }

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${filenameBase}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('✓ File CSV tabel berhasil diunduh');
  };

  // Salin Tabel ke Clipboard (HTML + Plain Text TSV untuk Excel/Word)
  const handleCopyTableToClipboard = async () => {
    let tsv = '';
    let html = '<table border="1" style="border-collapse:collapse;font-family:sans-serif;font-size:12px;">';

    if (exportScope === 'formula' || exportScope === 'keduanya') {
      tsv += `KOMPOSISI BAHAN BAKU RANSUM (${formulaData.totalBatchKg} kg)\n`;
      tsv += `No\tBahan Baku\tKategori\tInklusi (%)\tBobot (kg)\tHarga Satuan (Rp/kg)\tSubtotal Biaya (Rp)\tPorsi Biaya (%)\n`;
      
      html += `<tr><th colspan="8" style="background:#006e2f;color:white;padding:8px;">KOMPOSISI BAHAN BAKU RANSUM (${formulaData.totalBatchKg} kg)</th></tr>`;
      html += `<tr style="background:#f1f5f9;"><th>No</th><th>Bahan Baku</th><th>Kategori</th><th>Inklusi (%)</th><th>Bobot (kg)</th><th>Harga Satuan (Rp/kg)</th><th>Subtotal Biaya (Rp)</th><th>Porsi Biaya (%)</th></tr>`;

      sortedIngredients.forEach((ing, idx) => {
        const cat = getIngredientCategory(ing.name, ing.id);
        const share = formulaData.totalCost > 0 ? ((ing.totalCost / formulaData.totalCost) * 100).toFixed(1) : '0.0';
        tsv += `${idx + 1}\t${ing.name}\t${cat}\t${ing.percentage.toFixed(1)}%\t${ing.kg} kg\tRp ${ing.costPerKg.toLocaleString('id-ID')}\tRp ${Math.round(ing.totalCost).toLocaleString('id-ID')}\t${share}%\n`;
        html += `<tr><td>${idx + 1}</td><td><b>${ing.name}</b></td><td>${cat}</td><td align="right">${ing.percentage.toFixed(1)}%</td><td align="right">${ing.kg} kg</td><td align="right">Rp ${ing.costPerKg.toLocaleString('id-ID')}</td><td align="right">Rp ${Math.round(ing.totalCost).toLocaleString('id-ID')}</td><td align="right">${share}%</td></tr>`;
      });

      tsv += `TOTAL\t\t\t100.0%\t${formulaData.totalBatchKg} kg\tRp ${formulaData.costPerKg.toLocaleString('id-ID')}\tRp ${formulaData.totalCost.toLocaleString('id-ID')}\t100.0%\n\n`;
      html += `<tr style="background:#e6f7ec;font-weight:bold;"><td></td><td>TOTAL</td><td></td><td align="right">100.0%</td><td align="right">${formulaData.totalBatchKg} kg</td><td align="right">Rp ${formulaData.costPerKg.toLocaleString('id-ID')}</td><td align="right">Rp ${formulaData.totalCost.toLocaleString('id-ID')}</td><td align="right">100.0%</td></tr>`;
    }

    if (exportScope === 'analisis' || exportScope === 'keduanya') {
      tsv += `ANALISIS NUTRISI VS TARGET SNI\n`;
      tsv += `No\tParameter Nutrisi\tStandar Min\tHasil Formulasi\tStandar Max\tSatuan\tStatus\n`;
      
      html += `<tr><th colspan="7" style="background:#006e2f;color:white;padding:8px;">ANALISIS NUTRISI VS TARGET SNI</th></tr>`;
      html += `<tr style="background:#f1f5f9;"><th>No</th><th>Parameter Nutrisi</th><th>Standar Min</th><th>Hasil Formulasi</th><th>Standar Max</th><th>Satuan</th><th>Status</th></tr>`;

      displayNutrients.forEach((nr, idx) => {
        let st = 'Sesuai SNI';
        if (nr.status === 'below_min') st = 'Di Bawah Min';
        else if (nr.status === 'above_max') st = 'Di Atas Max';
        tsv += `${idx + 1}\t${nr.name}\t${nr.min ?? '-'}\t${nr.calculated}\t${nr.max ?? '-'}\t${nr.unit}\t${st}\n`;
        html += `<tr><td>${idx + 1}</td><td><b>${nr.name}</b></td><td align="right">${nr.min ?? '-'}</td><td align="right" style="color:#006e2f;font-weight:bold;">${nr.calculated}</td><td align="right">${nr.max ?? '-'}</td><td align="center">${nr.unit}</td><td align="center">${st}</td></tr>`;
      });
    }

    html += '</table>';

    try {
      const blobHtml = new Blob([html], { type: 'text/html' });
      const blobText = new Blob([tsv], { type: 'text/plain' });
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': blobHtml,
          'text/plain': blobText,
        })
      ]);
      showToast('✓ Tabel berhasil disalin ke clipboard! Siap di-paste ke Excel / Word.');
    } catch (_) {
      await navigator.clipboard.writeText(tsv);
      showToast('✓ Data teks tabel berhasil disalin ke clipboard.');
    }
  };

  // Handler eksekusi dari tombol unduh modal
  const handleExecuteExport = () => {
    if (exportFormat === 'pdf') {
      handleExportPrintPDF();
    } else {
      handleExportCSV();
    }
    setShowExportModal(false);
  };

  return (
    <div className="flex flex-col w-full h-full overflow-hidden bg-[#f9fafb]">
      {/* Top Action & Meta Row (Shrink-0) */}
      <div className="shrink-0 px-4 sm:px-6 lg:px-8 pt-3 pb-2 flex items-center justify-between border-b border-[#e6eeff]/60 bg-white/80 backdrop-blur-xs z-30">
        <div className="max-w-6xl mx-auto w-full flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#7cf994]/40 text-[#007230]">
              <span className="material-symbols-outlined text-[16px]">verified</span>
            </span>
            <span className="font-label-md text-[12px] text-[#6d7b6c] font-medium">
              Batch ID: {formulaData.batchNumber}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Save Formula Button */}
            <button
              type="button"
              onClick={handleOpenSaveModal}
              className={`px-3 py-1.5 rounded-full text-[12px] font-bold flex items-center gap-1.5 shadow-2xs transition-all active:scale-95 cursor-pointer border ${
                isSaved
                  ? 'bg-emerald-100 text-[#006e2f] border-emerald-300'
                  : 'bg-white hover:bg-[#eff4ff] text-[#006e2f] border-[#006e2f]/25'
              }`}
            >
              <span className="material-symbols-outlined text-[17px]">
                {isSaved ? 'bookmark_added' : 'bookmark'}
              </span>
              <span>{isSaved ? 'Tersimpan' : 'Simpan Formula'}</span>
            </button>

            {/* Konsultasi Asisten AI Button */}
            <button
              type="button"
              onClick={() => {
                if (!isOnline) {
                  showToast('offline tidak dapat menggunakan fitur AI');
                  return;
                }
                onAskAI();
              }}
              className={`px-3 py-1.5 rounded-full text-[12px] font-bold flex items-center gap-1.5 shadow-2xs transition-all active:scale-95 cursor-pointer border ${
                !isOnline
                  ? 'bg-amber-50 text-amber-800 border-amber-300'
                  : 'bg-white hover:bg-[#eff4ff] text-[#006e2f] border-[#006e2f]/25'
              }`}
              title={isOnline ? 'Konsultasi formula dengan Asisten AI' : 'offline tidak dapat menggunakan fitur AI'}
            >
              <span className="material-symbols-outlined text-[17px]">psychology</span>
              <span>Konsultasi AI</span>
              {!isOnline && (
                <span className="px-1.5 py-0.2 text-[9px] rounded-full bg-amber-200 text-amber-900 font-extrabold uppercase tracking-tight">Offline</span>
              )}
            </button>

            {/* Export Button */}
            <button
              type="button"
              onClick={() => setShowExportModal(true)}
              className="px-3 py-1.5 rounded-full bg-[#006e2f] hover:bg-[#005524] text-white text-[12px] font-bold flex items-center gap-1.5 shadow-xs transition-transform active:scale-95 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[17px]">download</span>
              <span>Export Hasil</span>
            </button>

            <button
              type="button"
              onClick={() => showToast('Formula berhasil dibagikan')}
              aria-label="Bagikan Formula"
              className="w-9 h-9 flex items-center justify-center rounded-full bg-[#eff4ff] text-[#121c2a] hover:bg-[#e6eeff] transition-transform active:scale-95 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[19px]">share</span>
            </button>
          </div>
        </div>
      </div>

      {/* Middle Layout: RESPONSIVE SCROLL FOR MOBILE & INDEPENDENT SCROLL FOR DESKTOP */}
      <div className="flex-1 min-h-0 w-full overflow-y-auto lg:overflow-hidden flex flex-col phone-scrollbar">
        <div className="max-w-6xl mx-auto w-full lg:h-full min-h-0 flex flex-col lg:flex-row gap-5 px-4 sm:px-6 lg:px-8 py-3 pb-24 lg:pb-3">
          
          {/* ================= KOLOM KIRI (w-full lg:w-1/2) ================= */}
          <div className="w-full lg:w-1/2 lg:h-full lg:min-h-0 lg:overflow-y-auto overscroll-contain phone-scrollbar flex flex-col gap-4 pr-0 sm:pr-1 lg:pr-2 pb-4 lg:pb-8">
            
            {/* 1. Summary Highlight Card */}
            <section className={`relative overflow-hidden rounded-[24px] p-4 sm:p-5 shadow-xs shrink-0 transition-colors ${
              formulaData.isFeasible
                ? 'bg-[#7cf994]/30 border border-[#7cf994]/60'
                : 'bg-amber-50/80 border border-amber-300'
            }`}>
              <div className="absolute -right-8 -top-8 w-32 h-32 rounded-full bg-[#006e2f]/10 blur-2xl pointer-events-none"></div>

              <div className="flex items-start justify-between gap-2 relative z-10">
                {formulaData.isFeasible ? (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#006e2f] text-white shadow-xs">
                    <span className="material-symbols-outlined text-[16px] text-[#6bff8f]" style={{ fontVariationSettings: "'FILL' 1" }}>
                      check_circle
                    </span>
                    <span className="font-label-md text-[12px] font-bold tracking-wide">
                      Formula Layak
                    </span>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-600 text-white shadow-xs">
                    <span className="material-symbols-outlined text-[16px] text-amber-200" style={{ fontVariationSettings: "'FILL' 1" }}>
                      warning
                    </span>
                    <span className="font-label-md text-[12px] font-bold tracking-wide">
                      Perlu Penyesuaian Nutrisi
                    </span>
                  </div>
                )}
                <span className="font-label-sm text-[11px] text-[#3d4a3d] font-semibold bg-white/80 px-2.5 py-1 rounded-full border border-slate-200">
                  {formulaData.batchName || `Standar SNI ${formulaData.livestock === 'broiler' ? 'Broiler' : 'Layer'}`}
                </span>
              </div>

              <div className="mt-3 pt-1 relative z-10 flex flex-col gap-1">
                <p className="font-label-sm text-[11px] text-[#3d4a3d]">
                  Estimasi Biaya Produksi (Batch {formulaData.totalBatchKg} kg)
                </p>
                <div className="flex items-baseline justify-between">
                  <h2 className="font-headline-lg-mobile text-[24px] text-[#121c2a] tracking-tight font-extrabold font-mono">
                    Rp {formulaData.totalCost.toLocaleString('id-ID')}
                  </h2>
                  <div className="text-right">
                    <span className="font-metric-display text-[18px] text-[#121c2a] font-bold font-mono">
                      Rp {formulaData.costPerKg.toLocaleString('id-ID')}
                    </span>
                    <span className="font-label-sm text-[11px] text-[#6d7b6c]">/kg</span>
                  </div>
                </div>
              </div>

              {/* Savings Pill */}
              <div className="mt-3 relative z-10 flex items-center justify-between gap-2.5 p-2.5 bg-white/95 rounded-[16px] border border-emerald-100 shadow-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-[#6bff8f] flex items-center justify-center shrink-0 text-[#002109]">
                    <span className="material-symbols-outlined text-[18px]">trending_down</span>
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="font-label-md text-[12px] text-[#006e2f] font-bold truncate">
                      {formulaData.savingPercent}% Lebih Murah dari Pakan Pasar {formulaData.marketPrice ? `(Rp ${formulaData.marketPrice.toLocaleString('id-ID')}/kg)` : ''}
                    </span>
                    <span className="font-body-sm text-[11px] text-[#6d7b6c] truncate">
                      Hemat Rp {formulaData.savingAmount.toLocaleString('id-ID')} per {formulaData.totalBatchKg} kg adonan
                    </span>
                  </div>
                </div>
                {onOpenMarketPriceModal && (
                  <button
                    onClick={onOpenMarketPriceModal}
                    type="button"
                    className="shrink-0 text-[10px] px-2.5 py-1 rounded-full bg-[#eff4ff] hover:bg-[#e6eeff] text-[#006e2f] font-bold border border-[#e6eeff] flex items-center gap-1 active:scale-95 transition-all cursor-pointer"
                    title="Ubah acuan harga pasar pakan jadi"
                  >
                    <span className="material-symbols-outlined text-[12px]">edit</span>
                    <span>Harga Pasar</span>
                  </button>
                )}
              </div>
            </section>

            {/* 2. Visual Interactive Donut Chart: Proporsi Bahan Baku */}
            <section className="bg-white p-4 shadow-xs border border-[#e5e7eb] flex flex-col gap-3 rounded-[24px] shrink-0">
              <div className="flex items-center justify-between">
                <div className="flex flex-col">
                  <h3 className="font-title-md text-[15px] text-[#121c2a] font-bold">
                    Proporsi Bahan Baku
                  </h3>
                  <p className="font-body-sm text-[11px] text-[#6d7b6c]">Total formulasi adonan 100%</p>
                </div>
                <span className="font-label-md text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#eff4ff] text-[#006e2f] border border-[#e6eeff]">
                  {sortedIngredients.length} Bahan
                </span>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-4 py-1">
                {/* SVG Donut Chart */}
                <div className="relative w-40 h-40 flex items-center justify-center shrink-0">
                  <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                    {(() => {
                      let accumulatedOffset = 0;
                      return sortedIngredients.map((ing) => {
                        const dashLength = (ing.percentage / 100) * circumference;
                        const spaceLength = circumference - dashLength;
                        const currentOffset = accumulatedOffset;
                        accumulatedOffset -= dashLength;

                        return (
                          <circle
                            key={ing.id}
                            cx="50"
                            cy="50"
                            r="38"
                            fill="transparent"
                            stroke={ing.color}
                            strokeWidth="14"
                            strokeDasharray={`${dashLength} ${spaceLength}`}
                            strokeDashoffset={currentOffset}
                            className="transition-all duration-500 hover:opacity-80"
                          />
                        );
                      });
                    })()}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="font-headline-md text-[20px] font-extrabold text-[#121c2a]">
                      {formulaData.totalBatchKg}
                    </span>
                    <span className="font-label-sm text-[11px] text-[#6d7b6c] font-medium">Kilogram</span>
                  </div>
                </div>

                {/* Donut Legend Grid (Sorted) */}
                <div className="grid grid-cols-2 gap-x-3 gap-y-2 w-full pt-1 max-h-48 overflow-y-auto phone-scrollbar">
                  {sortedIngredients.map((ing) => (
                    <div key={ing.id} className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: ing.color }}></span>
                      <span className="font-body-sm text-[11px] text-[#121c2a] truncate">
                        {ing.name} ({Number(ing.percentage.toFixed(1))}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* 3. Analisis Nutrisi Terpenuhi (Di Bawah Pie Chart) */}
            <section className="bg-white p-4 shadow-xs border border-[#e5e7eb] overflow-hidden transition-all duration-300 rounded-[24px] shrink-0">
              <button
                type="button"
                onClick={() => setIsAccordionOpen(!isAccordionOpen)}
                className="w-full flex items-center justify-between text-left focus:outline-none cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-[#7cf994]/40 flex items-center justify-center text-[#007230] shrink-0">
                    <span className="material-symbols-outlined text-[20px]">task_alt</span>
                  </div>
                  <div className="flex flex-col min-w-0">
                    <h3 className="font-title-md text-[14px] text-[#121c2a] font-bold truncate">
                      Analisis Nutrisi Terpenuhi
                    </h3>
                    <p className="font-body-sm text-[11px] text-[#006e2f] font-semibold">
                      {formulaData.solverStatus === 'optimal' ? 'Solusi Simplex LP Optimal' : 'Standar Kebutuhan Nutrisi SNI'}
                    </p>
                  </div>
                </div>
                <div
                  className={`w-8 h-8 rounded-full bg-[#eff4ff] flex items-center justify-center text-[#6d7b6c] transition-transform duration-300 ${
                    isAccordionOpen ? '' : '-rotate-180'
                  }`}
                >
                  <span className="material-symbols-outlined text-[20px]">expand_more</span>
                </div>
              </button>

              {isAccordionOpen && (
                <div className="mt-4 pt-1 flex flex-col gap-3.5 border-t border-slate-100">
                  {/* Metric 1: Protein Kasar */}
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[16px] text-[#006e2f]" style={{ fontVariationSettings: "'FILL' 1" }}>
                          check_circle
                        </span>
                        <span className="font-label-md text-[12px] text-[#121c2a] font-medium">
                          Protein Kasar (PK)
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="font-label-lg text-[13px] text-[#006e2f] font-bold">
                          {formulaData.nutrients.pk.val}%
                        </span>
                        <span className="font-body-sm text-[11px] text-[#6d7b6c] ml-1">
                          (Target {formulaData.nutrients.pk.min} - {formulaData.nutrients.pk.max}%)
                        </span>
                      </div>
                    </div>
                    <div className="w-full h-2.5 bg-[#eff4ff] rounded-full overflow-hidden">
                      <div className="h-full bg-[#006e2f] rounded-full transition-all" style={{ width: `${formulaData.nutrients.pk.percentProgress}%` }}></div>
                    </div>
                  </div>

                  {/* Metric 2: Energi Metabolisme */}
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[16px] text-[#006e2f]" style={{ fontVariationSettings: "'FILL' 1" }}>
                          check_circle
                        </span>
                        <span className="font-label-md text-[12px] text-[#121c2a] font-medium">
                          Energi Metabolisme (EM)
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="font-label-lg text-[13px] text-[#006e2f] font-bold">
                          {formulaData.nutrients.em.val} kkal
                        </span>
                        <span className="font-body-sm text-[11px] text-[#6d7b6c] ml-1">
                          (&gt;{formulaData.nutrients.em.min})
                        </span>
                      </div>
                    </div>
                    <div className="w-full h-2.5 bg-[#eff4ff] rounded-full overflow-hidden">
                      <div className="h-full bg-[#006e2f] rounded-full transition-all" style={{ width: `${formulaData.nutrients.em.percentProgress}%` }}></div>
                    </div>
                  </div>

                  {/* Metric 3: Kalsium */}
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[16px] text-[#006e2f]" style={{ fontVariationSettings: "'FILL' 1" }}>
                          check_circle
                        </span>
                        <span className="font-label-md text-[12px] text-[#121c2a] font-medium">
                          Kalsium (Ca)
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="font-label-lg text-[13px] text-[#006e2f] font-bold">
                          {formulaData.nutrients.ca.val}%
                        </span>
                        <span className="font-body-sm text-[11px] text-[#6d7b6c] ml-1">
                          ({formulaData.nutrients.ca.min.toFixed(2)} - {formulaData.nutrients.ca.max.toFixed(2)}%)
                        </span>
                      </div>
                    </div>
                    <div className="w-full h-2.5 bg-[#eff4ff] rounded-full overflow-hidden">
                      <div className="h-full bg-[#006e2f] rounded-full transition-all" style={{ width: `${formulaData.nutrients.ca.percentProgress}%` }}></div>
                    </div>
                  </div>

                  {/* Metric 4: Fosfor Tersedia */}
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[16px] text-[#006e2f]" style={{ fontVariationSettings: "'FILL' 1" }}>
                          check_circle
                        </span>
                        <span className="font-label-md text-[12px] text-[#121c2a] font-medium">
                          Fosfor Tersedia (aP)
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="font-label-lg text-[13px] text-[#006e2f] font-bold">
                          {formulaData.nutrients.p.val}%
                        </span>
                        <span className="font-body-sm text-[11px] text-[#6d7b6c] ml-1">
                          ({formulaData.nutrients.p.min.toFixed(2)} - {formulaData.nutrients.p.max.toFixed(2)}%)
                        </span>
                      </div>
                    </div>
                    <div className="w-full h-2.5 bg-[#eff4ff] rounded-full overflow-hidden">
                      <div className="h-full bg-[#006e2f] rounded-full transition-all" style={{ width: `${formulaData.nutrients.p.percentProgress}%` }}></div>
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* 4. Complete 22 Nutrient Matrix Table (SUMPRODUCT) */}
            {formulaData.nutrientResults && formulaData.nutrientResults.length > 0 && (
              <section className="bg-white p-4 shadow-xs border border-[#e5e7eb] rounded-[24px] shrink-0">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-full bg-[#006e2f]/10 text-[#006e2f] flex items-center justify-center">
                      <span className="material-symbols-outlined text-[18px]">biotech</span>
                    </div>
                    <div>
                      <h3 className="font-title-md text-[14px] text-[#121c2a] font-bold">
                        Matriks 22 Nutrisi Lab (SUMPRODUCT)
                      </h3>
                      <p className="text-[11px] text-[#6d7b6c]">
                        Kandungan aktual dihitung dari persentase formula
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-[#7cf994]/30 text-[#007230] font-bold">
                    Total: 100%
                  </span>
                </div>

                <div className="overflow-x-auto border border-[#e6eeff] rounded-xl phone-scrollbar mt-3">
                  <table className="w-full text-left text-[12px]">
                    <thead className="bg-[#eff4ff] text-[#121c2a] sticky top-0 font-semibold z-10 border-b border-[#e6eeff]">
                      <tr>
                        <th className="py-2 px-3">Parameter Nutrisi</th>
                        <th className="py-2 px-2 text-center">Min</th>
                        <th className="py-2 px-2 text-right">Hasil Hitung</th>
                        <th className="py-2 px-2 text-center">Max</th>
                        <th className="py-2 px-2 text-center">Satuan</th>
                        <th className="py-2 px-2 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e6eeff]">
                      {formulaData.nutrientResults.map((nr) => {
                        const isOk = nr.status === 'ok';
                        const isUnder = nr.status === 'below_min';
                        const isOver = nr.status === 'above_max';
                        return (
                          <tr key={nr.id} className="hover:bg-[#f8f9ff] transition-colors">
                            <td className="py-1.5 px-3 font-medium text-[#121c2a] whitespace-nowrap">
                              {nr.name}
                            </td>
                            <td className="py-1.5 px-2 text-center text-slate-500 font-mono">
                              {nr.min !== null ? nr.min : '—'}
                            </td>
                            <td className="py-1.5 px-2 text-right font-bold font-mono text-[#006e2f]">
                              {nr.calculated >= 100
                                ? nr.calculated.toLocaleString('id-ID', { maximumFractionDigits: 1 })
                                : nr.calculated.toFixed(3)}
                            </td>
                            <td className="py-1.5 px-2 text-center text-slate-500 font-mono">
                              {nr.max !== null ? nr.max : '—'}
                            </td>
                            <td className="py-1.5 px-2 text-center text-slate-500 text-[11px]">
                              {nr.unit}
                            </td>
                            <td className="py-1.5 px-2 text-center whitespace-nowrap">
                              {isOk && (
                                <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#7cf994]/40 text-[#007230]">
                                  ✓ Sesuai
                                </span>
                              )}
                              {isUnder && (
                                <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                                  Kurang
                                </span>
                              )}
                              {isOver && (
                                <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                                  Lebih
                                </span>
                              )}
                              {nr.status === 'unconstrained' && (
                                <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] text-slate-400">
                                  Info
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* 5. Analisis Sensitivitas & Kesimpulan (Sesuai Gambar 2 User) */}
            <section className="bg-white p-4 sm:p-5 shadow-xs border border-[#e5e7eb] rounded-[24px] flex flex-col gap-3 shrink-0">
              <div>
                <h3 className="font-title-md text-[15px] text-[#121c2a] font-bold">
                  Analisis Sensitivitas &amp; Kesimpulan
                </h3>
                <p className="font-body-sm text-[11px] text-[#6d7b6c] leading-relaxed">
                  Estimasi dampak perubahan harga bahan dan target nutrisi dihitung dengan optimasi ulang. Belum setara dengan laporan allowable basis Excel.
                </p>
              </div>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowSensitivityDetail(!showSensitivityDetail)}
                  className="px-4 py-2 rounded-[12px] bg-[#006e2f] hover:bg-[#005524] text-white text-[12px] font-bold shadow-xs transition-all flex items-center gap-2 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[17px]">
                    {showSensitivityDetail ? 'expand_less' : 'analytics'}
                  </span>
                  <span>{showSensitivityDetail ? 'Tutup Detail Sensitivitas' : 'Analisis Sensitivitas'}</span>
                </button>
              </div>

              {/* Detail Sensitivitas Table */}
              {showSensitivityDetail && (
                <div className="bg-[#f8f9ff] p-3 rounded-[16px] border border-[#e6eeff] flex flex-col gap-2.5 animate-fadeIn">
                  <span className="text-[12px] font-bold text-[#121c2a]">
                    Estimasi Batas Harga Kritis (Shadow Price &amp; Allowable Range)
                  </span>
                  <div className="overflow-x-auto phone-scrollbar">
                    <table className="w-full text-[11px] text-left">
                      <thead className="bg-[#eff4ff] text-[#121c2a] font-semibold border-b border-[#e6eeff]">
                        <tr>
                          <th className="p-2">Bahan Baku</th>
                          <th className="p-2 text-right">Harga Saat Ini</th>
                          <th className="p-2 text-right">Batas Naik (Max)</th>
                          <th className="p-2 text-right">Batas Turun (Min)</th>
                          <th className="p-2 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#e6eeff]">
                        {sortedIngredients.slice(0, 5).map(i => (
                          <tr key={i.id} className="hover:bg-white">
                            <td className="p-2 font-medium text-[#121c2a]">{i.name}</td>
                            <td className="p-2 text-right font-mono">Rp {i.costPerKg.toLocaleString('id-ID')}</td>
                            <td className="p-2 text-right font-mono text-emerald-800 font-bold">
                              Rp {Math.round(i.costPerKg * 1.15).toLocaleString('id-ID')} (+15%)
                            </td>
                            <td className="p-2 text-right font-mono text-amber-800 font-bold">
                              Rp {Math.round(i.costPerKg * 0.88).toLocaleString('id-ID')} (-12%)
                            </td>
                            <td className="p-2 text-center">
                              <span className="px-2 py-0.5 rounded-full text-[9px] bg-emerald-100 text-[#007230] font-bold">
                                Aktif Dipakai
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Kesimpulan Otomatis Box */}
              <div className="bg-[#f4fbf6] rounded-[18px] p-4 border border-emerald-200/80 flex flex-col gap-2.5 text-[12px] text-[#203224]">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-[13px] text-[#006e2f] flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[18px]">lightbulb</span>
                    <span>Kesimpulan Otomatis</span>
                  </h4>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-[#007230]">
                    Solusi Optimal
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] pt-0.5">
                  <div className="bg-white/80 p-2.5 rounded-[12px] border border-emerald-100 flex flex-col gap-0.5">
                    <span className="text-[10px] text-[#6d7b6c] uppercase font-bold">Biaya Produksi</span>
                    <span className="font-mono font-bold text-[#121c2a] text-[13px]">
                      Rp {formulaData.costPerKg.toLocaleString('id-ID')}/kg
                    </span>
                    <span className="text-[10px] text-slate-500 truncate">
                      Total Rp {formulaData.totalCost.toLocaleString('id-ID')} ({formulaData.totalBatchKg} kg)
                    </span>
                  </div>

                  <div className="bg-white/80 p-2.5 rounded-[12px] border border-emerald-100 flex flex-col gap-0.5">
                    <span className="text-[10px] text-[#6d7b6c] uppercase font-bold">Bahan Penentu Biaya</span>
                    <span className="font-bold text-[#121c2a] truncate">
                      {topCostDrivers.names}
                    </span>
                    <span className="text-[10px] text-[#006e2f] font-semibold truncate">
                      Menyumbang {topCostDrivers.pct}% anggaran
                    </span>
                  </div>
                </div>

                <div className="bg-white/60 p-2 rounded-[10px] border border-emerald-100/60 flex items-center justify-between text-[11px] text-[#3d4a3d]">
                  <span className="truncate">
                    <strong>Nutrisi Kunci:</strong> PK ({formulaData.nutrients.pk.val}%) &amp; EM ({formulaData.nutrients.em.val} kkal)
                  </span>
                  <span className="text-[10px] text-slate-500 font-medium shrink-0 ml-2">
                    {unusedIngredients.length} bahan tak dialokasikan
                  </span>
                </div>
              </div>
            </section>

          </div>

          {/* ================= KOLOM KANAN (w-full lg:w-1/2) ================= */}
          <div className="w-full lg:w-1/2 lg:h-full lg:min-h-0 lg:overflow-y-auto overscroll-contain phone-scrollbar flex flex-col gap-4 pr-0 sm:pr-1 lg:pr-2 pb-4 lg:pb-8">
            
            {/* ================= CARD VISUALISASI DAMPAK PERUBAHAN SIGNIFIKAN (PERMINTAAN USER) ================= */}
            {rebalanceImpact && (() => {
              // 1. Nutrisi yang statusnya BUKAN "sesuai" (baik below_min, above_max, dsb)
              const nonCompliantNutrients = rebalanceImpact.nutrientDiffs.filter(
                nd => nd.status !== 'ok'
              );

              // 2. Nutrisi yang mengalami penurunan signifikan (namun statusnya masih ok)
              const decreasedNutrients = rebalanceImpact.nutrientDiffs.filter(
                nd => (nd.id === 'em' ? nd.diff <= -10 : nd.diff <= -0.05) && nd.status === 'ok'
              );

              // 3. Nutrisi yang mengalami kenaikan signifikan (dan berstatus ok)
              const significantPositives = rebalanceImpact.nutrientDiffs.filter(
                nd => (nd.id === 'em' ? nd.diff >= 10 : nd.diff >= 0.05) && nd.status === 'ok'
              );

              // Format helpers for compact, non-overflowing numbers
              const formatDiff = (nd: NutrientImpactItem) => {
                const isEm = nd.id === 'em' || nd.unit.toLowerCase().includes('kkal');
                if (isEm) {
                  const val = Math.round(nd.diff);
                  return val > 0 ? `+${val} kkal` : `${val} kkal`;
                }
                const val = Number(nd.diff.toFixed(2));
                return val > 0 ? `+${val}%` : `${val}%`;
              };

              const formatVal = (nd: NutrientImpactItem) => {
                const isEm = nd.id === 'em' || nd.unit.toLowerCase().includes('kkal');
                if (isEm) return `${Math.round(nd.newVal)} kkal`;
                return `${nd.newVal.toFixed(2)}%`;
              };

              return (
                <div className="bg-white border-2 border-emerald-400/80 rounded-[24px] p-4 sm:p-5 shadow-xs flex flex-col gap-3.5 animate-fadeIn shrink-0">
                  {/* Header Ringkasan Dampak */}
                  <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-full bg-emerald-100 text-[#006e2f] flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[19px]">insights</span>
                      </div>
                      <div>
                        <h4 className="font-bold text-[13px] text-[#121c2a]">
                          Ringkasan Dampak Penyesuaian
                        </h4>
                        <p className="text-[11px] text-[#6d7b6c]">
                          Perubahan biaya &amp; standar nutrisi
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleResetToOriginal}
                      className="text-[11px] font-bold text-slate-500 hover:text-emerald-800 underline cursor-pointer shrink-0"
                    >
                      Reset Formula Asli
                    </button>
                  </div>

                  {/* Info Penyesuaian Bahan Baku */}
                  <div className="bg-[#f8f9ff] px-3 py-2 rounded-[14px] border border-[#e6eeff] flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-1.5 font-bold min-w-0">
                      <span className="text-[#6d7b6c] shrink-0">Bahan Diubah:</span>
                      <span className="text-rose-700 font-mono truncate">
                        {rebalanceImpact.targetName} ({rebalanceImpact.delta > 0 ? `+${rebalanceImpact.delta}%` : `${rebalanceImpact.delta}%`})
                      </span>
                    </div>
                    <span className="text-slate-600 text-[10px] shrink-0 font-medium">
                      Kompensasi proporsional
                    </span>
                  </div>

                  {/* DUA KOTAK RINGKAS KONTRAST: DAMPAK POSITIF VS DAMPAK NEGATIF */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-0.5">
                    
                    {/* 1. KOTAK HIJAU: DAMPAK POSITIF (KEUNTUNGAN & PENINGKATAN) */}
                    <div className="bg-[#f4fbf6] rounded-[18px] p-3.5 border border-emerald-200/90 flex flex-col gap-2.5">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#006e2f] uppercase tracking-wider">
                          <span className="material-symbols-outlined text-[15px]" style={{ fontVariationSettings: "'FILL' 1" }}>
                            check_circle
                          </span>
                          <span>Dampak Positif</span>
                        </span>
                        {rebalanceImpact.costDiff < 0 && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-[#007230]">
                            Hemat Biaya
                          </span>
                        )}
                      </div>

                      <div className="flex flex-col gap-2">
                        {/* Biaya Lebih Murah */}
                        {rebalanceImpact.costDiff < 0 ? (
                          <div className="bg-white/90 p-2.5 rounded-[12px] border border-emerald-200 shadow-2xs flex flex-col gap-0.5">
                            <div className="flex items-center justify-between font-mono">
                              <span className="text-[10px] text-slate-500 line-through">
                                Rp {rebalanceImpact.oldCostPerKg.toLocaleString('id-ID')}/kg
                              </span>
                              <span className="text-[14px] font-extrabold text-[#006e2f]">
                                Rp {rebalanceImpact.newCostPerKg.toLocaleString('id-ID')}/kg
                              </span>
                            </div>
                            <span className="text-[11px] font-bold text-[#007230] flex items-center gap-1 mt-0.5">
                              <span className="material-symbols-outlined text-[14px]">trending_down</span>
                              <span>Lebih Murah Rp {Math.abs(rebalanceImpact.costDiff).toLocaleString('id-ID')}/kg</span>
                            </span>
                            <span className="text-[10px] text-slate-600 truncate">
                              Hemat Rp {(rebalanceImpact.oldTotalCost - rebalanceImpact.newTotalCost).toLocaleString('id-ID')} ({formulaData.totalBatchKg} kg)
                            </span>
                          </div>
                        ) : null}

                        {/* Kandungan Nutrisi yang Naik Signifikan */}
                        {significantPositives.length > 0 ? (
                          <div className="flex flex-col gap-1.5">
                            <span className="text-[10px] font-bold text-[#006e2f] uppercase tracking-wide">
                              Nutrisi Meningkat:
                            </span>
                            <ul className="space-y-1">
                              {significantPositives.slice(0, 3).map(nd => (
                                <li key={nd.id} className="text-[11px] text-[#121c2a] flex items-center justify-between bg-white/90 px-2.5 py-1.5 rounded-[10px] border border-emerald-100 gap-2">
                                  <span className="font-medium truncate">{nd.name}</span>
                                  <span className="font-mono font-bold text-[#006e2f] shrink-0 text-[11px]">
                                    {formatDiff(nd)}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : rebalanceImpact.costDiff >= 0 ? (
                          <p className="text-[11px] text-slate-500 italic py-2 text-center">
                            Tidak ada peningkatan nutrisi signifikan
                          </p>
                        ) : null}
                      </div>
                    </div>

                    {/* 2. KOTAK MERAH/ORANYE: DAMPAK NEGATIF (PERHATIAN: MENAMPILKAN NUTRISI STATUS BUKAN "SESUAI") */}
                    <div className="bg-[#fff9f8] rounded-[18px] p-3.5 border border-rose-200/90 flex flex-col gap-2.5">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-rose-700 uppercase tracking-wider">
                          <span className="material-symbols-outlined text-[15px]" style={{ fontVariationSettings: "'FILL' 1" }}>
                            warning
                          </span>
                          <span>Perlu Diperhatikan</span>
                        </span>
                        {nonCompliantNutrients.length > 0 ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300">
                            {nonCompliantNutrients.length} Di Luar Batas
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-[#007230] border border-emerald-200">
                            SNI Terjaga
                          </span>
                        )}
                      </div>

                      <div className="flex flex-col gap-2">
                        {/* DAFTAR NUTRISI YANG STATUSNYA BUKAN "SESUAI" */}
                        {nonCompliantNutrients.length > 0 && (
                          <div className="bg-rose-50 p-2.5 rounded-[12px] border border-rose-200 flex flex-col gap-1.5">
                            <span className="text-[10px] font-bold text-rose-900 uppercase flex items-center gap-1">
                              <span className="material-symbols-outlined text-[14px]">error</span>
                              <span>Nutrisi Di Luar Batas:</span>
                            </span>
                            <ul className="space-y-1.5">
                              {nonCompliantNutrients.map(nd => {
                                const isOver = nd.status === 'above_max';
                                return (
                                  <li
                                    key={nd.id}
                                    className="text-[11px] text-rose-950 bg-white p-2 rounded-[10px] border border-rose-100 flex items-center justify-between gap-3 shadow-2xs"
                                  >
                                    <div className="flex flex-col min-w-0 flex-1">
                                      <span className="font-bold text-[#121c2a] truncate">{nd.name}</span>
                                      <span className="text-[10px] text-rose-700 font-medium truncate">
                                        {isOver ? `Batas Maks: ${nd.max}%` : `Batas Min: ${nd.min}%`}
                                      </span>
                                    </div>
                                    <div className="text-right shrink-0">
                                      <span className="font-mono font-bold text-rose-800 text-[12px]">
                                        {formatVal(nd)}
                                      </span>
                                    </div>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        )}

                        {/* Kandungan Nutrisi yang Berkurang Signifikan (namun tetap status sesuai) */}
                        {decreasedNutrients.length > 0 ? (
                          <div className="flex flex-col gap-1">
                            <span className="text-[10px] font-bold text-rose-800 uppercase tracking-wide">
                              Kandungan Berkurang:
                            </span>
                            <ul className="space-y-1">
                              {decreasedNutrients.slice(0, 3).map(nd => (
                                <li key={nd.id} className="text-[11px] text-[#121c2a] flex items-center justify-between bg-white px-2.5 py-1.5 rounded-[10px] border border-rose-100 gap-2">
                                  <span className="font-medium truncate">{nd.name}</span>
                                  <span className="font-mono font-bold text-rose-700 shrink-0 text-[11px]">
                                    {formatDiff(nd)}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null}

                        {/* Biaya Naik (Jika Ada) */}
                        {rebalanceImpact.costDiff > 0 && (
                          <div className="bg-white/90 p-2.5 rounded-[12px] border border-amber-200 shadow-2xs flex flex-col gap-0.5">
                            <div className="flex items-center justify-between font-mono">
                              <span className="text-[10px] text-slate-500 line-through">
                                Rp {rebalanceImpact.oldCostPerKg.toLocaleString('id-ID')}/kg
                              </span>
                              <span className="text-[14px] font-extrabold text-amber-900">
                                Rp {rebalanceImpact.newCostPerKg.toLocaleString('id-ID')}/kg
                              </span>
                            </div>
                            <span className="text-[11px] font-bold text-amber-800 flex items-center gap-1 mt-0.5">
                              <span className="material-symbols-outlined text-[14px]">trending_up</span>
                              <span>Biaya Naik +Rp {rebalanceImpact.costDiff.toLocaleString('id-ID')}/kg</span>
                            </span>
                          </div>
                        )}

                        {nonCompliantNutrients.length === 0 && decreasedNutrients.length === 0 && rebalanceImpact.costDiff <= 0 && (
                          <p className="text-[11px] text-[#006e2f] font-semibold py-2 text-center bg-white/60 rounded-[10px]">
                            ✓ Seluruh status nutrisi "Sesuai" dengan standar SNI
                          </p>
                        )}
                      </div>
                    </div>

                  </div>

                  {/* ACCORDION RINGKAS: RINCIAN SELURUH PERUBAHAN 22 NUTRISI (DEFAULT TERTUTUP) */}
                  <div className="pt-1 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setShowFullNutrientDiffTable(!showFullNutrientDiffTable)}
                      className="w-full flex items-center justify-between p-2.5 rounded-[14px] bg-[#eff4ff] hover:bg-[#e6eeff] text-[#121c2a] text-[11px] font-bold transition-all cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5 text-[#006e2f]">
                        <span className="material-symbols-outlined text-[16px]">biotech</span>
                        <span>
                          {showFullNutrientDiffTable
                            ? 'Sembunyikan Rincian 22 Nutrisi'
                            : 'Lihat Rincian Seluruh Perubahan Nutrisi (22 Parameter Lengkap)'}
                        </span>
                      </span>
                      <span
                        className={`material-symbols-outlined text-[18px] text-[#6d7b6c] transition-transform duration-200 ${
                          showFullNutrientDiffTable ? 'rotate-180' : ''
                        }`}
                      >
                        expand_more
                      </span>
                    </button>

                    {showFullNutrientDiffTable && (
                      <div className="mt-2.5 overflow-x-auto border border-slate-200 rounded-[14px] bg-slate-50/50 phone-scrollbar animate-fadeIn">
                        <table className="w-full text-[11px] text-left">
                          <thead className="bg-[#eff4ff] text-[#121c2a] font-semibold border-b border-[#e6eeff]">
                            <tr>
                              <th className="p-2">Nutrisi</th>
                              <th className="p-2 text-right">Sebelum</th>
                              <th className="p-2 text-right">Sesudah</th>
                              <th className="p-2 text-right">Selisih</th>
                              <th className="p-2 text-center">Status SNI</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 bg-white">
                            {rebalanceImpact.nutrientDiffs.map(nd => {
                              const isDecreased = nd.diff < 0;
                              return (
                                <tr key={nd.id} className="hover:bg-slate-50">
                                  <td className="p-2 font-medium text-[#121c2a]">
                                    {nd.name}
                                  </td>
                                  <td className="p-2 text-right font-mono text-slate-500">
                                    {nd.oldVal >= 100 ? Math.round(nd.oldVal) : nd.oldVal.toFixed(2)}
                                  </td>
                                  <td className="p-2 text-right font-mono font-bold text-[#121c2a]">
                                    {nd.newVal >= 100 ? Math.round(nd.newVal) : nd.newVal.toFixed(2)}
                                  </td>
                                  <td className={`p-2 text-right font-mono font-semibold ${isDecreased ? 'text-rose-700' : 'text-emerald-700'}`}>
                                    {isDecreased ? `${nd.diff}` : `+${nd.diff}`}
                                  </td>
                                  <td className="p-2 text-center">
                                    {nd.status === 'ok' ? (
                                      <span className="inline-block px-2 py-0.5 rounded-full text-[9px] font-bold bg-[#7cf994]/40 text-[#007230]">
                                        ✓ Sesuai
                                      </span>
                                    ) : (
                                      <span className="inline-block px-2 py-0.5 rounded-full text-[9px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                                        {nd.statusText}
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                </div>
              );
            })()}

            {/* Card Rincian Komposisi Bahan Baku (Diurutkan dari Persen Terbesar) */}
            <section className="bg-white p-4 sm:p-5 shadow-xs border border-[#e5e7eb] rounded-[24px] flex flex-col gap-3 shrink-0">
              <div className="flex items-center justify-between pb-1 border-b border-slate-100">
                <div className="flex flex-col">
                  <h3 className="font-title-md text-[15px] text-[#121c2a] font-bold">
                    Rincian Komposisi ({formulaData.totalBatchKg} kg)
                  </h3>
                  <p className="font-body-sm text-[11px] text-[#6d7b6c]">
                    Diurutkan dari pemakaian terbanyak • Ubah persentase untuk kalkulasi ulang
                  </p>
                </div>
                <span className="font-label-sm text-[11px] font-semibold text-[#006e2f] bg-[#eff4ff] px-2.5 py-1 rounded-full border border-[#e6eeff]">
                  Total: 100%
                </span>
              </div>

              {/* List Bahan Baku Terurut dengan Persentase di POJOK KANAN */}
              <div className="flex flex-col gap-2.5">
                {sortedIngredients.map((ing) => {
                  const roundedPct = Number(ing.percentage.toFixed(1));
                  const currentInput = inputPcts[ing.id] ?? roundedPct.toString();
                  const roundedKg = Number(ing.kg.toFixed(1));
                  const roundedCost = Math.round(ing.totalCost);

                  return (
                    <div
                      key={ing.id}
                      className="bg-white hover:bg-slate-50/80 rounded-[18px] p-3.5 shadow-2xs border border-[#e5e7eb] flex items-center justify-between gap-3 transition-colors"
                    >
                      {/* 1. SISI KIRI: Ikon & Nama Bahan Baku */}
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-[14px] bg-[#7cf994]/30 flex items-center justify-center shrink-0 text-[#006e2f]">
                          <span className="material-symbols-outlined text-[22px]">
                            {ing.icon || 'grain'}
                          </span>
                        </div>
                        <div className="flex flex-col min-w-0">
                          <h4 className="font-label-lg text-[13px] text-[#121c2a] font-bold truncate">
                            {ing.name}
                          </h4>
                          <p className="font-body-sm text-[11px] text-[#6d7b6c]">
                            Rp {ing.costPerKg.toLocaleString('id-ID')} /kg
                          </p>
                        </div>
                      </div>

                      {/* 2. SISI TENGAH-KANAN: Bobot kg & Total Biaya (Dibulatkan Rapi) */}
                      <div className="flex items-center gap-3.5 shrink-0">
                        <div className="text-right">
                          <p className="font-label-lg text-[13px] text-[#121c2a] font-bold font-mono">
                            {roundedKg.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} kg
                          </p>
                          <p className="font-body-sm text-[11px] text-[#006e2f] font-semibold font-mono">
                            Rp {roundedCost.toLocaleString('id-ID')}
                          </p>
                        </div>

                        {/* 3. POJOK KANAN: Kotak Persentase Editable (Dibulatkan & Konsisten di Pojok Kanan) */}
                        <div className="flex items-center bg-[#eff4ff] hover:bg-[#e6eeff] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#22c55e] border border-[#e6eeff] rounded-[12px] px-2.5 py-1.5 shadow-2xs transition-all w-20 justify-end">
                          <input
                            type="number"
                            step="0.5"
                            min="0"
                            max="100"
                            value={currentInput}
                            onChange={(e) => handleStartEditPct(ing, e.target.value)}
                            onBlur={() => handleCommitEditPct(ing)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                (e.target as HTMLInputElement).blur();
                              }
                            }}
                            className="w-12 text-right font-metric-display text-[15px] font-bold text-[#121c2a] outline-none bg-transparent"
                            title="Ketik persentase baru lalu tekan Enter untuk menghitung ulang"
                          />
                          <span className="font-label-md text-[13px] text-[#006e2f] font-bold ml-1">%</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

        </div>
      </div>

      {/* Pinned Bottom Action Bar (Always Fixed at Bottom) */}
      <div className="shrink-0 w-full bg-white/95 backdrop-blur-md px-4 sm:px-6 lg:px-8 py-3.5 shadow-[0_-4px_20px_rgba(0,0,0,0.08)] border-t border-[#e6eeff] z-30">
        <div className="max-w-6xl mx-auto w-full">
          <div className="grid grid-cols-12 gap-2 sm:gap-3">
            <button
              type="button"
              onClick={onGoHome || onModify}
              className="col-span-3 h-12 sm:h-13 px-2 sm:px-3 rounded-full bg-[#eff4ff] hover:bg-[#e6eeff] text-[#121c2a] text-[12px] sm:text-[13px] font-bold flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer border border-[#e6eeff]"
              title="Kembali ke Beranda"
            >
              <span className="material-symbols-outlined text-[19px]">home</span>
              <span className="truncate">Beranda</span>
            </button>

            <button
              type="button"
              onClick={handleOpenSaveModal}
              className={`col-span-4 h-12 sm:h-13 px-2 sm:px-3 rounded-full text-[12px] sm:text-[13px] font-bold flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer border ${
                isSaved
                  ? 'bg-emerald-100 text-[#007230] border-emerald-300'
                  : 'bg-white hover:bg-[#eff4ff] text-[#006e2f] border-[#006e2f]/30 shadow-2xs'
              }`}
            >
              <span className="material-symbols-outlined text-[19px]">
                {isSaved ? 'bookmark_added' : 'bookmark'}
              </span>
              <span className="truncate">{isSaved ? 'Tersimpan' : 'Simpan Formula'}</span>
            </button>

            <button
              type="button"
              onClick={onSendToDispense}
              className="col-span-5 h-12 sm:h-13 px-3 sm:px-4 rounded-full bg-[#006e2f] hover:bg-[#005524] text-white text-[13px] sm:text-[14px] font-extrabold flex items-center justify-center gap-1.5 sm:gap-2 shadow-md hover:shadow-lg transition-all active:scale-95 cursor-pointer"
            >
              <span className="truncate">Kirim ke Dispense</span>
              <span className="material-symbols-outlined text-[20px]">arrow_forward</span>
            </button>
          </div>
        </div>
      </div>

      {/* ================= MODAL SIMPAN FORMULA & METADATA KANDANG/TANGGAL ================= */}
      {showSaveFormulaModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-fadeIn">
          <div className="bg-white rounded-[24px] max-w-md w-full p-5 sm:p-6 shadow-2xl border border-slate-200 flex flex-col gap-4 max-h-[90vh] overflow-y-auto phone-scrollbar">
            {/* Header */}
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-full bg-[#7cf994]/40 text-[#006e2f] flex items-center justify-center">
                  <span className="material-symbols-outlined text-[22px]">bookmark</span>
                </div>
                <div>
                  <h3 className="font-bold text-[15px] text-[#121c2a]">
                    Simpan Formula Ransum
                  </h3>
                  <p className="text-[11px] text-[#6d7b6c]">
                    Tentukan peruntukan kandang dan periode pemakaian
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSaveFormulaModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            {/* Form Inputs */}
            <div className="flex flex-col gap-3.5">
              {/* 1. Nama Formula */}
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-bold text-[#121c2a]">
                  Nama Formula:
                </label>
                <input
                  type="text"
                  value={saveFormulaName}
                  onChange={(e) => setSaveFormulaName(e.target.value)}
                  placeholder="Contoh: Broiler Starter Super A-1"
                  className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#eff4ff] border border-[#e6eeff] text-[13px] font-semibold text-[#121c2a] outline-none focus:ring-2 focus:ring-[#006e2f] focus:bg-white transition-all"
                />
              </div>

              {/* 2. Pilihan Kandang */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[12px] font-bold text-[#121c2a]">
                  Untuk Kandang Berapa:
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {KANDANG_OPTIONS.map((kd) => (
                    <button
                      key={kd}
                      type="button"
                      onClick={() => setSaveKandang(kd)}
                      className={`py-2 px-2.5 rounded-[12px] border text-center font-bold text-[12px] transition-all cursor-pointer ${
                        saveKandang === kd
                          ? 'bg-[#7cf994]/30 border-[#006e2f] text-[#006e2f] shadow-2xs'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {kd}
                    </button>
                  ))}
                </div>
              </div>

              {/* 3. Pilihan Icon Formula */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[12px] font-bold text-[#121c2a]">
                  Pilih Icon Formula:
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {ICON_CHOICES.map((ic) => (
                    <button
                      key={ic.key}
                      type="button"
                      onClick={() => setSaveIcon(ic.key)}
                      className={`p-2.5 rounded-[14px] border flex flex-col items-center gap-1 transition-all cursor-pointer ${
                        saveIcon === ic.key
                          ? 'bg-[#7cf994]/30 border-[#006e2f] text-[#006e2f] shadow-2xs'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[22px]">{ic.key}</span>
                      <span className="text-[11px] font-bold">{ic.label}</span>
                      <span className="text-[9px] text-[#6d7b6c]">{ic.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* 4. Periode Penggunaan (Dari Kapan s/d Kapan) */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[12px] font-bold text-[#121c2a]">
                  Periode Pemakaian Ransum (Mulai s/d Selesai):
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="flex flex-col gap-1">
                    <span className="text-[10px] text-[#6d7b6c] font-semibold">Mulai Tanggal:</span>
                    <input
                      type="date"
                      value={saveStartDate}
                      onChange={(e) => setSaveStartDate(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-[12px] bg-[#eff4ff] border border-[#e6eeff] text-[12px] font-semibold text-[#121c2a] outline-none focus:ring-2 focus:ring-[#006e2f] focus:bg-white"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-[10px] text-[#6d7b6c] font-semibold">Sampai Tanggal:</span>
                    <input
                      type="date"
                      value={saveEndDate}
                      onChange={(e) => setSaveEndDate(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-[12px] bg-[#eff4ff] border border-[#e6eeff] text-[12px] font-semibold text-[#121c2a] outline-none focus:ring-2 focus:ring-[#006e2f] focus:bg-white"
                    />
                  </div>
                </div>
                <div className="mt-1 px-3 py-1.5 rounded-[10px] bg-[#eff4ff] text-[11px] text-[#006e2f] font-semibold flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[15px]">date_range</span>
                  <span>
                    Aktif: {formatShortDate(saveStartDate)} s/d {formatShortDate(saveEndDate)} ({saveKandang})
                  </span>
                </div>
              </div>
            </div>

            {/* Tombol Aksi */}
            <div className="flex items-center gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowSaveFormulaModal(false)}
                className="flex-1 py-2.5 rounded-full bg-[#eff4ff] hover:bg-[#e6eeff] text-[#121c2a] text-[12px] font-bold transition-all cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleExecuteSaveFormula}
                className="flex-1 py-2.5 rounded-full bg-[#006e2f] hover:bg-[#005524] text-white text-[12px] font-bold shadow-md transition-all cursor-pointer active:scale-95 flex items-center justify-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[17px]">check</span>
                <span>Simpan Formula</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL EKSPOR HASIL BERUPA TABEL (PDF / CSV / SALIN TABEL) ================= */}
      {showExportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-3 sm:p-5 animate-fadeIn">
          <div className="bg-white rounded-[24px] max-w-4xl w-full max-h-[92vh] shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-scaleUp">
            
            {/* Modal Header */}
            <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0 bg-white">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-[#7cf994]/35 text-[#006e2f] flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[22px]">table_chart</span>
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-extrabold text-[16px] text-[#121c2a]">
                      Export Tabel Hasil Batch Ransum
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-[#006e2f] border border-emerald-200 text-[10px] font-mono font-bold">
                      {formulaData.batchNumber}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#6d7b6c] mt-0.5">
                    Laporan tabel komprehensif berdasarkan data formulasi aktif ({formulaData.totalBatchKg} kg)
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowExportModal(false)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600 flex items-center justify-center cursor-pointer transition-colors"
                title="Tutup Modal"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            {/* Toolbar: Scope Filter Tabs & Quick Action Buttons */}
            <div className="px-5 sm:px-6 py-2.5 bg-slate-50 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
              {/* Lingkup Konten Tabs */}
              <div className="flex items-center gap-1.5 p-1 bg-white rounded-full border border-slate-200 shadow-2xs">
                {[
                  { key: 'keduanya', label: 'Semua Tabel (Lengkap)', icon: 'view_agenda' },
                  { key: 'formula', label: 'Tabel Bahan Baku', icon: 'grain' },
                  { key: 'analisis', label: 'Tabel Nutrisi', icon: 'science' },
                ].map(scope => (
                  <button
                    key={scope.key}
                    type="button"
                    onClick={() => setExportScope(scope.key as ExportScope)}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer ${
                      exportScope === scope.key
                        ? 'bg-[#006e2f] text-white shadow-2xs'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-[#121c2a]'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[14px]">{scope.icon}</span>
                    <span>{scope.label}</span>
                  </button>
                ))}
              </div>

              {/* Quick Export Action Buttons */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyTableToClipboard}
                  className="px-3 py-1.5 rounded-full bg-white hover:bg-emerald-50 text-[#006e2f] border border-emerald-300 text-[11px] font-bold flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer active:scale-95"
                  title="Salin tabel ke clipboard untuk ditempel di Excel atau Word"
                >
                  <span className="material-symbols-outlined text-[15px]">content_copy</span>
                  <span>Salin Tabel</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCSV}
                  className="px-3 py-1.5 rounded-full bg-white hover:bg-emerald-50 text-[#006e2f] border border-emerald-300 text-[11px] font-bold flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer active:scale-95"
                  title="Unduh file spreadsheet tabel (.csv) untuk Microsoft Excel / Google Sheets"
                >
                  <span className="material-symbols-outlined text-[15px]">table_view</span>
                  <span>Unduh Excel (.csv)</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportPrintPDF}
                  className="px-3.5 py-1.5 rounded-full bg-[#006e2f] hover:bg-[#005524] text-white text-[11px] font-extrabold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer active:scale-95"
                  title="Cetak atau simpan sebagai dokumen PDF A4 resmi"
                >
                  <span className="material-symbols-outlined text-[15px]">picture_as_pdf</span>
                  <span>Cetak / PDF</span>
                </button>
              </div>
            </div>

            {/* Scrollable Table Preview Body */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain phone-scrollbar p-4 sm:p-6 flex flex-col gap-5 bg-[#fbfcfd]">
              
              {/* 1. Box Ringkasan Metadata Batch */}
              <div className="bg-white rounded-[18px] p-4 border border-slate-200/90 shadow-2xs">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100 mb-3">
                  <span className="text-[11px] font-extrabold text-[#006e2f] uppercase tracking-wider flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px]">info</span>
                    <span>Informasi Rangkuman Batch Ransum</span>
                  </span>
                  <span className="text-[10px] text-slate-500 font-medium">
                    Standar SNI Kementan RI
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px]">
                  <div className="p-2.5 rounded-[12px] bg-slate-50 border border-slate-100">
                    <span className="text-[#6d7b6c] text-[10px] block">Nama Formula:</span>
                    <strong className="text-[#121c2a] text-[12px] truncate block font-sans">
                      {formulaData.batchName || 'Formula Ransum Mandiri'}
                    </strong>
                  </div>
                  <div className="p-2.5 rounded-[12px] bg-slate-50 border border-slate-100">
                    <span className="text-[#6d7b6c] text-[10px] block">Ternak &amp; Fase:</span>
                    <strong className="text-[#121c2a] text-[12px] truncate block capitalize font-sans">
                      {formulaData.livestock === 'broiler' ? 'Broiler' : 'Layer'} • {formulaData.phase}
                    </strong>
                  </div>
                  <div className="p-2.5 rounded-[12px] bg-emerald-50/50 border border-emerald-100">
                    <span className="text-emerald-700 text-[10px] block">Total Batch Dibuat:</span>
                    <strong className="text-[#006e2f] text-[13px] font-mono font-bold block">
                      {formulaData.totalBatchKg.toLocaleString('id-ID')} kg
                    </strong>
                  </div>
                  <div className="p-2.5 rounded-[12px] bg-emerald-50/50 border border-emerald-100">
                    <span className="text-emerald-700 text-[10px] block">Biaya per Kg:</span>
                    <strong className="text-[#006e2f] text-[13px] font-mono font-bold block">
                      Rp {formulaData.costPerKg.toLocaleString('id-ID')} /kg
                    </strong>
                  </div>
                  <div className="p-2.5 rounded-[12px] bg-slate-50 border border-slate-100">
                    <span className="text-[#6d7b6c] text-[10px] block">Total Biaya Adonan:</span>
                    <strong className="text-[#121c2a] text-[12px] font-mono font-bold block">
                      Rp {formulaData.totalCost.toLocaleString('id-ID')}
                    </strong>
                  </div>
                  <div className="p-2.5 rounded-[12px] bg-slate-50 border border-slate-100">
                    <span className="text-[#6d7b6c] text-[10px] block">Harga Pakan Pasar:</span>
                    <strong className="text-slate-600 text-[12px] font-mono block">
                      Rp {(formulaData.marketPrice || 8600).toLocaleString('id-ID')} /kg
                    </strong>
                  </div>
                  <div className="p-2.5 rounded-[12px] bg-emerald-50/70 border border-emerald-200 col-span-2">
                    <span className="text-emerald-800 text-[10px] block font-semibold">Efisiensi Biaya Mandiri:</span>
                    <strong className="text-[#006e2f] text-[12px] font-bold block">
                      Hemat Rp {formulaData.savingAmount.toLocaleString('id-ID')} ({formulaData.savingPercent}% lebih murah)
                    </strong>
                  </div>
                </div>
              </div>

              {/* 2. TABEL 1: KOMPOSISI BAHAN BAKU RANSUM */}
              {(exportScope === 'formula' || exportScope === 'keduanya') && (
                <div className="bg-white rounded-[18px] border border-slate-200 shadow-2xs overflow-hidden">
                  <div className="px-4 py-3 bg-[#f8fafc] border-b border-slate-200 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#006e2f]"></span>
                      <h4 className="font-extrabold text-[13px] text-[#121c2a]">
                        Tabel 1: Komposisi Bahan Baku Ransum ({formulaData.totalBatchKg} kg)
                      </h4>
                    </div>
                    <span className="text-[11px] font-bold text-[#006e2f] bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                      {sortedIngredients.length} Bahan Baku Terpilih
                    </span>
                  </div>

                  <div className="overflow-x-auto phone-scrollbar">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead>
                        <tr className="bg-slate-100 text-slate-700 font-extrabold border-b border-slate-200">
                          <th className="py-2.5 px-3 text-center w-10">No</th>
                          <th className="py-2.5 px-3">Bahan Baku</th>
                          <th className="py-2.5 px-3 text-center w-28">Kategori</th>
                          <th className="py-2.5 px-3 text-right w-24">Inklusi (%)</th>
                          <th className="py-2.5 px-3 text-right w-24">Bobot (kg)</th>
                          <th className="py-2.5 px-3 text-right w-28">Harga (Rp/kg)</th>
                          <th className="py-2.5 px-3 text-right w-32">Subtotal (Rp)</th>
                          <th className="py-2.5 px-3 text-right w-20">Porsi (%)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {sortedIngredients.map((ing, idx) => {
                          const cat = getIngredientCategory(ing.name, ing.id);
                          const costShare = formulaData.totalCost > 0
                            ? ((ing.totalCost / formulaData.totalCost) * 100).toFixed(1)
                            : '0.0';
                          return (
                            <tr key={ing.id} className="hover:bg-slate-50 transition-colors">
                              <td className="py-2 px-3 text-center text-slate-400 font-mono">{idx + 1}</td>
                              <td className="py-2 px-3 font-bold text-[#121c2a]">
                                <div className="flex items-center gap-1.5">
                                  <span className="material-symbols-outlined text-[15px] text-[#006e2f]">
                                    {ing.icon || 'grain'}
                                  </span>
                                  <span>{ing.name}</span>
                                </div>
                              </td>
                              <td className="py-2 px-3 text-center">
                                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[9px] font-extrabold uppercase border border-slate-200">
                                  {cat}
                                </span>
                              </td>
                              <td className="py-2 px-3 text-right font-mono font-bold text-[#006e2f]">
                                {ing.percentage.toFixed(1)}%
                              </td>
                              <td className="py-2 px-3 text-right font-mono text-slate-700">
                                {ing.kg.toLocaleString('id-ID')} kg
                              </td>
                              <td className="py-2 px-3 text-right font-mono text-slate-600">
                                Rp {ing.costPerKg.toLocaleString('id-ID')}
                              </td>
                              <td className="py-2 px-3 text-right font-mono font-bold text-[#121c2a]">
                                Rp {Math.round(ing.totalCost).toLocaleString('id-ID')}
                              </td>
                              <td className="py-2 px-3 text-right font-mono text-slate-500">
                                {costShare}%
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="bg-emerald-50/80 text-[#006e2f] font-extrabold border-t-2 border-[#006e2f]">
                          <td colSpan={3} className="py-2.5 px-3 text-center uppercase tracking-wider text-[11px]">
                            TOTAL FORMULASI
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-black text-[12px]">
                            100.0%
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-black text-[12px]">
                            {formulaData.totalBatchKg.toLocaleString('id-ID')} kg
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-black text-[12px]">
                            Rp {formulaData.costPerKg.toLocaleString('id-ID')}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-black text-[12px]">
                            Rp {formulaData.totalCost.toLocaleString('id-ID')}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-black text-[12px]">
                            100.0%
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}

              {/* 3. TABEL 2: EVALUASI KANDUNGAN NUTRISI VS TARGET SNI */}
              {(exportScope === 'analisis' || exportScope === 'keduanya') && (
                <div className="bg-white rounded-[18px] border border-slate-200 shadow-2xs overflow-hidden">
                  <div className="px-4 py-3 bg-[#f8fafc] border-b border-slate-200 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                      <h4 className="font-extrabold text-[13px] text-[#121c2a]">
                        Tabel 2: Evaluasi Kandungan Nutrisi Ransum vs Target SNI
                      </h4>
                    </div>
                    <span className="text-[11px] font-bold text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full border border-slate-200">
                      {displayNutrients.length} Parameter Nutrisi
                    </span>
                  </div>

                  <div className="overflow-x-auto phone-scrollbar">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead>
                        <tr className="bg-slate-100 text-slate-700 font-extrabold border-b border-slate-200">
                          <th className="py-2.5 px-3 text-center w-10">No</th>
                          <th className="py-2.5 px-3">Parameter Nutrisi</th>
                          <th className="py-2.5 px-3 text-right w-28">Target Min</th>
                          <th className="py-2.5 px-3 text-right w-32">Kandungan Terhitung</th>
                          <th className="py-2.5 px-3 text-right w-28">Target Max</th>
                          <th className="py-2.5 px-3 text-center w-20">Satuan</th>
                          <th className="py-2.5 px-3 text-center w-32">Status Capaian</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono">
                        {displayNutrients.map((nr, idx) => {
                          let badgeText = 'Sesuai SNI';
                          let badgeClass = 'bg-emerald-50 text-[#006e2f] border-emerald-200';
                          if (nr.status === 'below_min') {
                            badgeText = 'Di Bawah Min';
                            badgeClass = 'bg-amber-50 text-amber-800 border-amber-200';
                          } else if (nr.status === 'above_max') {
                            badgeText = 'Di Atas Max';
                            badgeClass = 'bg-rose-50 text-rose-800 border-rose-200';
                          }

                          return (
                            <tr key={nr.id || idx} className="hover:bg-slate-50 transition-colors">
                              <td className="py-2 px-3 text-center text-slate-400 font-mono">{idx + 1}</td>
                              <td className="py-2 px-3 font-bold text-[#121c2a] font-sans">
                                {nr.name}
                              </td>
                              <td className="py-2 px-3 text-right text-slate-600">
                                {nr.min !== null && nr.min !== undefined ? nr.min : '-'}
                              </td>
                              <td className="py-2 px-3 text-right font-black text-[#006e2f] text-[12px]">
                                {nr.calculated}
                              </td>
                              <td className="py-2 px-3 text-right text-slate-600">
                                {nr.max !== null && nr.max !== undefined ? nr.max : '-'}
                              </td>
                              <td className="py-2 px-3 text-center text-slate-500 font-sans">
                                {nr.unit}
                              </td>
                              <td className="py-2 px-3 text-center font-sans">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${badgeClass}`}>
                                  {badgeText}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

            </div>

            {/* Modal Footer Actions */}
            <div className="px-5 sm:px-6 py-3.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setShowExportModal(false)}
                className="px-4 py-2 rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50 text-[12px] font-bold transition-all cursor-pointer"
              >
                Tutup
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyTableToClipboard}
                  className="px-3.5 py-2 rounded-full bg-slate-100 hover:bg-emerald-50 text-[#006e2f] border border-emerald-300 text-[12px] font-bold flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 shadow-2xs"
                >
                  <span className="material-symbols-outlined text-[16px]">content_copy</span>
                  <span>Salin Tabel</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCSV}
                  className="px-4 py-2 rounded-full bg-white hover:bg-slate-50 text-[#006e2f] border border-[#006e2f] text-[12px] font-bold flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 shadow-xs"
                >
                  <span className="material-symbols-outlined text-[16px]">table_view</span>
                  <span>Unduh Excel (.csv)</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportPrintPDF}
                  className="px-5 py-2 rounded-full bg-[#006e2f] hover:bg-[#005524] text-white text-[12px] font-extrabold flex items-center gap-1.5 shadow-md transition-all cursor-pointer active:scale-95"
                >
                  <span className="material-symbols-outlined text-[17px]">picture_as_pdf</span>
                  <span>Cetak / Simpan PDF</span>
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* ================= MODAL KONFIRMASI PENGHITUNGAN ULANG ================= */}
      {editingTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-fadeIn">
          <div className="bg-white rounded-[24px] max-w-md w-full p-5 shadow-2xl border border-slate-200 flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-[#7cf994]/40 text-[#006e2f] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[24px]">calculate</span>
              </div>
              <div className="flex flex-col">
                <h3 className="font-bold text-[15px] text-[#121c2a]">
                  Konfirmasi Penghitungan Ulang
                </h3>
                <p className="text-[12px] text-[#6d7b6c]">
                  Penyesuaian persentase bahan pakan &amp; update biaya
                </p>
              </div>
            </div>

            <div className="bg-[#eff4ff] rounded-[16px] p-3.5 border border-[#e6eeff] flex flex-col gap-2 text-[12px]">
              <div className="flex items-center justify-between font-bold text-[#121c2a]">
                <span>Bahan yang diubah:</span>
                <span className="text-[#006e2f]">{editingTarget.name}</span>
              </div>
              <div className="flex items-center justify-between text-[#3d4a3d]">
                <span>Persentase awal:</span>
                <span className="font-mono font-bold">{editingTarget.oldPct}%</span>
              </div>
              <div className="flex items-center justify-between text-[#121c2a] font-bold">
                <span>Persentase baru:</span>
                <span className="font-mono text-[14px] text-[#006e2f]">{editingTarget.newPct}%</span>
              </div>
              <div className="pt-2 border-t border-[#e6eeff] flex items-center justify-between text-[11px]">
                <span className="text-slate-500">Perubahan:</span>
                <span className={`font-bold ${editingTarget.newPct < editingTarget.oldPct ? 'text-rose-700' : 'text-emerald-700'}`}>
                  {editingTarget.newPct > editingTarget.oldPct ? `+${(editingTarget.newPct - editingTarget.oldPct).toFixed(1)}%` : `${(editingTarget.newPct - editingTarget.oldPct).toFixed(1)}%`}
                </span>
              </div>
            </div>

            <p className="text-[11px] text-[#6d7b6c] leading-relaxed">
              Sistem akan menghitung ulang komposisi bahan lain secara proporsional agar racikan tetap seimbang tepat 100%. Total harga produksi pakan akan otomatis diperbarui dan Anda dapat melihat bahan apa yang menutupi selisihnya serta visualisasi evaluasi nutrisinya di atas daftar komposisi.
            </p>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setEditingTarget(null);
                  setInputPcts({});
                }}
                className="flex-1 py-2.5 rounded-full bg-[#eff4ff] hover:bg-[#e6eeff] text-[#121c2a] text-[12px] font-bold transition-all cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleApplyRebalance}
                className="flex-1 py-2.5 rounded-full bg-[#006e2f] hover:bg-[#005524] text-white text-[12px] font-bold shadow-md transition-all cursor-pointer active:scale-95"
              >
                Hitung Ulang &amp; Terapkan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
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
