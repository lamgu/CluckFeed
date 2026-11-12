/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Header } from './components/Header';
import { BottomNav, TabKey } from './components/BottomNav';
import { DeviceFrame } from './components/DeviceFrame';
import { NotificationModal } from './components/NotificationModal';
import { BerandaScreen } from './screens/BerandaScreen';
import { WorkflowStep1Ingredients } from './screens/WorkflowStep1Ingredients';
import { WorkflowStep2Nutrients } from './screens/WorkflowStep2Nutrients';
import { WorkflowStep3Targets } from './screens/WorkflowStep3Targets';
import { FormulaResultScreen } from './screens/FormulaResultScreen';
import { DispenseScreen } from './screens/DispenseScreen';
import { PresetNutrisiScreen } from './screens/PresetNutrisiScreen';
import { FormulaTersimpanScreen } from './screens/FormulaTersimpanScreen';
import { RiwayatScreen } from './screens/RiwayatScreen';
import { AsistenAiScreen } from './screens/AsistenAiScreen';
import { ProfilScreen } from './screens/ProfilScreen';
import { LoginScreen } from './screens/LoginScreen';
import { MatrixBahanBakuScreen } from './screens/MatrixBahanBakuScreen';
import { BahanBakuTargetScreen } from './screens/BahanBakuTargetScreen';
import { TambahPresetBahanScreen } from './screens/TambahPresetBahanScreen';
import { WorkflowStep2TargetMatching } from './screens/WorkflowStep2TargetMatching';
import { StokGudangModal } from './screens/StokGudangModal';
import { HardwareCalibrationModal } from './screens/HardwareCalibrationModal';
import { HargaPasarModal } from './screens/HargaPasarModal';

import { AppProvider, useApp } from './context/AppContext';
import { PresetItem, HistoryFormulaItem, Ingredient } from './types';
import { saveMatrixPreset, MatrixPreset, getStoredMatrixPresets } from './data/matrixPresets';
import { useDispenseHistory } from './hooks/useDispenseHistory';
import { useAuth } from './hooks/useAuth';

export type AppView =
  | 'tab'
  | 'workflow-step1'
  | 'workflow-step2'
  | 'workflow-step3'
  | 'workflow-result'
  | 'dispense'
  | 'presets'
  | 'tambah-preset-bahan'
  | 'tambah-preset-target';

// Helper to map pathname to view & tab
function pathToViewTab(pathname: string): { view: AppView; tab: TabKey } {
  const clean = pathname.replace(/\/$/, '') || '/';
  if (clean === '/formula/step-1') return { view: 'workflow-step1', tab: 'beranda' };
  if (clean === '/formula/step-2') return { view: 'workflow-step2', tab: 'beranda' };
  if (clean === '/formula/step-3') return { view: 'workflow-step3', tab: 'beranda' };
  if (clean === '/formula/result') return { view: 'workflow-result', tab: 'beranda' };
  if (clean === '/dispense') return { view: 'dispense', tab: 'beranda' };
  if (clean === '/formula') return { view: 'tab', tab: 'formula' };
  if (clean === '/presets') return { view: 'tab', tab: 'formula' };
  if (clean === '/tambah-preset-bahan') return { view: 'tambah-preset-bahan', tab: 'matrix' };
  if (clean === '/tambah-preset-target') return { view: 'tambah-preset-target', tab: 'matrix' };
  if (clean === '/riwayat') return { view: 'tab', tab: 'riwayat' };
  if (clean === '/asisten-ai') return { view: 'tab', tab: 'asisten-ai' };
  if (clean === '/matrix' || clean === '/bahan-baku-target' || clean === '/target') return { view: 'tab', tab: 'matrix' };
  if (clean === '/profil') return { view: 'tab', tab: 'profil' };
  return { view: 'tab', tab: 'beranda' };
}

// Helper to map view & tab to URL pathname
function viewTabToPath(view: AppView, tab: TabKey): string {
  if (view === 'workflow-step1') return '/formula/step-1';
  if (view === 'workflow-step2') return '/formula/step-2';
  if (view === 'workflow-step3') return '/formula/step-3';
  if (view === 'workflow-result') return '/formula/result';
  if (view === 'dispense') return '/dispense';
  if (view === 'presets' || tab === 'formula') return '/formula';
  if (view === 'tambah-preset-bahan') return '/tambah-preset-bahan';
  if (view === 'tambah-preset-target') return '/tambah-preset-target';
  if (tab === 'riwayat') return '/riwayat';
  if (tab === 'asisten-ai') return '/asisten-ai';
  if (tab === 'matrix') return '/bahan-baku-target';
  if (tab === 'profil') return '/profil';
  return '/';
}

function AppContent() {
  const {
    // Master DB Ingredients (From SQLite)
    ingredients,
    loadingIngs,
    updateIngredient,
    addIngredient,
    removeIngredient,
    resetDefaults,

    // Formulation Session (Isolated from Master DB)
    formulationIngredients,
    customNutrientOverrides,
    toggleFormulationIngredient,
    selectAllFormulationIngredients,
    updateFormulationIngredientPrice,
    toggleFormulationConstraint,
    updateFormulationIngredientConstraint,
    updateFormulationNutrient,
    applyMatrixPreset,
    resetIngredientNutrientsToDefault,
    resetAllNutrientsToDefault,
    isIngredientCustom,

    // Formulation Parameters
    livestock,
    setLivestock,
    ageValue,
    setAgeValue,
    ageUnit,
    setAgeUnit,
    batchKg,
    setBatchKg,
    currentResult,
    resultSource,
    handleCalculate,
    handleSelectPreset,
    handleRepeatFormula,
    handleViewFormulaDetails,
    handleApplyAISubstitution,
    handleUpdateStock,

    // Presets & History
    presets,
    addPreset,
    updatePreset,
    removePreset,
    history,
    addHistory,
    updateHistory,
    removeHistory,
    clearAllHistory,

    // Farm & Sensors
    farmConfig,
    kandang,
    sensor,
    schedule,

    // Market Prices
    marketPrices,
    updateMarketPrices,

    // Modals
    showNotificationModal,
    setShowNotificationModal,
    showStockModal,
    setShowStockModal,
    showCalibrationModal,
    setShowCalibrationModal,
    showMarketPriceModal,
    setShowMarketPriceModal
  } = useApp();

  const {
    dispenseHistory,
    addDispenseLog,
    removeDispenseLog,
    clearAllDispenseHistory
  } = useDispenseHistory();

  const {
    currentUser,
    isAuthenticated,
    sessionExpiresAt,
    users,
    login,
    logout,
    addUser,
    updateUser,
    deleteUser
  } = useAuth();

  // Initial navigation state parsed from window.location.pathname
  const initialNav = pathToViewTab(window.location.pathname);
  const [activeTab, setActiveTab] = useState<TabKey>(initialNav.tab);
  const [currentView, setCurrentView] = useState<AppView>(initialNav.view);
  const [customPresetIngredients, setCustomPresetIngredients] = useState<Ingredient[] | null>(null);
  const [customPresetTargets, setCustomPresetTargets] = useState<any[] | null>(null);
  const [selectedPresetForWorkflow, setSelectedPresetForWorkflow] = useState<MatrixPreset | null>(null);

  // Handler sinkronisasi preset pada tahap pembuatan formula
  const handleSelectPresetInStep1 = useCallback((preset: MatrixPreset | null) => {
    setSelectedPresetForWorkflow(preset);
    if (!preset) {
      setCustomPresetIngredients(null);
      resetDefaults();
      return;
    }

    // 1. Jika preset memiliki customIngredients (dari Preset Mandiri / Custom):
    if (preset.customIngredients && preset.customIngredients.length > 0) {
      const presetIngs = preset.customIngredients.map(ci => ({
        ...ci,
        selected: ci.selected !== undefined ? ci.selected : true
      }));
      setCustomPresetIngredients(presetIngs as Ingredient[]);
    } else {
      setCustomPresetIngredients(null);
      // Default Preset: pastikan semua bahan aktif terpilih
      formulationIngredients.forEach(ing => {
        if (!ing.selected) {
          toggleFormulationIngredient(ing.id);
        }
      });
    }

    if (preset.overrides && Object.keys(preset.overrides).length > 0) {
      applyMatrixPreset(preset.overrides);
    } else {
      resetAllNutrientsToDefault();
    }
  }, [applyMatrixPreset, resetDefaults, resetAllNutrientsToDefault, formulationIngredients, toggleFormulationIngredient]);

  // Bahan baku aktif untuk workflow formulasi: disesuaikan dengan preset yang dipilih (dan bebas duplikasi)
  const activeWorkflowIngredients = useMemo(() => {
    if (selectedPresetForWorkflow && selectedPresetForWorkflow.customIngredients && selectedPresetForWorkflow.customIngredients.length > 0) {
      // Kembalikan persis bahan baku yang ada pada preset tersebut dengan deduplikasi nama ketat
      const seenNames = new Set<string>();
      return selectedPresetForWorkflow.customIngredients
        .filter((ci: any) => {
          const key = (ci.name || '').trim().toLowerCase();
          if (!key || seenNames.has(key)) return false;
          seenNames.add(key);
          return true;
        })
        .map((ci: any, idx: number) => ({
          ...ci,
          id: ci.id || `preset-ing-${idx}`,
          selected: ci.selected !== undefined ? ci.selected : true
        })) as Ingredient[];
    }
    // Jika preset bawaan SNI / default, lakukan deduplikasi nama agar tidak ada duplikat
    const seenNames = new Set<string>();
    return formulationIngredients.filter(i => {
      const key = (i.name || '').trim().toLowerCase();
      if (seenNames.has(key)) return false;
      seenNames.add(key);
      return true;
    });
  }, [selectedPresetForWorkflow, formulationIngredients]);

  // Handler update di Step 1 yang sinkron dengan preset kustom
  const handleStep1ToggleIngredient = useCallback((id: string) => {
    toggleFormulationIngredient(id);
    if (selectedPresetForWorkflow?.customIngredients) {
      setSelectedPresetForWorkflow(prev => {
        if (!prev || !prev.customIngredients) return prev;
        return {
          ...prev,
          customIngredients: prev.customIngredients.map(i =>
            i.id === id ? { ...i, selected: !i.selected } : i
          )
        };
      });
    }
    setCustomPresetIngredients(prev => {
      if (!prev) return prev;
      return prev.map(i => i.id === id ? { ...i, selected: !i.selected } : i);
    });
  }, [toggleFormulationIngredient, selectedPresetForWorkflow]);

  const handleStep1UpdatePrice = useCallback((id: string, price: number) => {
    updateFormulationIngredientPrice(id, price);
    if (selectedPresetForWorkflow?.customIngredients) {
      setSelectedPresetForWorkflow(prev => {
        if (!prev || !prev.customIngredients) return prev;
        return {
          ...prev,
          customIngredients: prev.customIngredients.map(i =>
            i.id === id ? { ...i, currentPrice: price } : i
          )
        };
      });
    }
    setCustomPresetIngredients(prev => {
      if (!prev) return prev;
      return prev.map(i => i.id === id ? { ...i, currentPrice: price } : i);
    });
  }, [updateFormulationIngredientPrice, selectedPresetForWorkflow]);

  const handleStep1UpdateConstraint = useCallback((id: string, min?: number, max?: number) => {
    updateFormulationIngredientConstraint(id, min, max);
    if (selectedPresetForWorkflow?.customIngredients) {
      setSelectedPresetForWorkflow(prev => {
        if (!prev || !prev.customIngredients) return prev;
        return {
          ...prev,
          customIngredients: prev.customIngredients.map(i =>
            i.id === id ? { ...i, minConstraint: min, maxConstraint: max, hasConstraint: true } : i
          )
        };
      });
    }
    setCustomPresetIngredients(prev => {
      if (!prev) return prev;
      return prev.map(i => i.id === id ? { ...i, minConstraint: min, maxConstraint: max, hasConstraint: true } : i);
    });
  }, [updateFormulationIngredientConstraint, selectedPresetForWorkflow]);

  // Smooth scroll to top helper
  const scrollToTop = useCallback(() => {
    document.querySelectorAll('.overflow-y-auto').forEach(el => el.scrollTo({ top: 0, behavior: 'smooth' }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Dirty state tracking untuk Halaman Bahan Baku & Target
  const [isBahanBakuDirty, setIsBahanBakuDirty] = useState(false);
  const [showLeavePresetModal, setShowLeavePresetModal] = useState(false);
  const [pendingNavigation, setPendingNavigation] = useState<{ view: AppView; tab?: TabKey } | null>(null);
  const savePresetHandlerRef = useRef<(() => void) | null>(null);

  // Central Navigation execution with browser history and URL synchronization
  const executeNavigation = useCallback((newView: AppView, newTab?: TabKey) => {
    const targetTab = newTab || (newView === 'tab' ? activeTab : activeTab);
    setCurrentView(newView);
    if (newTab) setActiveTab(newTab);

    const targetPath = viewTabToPath(newView, targetTab);
    try {
      window.history.pushState(
        { view: newView, tab: targetTab, _cluckfeed: true },
        '',
        targetPath
      );
    } catch {}
    scrollToTop();
  }, [activeTab, scrollToTop]);

  // Central Navigation function with Unsaved Changes Interceptor for Preset
  const navigateTo = useCallback((newView: AppView, newTab?: TabKey) => {
    if (currentView === 'tab' && activeTab === 'matrix' && isBahanBakuDirty) {
      if (newView !== 'tab' || (newTab && newTab !== 'matrix')) {
        setPendingNavigation({ view: newView, tab: newTab });
        setShowLeavePresetModal(true);
        return;
      }
    }
    executeNavigation(newView, newTab);
  }, [currentView, activeTab, isBahanBakuDirty, executeNavigation]);

  // Browser BeforeUnload Listener jika ada perubahan belum tersimpan
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isBahanBakuDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isBahanBakuDirty]);

  // Handle Home Button from anywhere
  const handleGoHome = useCallback(() => {
    navigateTo('tab', 'beranda');
  }, [navigateTo]);

  // Browser Back / Forward buttons handler
  useEffect(() => {
    const initialPath = viewTabToPath(initialNav.view, initialNav.tab);
    try {
      window.history.replaceState(
        { view: initialNav.view, tab: initialNav.tab, _cluckfeed: true },
        '',
        initialPath
      );
    } catch {}

    const handlePopState = (event: PopStateEvent) => {
      if (event.state && event.state._cluckfeed && event.state.view) {
        setCurrentView(event.state.view);
        if (event.state.tab) setActiveTab(event.state.tab);
      } else {
        const fromPath = pathToViewTab(window.location.pathname);
        setCurrentView(fromPath.view);
        setActiveTab(fromPath.tab);
      }
      scrollToTop();
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [initialNav.view, initialNav.tab, scrollToTop]);

  // Preset Selection with Navigation
  const onSelectPresetAndNavigate = useCallback((preset: PresetItem) => {
    handleSelectPreset(preset);
    // Cari MatrixPreset yang cocok dari data stored presets
    const matrixPresets = getStoredMatrixPresets();
    const matched = matrixPresets.find((mp: MatrixPreset) =>
      mp.id === preset.id ||
      mp.name.toLowerCase() === preset.title.toLowerCase() ||
      (preset.id && mp.id.includes(preset.id)) ||
      (preset.title && mp.name.toLowerCase().includes(preset.title.toLowerCase()))
    );
    if (matched) {
      setSelectedPresetForWorkflow(matched);
      if (matched.customIngredients && matched.customIngredients.length > 0) {
        setCustomPresetIngredients(matched.customIngredients as Ingredient[]);
      }
      if (matched.overrides && Object.keys(matched.overrides).length > 0) {
        applyMatrixPreset(matched.overrides);
      }
    }
    navigateTo('workflow-step3');
  }, [handleSelectPreset, applyMatrixPreset, navigateTo]);

  // Repeat Formula with Navigation & Auto-log to Dispense History
  const onRepeatFormulaAndNavigate = useCallback((item: HistoryFormulaItem) => {
    handleRepeatFormula(item);
    const nowStr = 'Hari ini, ' + new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB';
    addDispenseLog({
      id: `disp-${Date.now()}`,
      batchName: item.title,
      batchNumber: item.batchInfo?.split('•')[0]?.trim() || `#CF-${Math.floor(100 + Math.random() * 900)}`,
      dateStr: nowStr,
      totalKg: item.totalWeight || 500,
      status: 'selesai',
      kandang: item.batchInfo?.match(/Kandang\s+[A-Z0-9]+/i)?.[0] || 'Kandang Mandiri',
      ingredientsSummary: item.pills || [],
    });
    navigateTo('dispense');
  }, [handleRepeatFormula, addDispenseLog, navigateTo]);

  // View Formula Details with Navigation
  const onViewFormulaDetailsAndNavigate = useCallback((item?: HistoryFormulaItem, source: 'beranda' | 'riwayat' = 'riwayat') => {
    handleViewFormulaDetails(item, source);
    navigateTo('workflow-result');
  }, [handleViewFormulaDetails, navigateTo]);

  // AI Substitution Callback
  const onAISubstitution = useCallback(() => {
    handleApplyAISubstitution(() => {
      navigateTo('workflow-result');
    });
  }, [handleApplyAISubstitution, navigateTo]);

  // Header Props Helper
  const getHeaderProps = () => {
    switch (currentView) {
      case 'workflow-step1':
        return {
          title: 'Formulasi Ransum Baru (1/3)',
          subtitle: 'Pemilihan Bahan Baku & Batas Inklusi',
          showBack: true,
          onBack: () => navigateTo('tab', 'beranda')
        };
      case 'workflow-step2':
        return {
          title: 'Formulasi Ransum Baru (2/3)',
          subtitle: 'Pemeriksaan & Penyesuaian Matriks Nutrisi',
          showBack: true,
          onBack: () => navigateTo('workflow-step1')
        };
      case 'workflow-step3':
        return {
          title: 'Formulasi Ransum Baru (3/3)',
          subtitle: 'Pengaturan Target Nutrisi SNI',
          showBack: true,
          onBack: () => navigateTo('workflow-step2')
        };
      case 'workflow-result':
        return {
          title: 'Detail Batch Ransum',
          subtitle: currentResult?.batchNumber || 'Hasil Optimasi Least Cost',
          showBack: true,
          onBack: () => {
            if (resultSource === 'riwayat') {
              navigateTo('tab', 'riwayat');
            } else if (resultSource === 'workflow-step3') {
              navigateTo('workflow-step3');
            } else {
              navigateTo('tab', 'beranda');
            }
          }
        };
      case 'dispense':
        return {
          title: 'Kontrol Dispenser Mesin',
          subtitle: 'ESP32 Auto-Mixer IoT',
          showBack: true,
          onBack: () => {
            if (currentResult) {
              navigateTo('workflow-result');
            } else {
              navigateTo('tab', 'beranda');
            }
          }
        };
      case 'presets':
        return {
          title: 'Target & Preset Nutrisi',
          subtitle: 'Katalog Standar Pakan',
          showBack: true,
          onBack: () => navigateTo('tab', 'beranda')
        };
      case 'tambah-preset-bahan':
        return {
          title: 'Tambah Preset Bahan Baku',
          subtitle: 'Tabel Interaktif & Bantuan AI Nutrisi',
          showBack: true,
          onBack: () => navigateTo('tab', 'matrix')
        };
      default:
        if (activeTab === 'formula') return { title: 'Formula Tersimpan', subtitle: 'Katalog Standar & Preset Ransum' };
        if (activeTab === 'riwayat') return {
          title: 'Riwayat Formula',
          subtitle: 'Arsip & Log Racikan Kandang',
          showBack: true,
          onBack: () => navigateTo('tab', 'beranda')
        };
        if (activeTab === 'asisten-ai') return { title: 'Asisten AI', subtitle: 'Dokter Nutrisi Kandang' };
        if (activeTab === 'matrix') return { title: 'Bahan Baku & Target', subtitle: 'Matriks 23 Parameter & Target Spesifikasi SNI' };
        if (activeTab === 'profil') return { title: 'Profil & Pengaturan', subtitle: farmConfig.farm_name };
        return { title: undefined, subtitle: 'Beranda' };
    }
  };

  const headerProps = getHeaderProps();

  // Jika belum login atau sesi berakhir, tampilkan layar login terkunci
  if (!isAuthenticated) {
    return (
      <DeviceFrame>
        <LoginScreen onLogin={login} />
      </DeviceFrame>
    );
  }

  // Show loading splash while ingredients load from SQLite backend
  if (loadingIngs) {
    return (
      <DeviceFrame>
        <div className="w-full h-screen bg-[#f8f9ff] flex flex-col items-center justify-center gap-4">
          <div className="w-16 h-16 rounded-[20px] bg-[#7cf994]/30 flex items-center justify-center text-[#006e2f]">
            <span className="material-symbols-outlined text-[32px] animate-spin">progress_activity</span>
          </div>
          <p className="font-label-lg text-[14px] text-[#6d7b6c]">Memuat data CluckFeed...</p>
        </div>
      </DeviceFrame>
    );
  }

  return (
    <DeviceFrame>
      <div className="w-full h-screen h-[100dvh] max-h-[100dvh] bg-[#f8f9ff] flex flex-col overflow-hidden relative">
        {/* Main Header with Universal Home Button & Dynamic Back (Disembunyikan di Tambah Preset Bahan & Target) */}
        {currentView !== 'tambah-preset-bahan' && currentView !== 'tambah-preset-target' && (
          <Header
            title={headerProps.title}
            subtitle={headerProps.subtitle}
            showBack={headerProps.showBack}
            onBack={headerProps.onBack}
            onHomeClick={['workflow-step1', 'workflow-step2', 'workflow-step3'].includes(currentView) ? handleGoHome : undefined}
            onNotificationClick={() => setShowNotificationModal(true)}
            onProfileClick={() => navigateTo('tab', 'profil')}
            activeTab={activeTab}
            onTabChange={(tab) => navigateTo('tab', tab)}
            showNavTabs={currentView === 'tab'}
          />
        )}

        {/* Main Content Area */}
        <main className="flex-1 w-full overflow-hidden flex flex-col min-h-0 relative">
          {/* Workflow Step 1: Pemilihan Bahan Baku & Batas Inklusi (Tabel Interaktif) */}
          {currentView === 'workflow-step1' && (
            <WorkflowStep1Ingredients
              ingredients={activeWorkflowIngredients}
              onToggleIngredient={handleStep1ToggleIngredient}
              onSelectAll={selectAllFormulationIngredients}
              onUpdatePrice={handleStep1UpdatePrice}
              onUpdateConstraint={handleStep1UpdateConstraint}
              onResetDefaults={() => {
                setSelectedPresetForWorkflow(null);
                setCustomPresetIngredients(null);
                resetDefaults();
              }}
              onSelectPreset={handleSelectPresetInStep1}
              activePresetId={selectedPresetForWorkflow?.id}
              onNext={() => navigateTo('workflow-step2')}
              onBack={() => navigateTo('tab', 'beranda')}
              onGoHome={handleGoHome}
            />
          )}

          {/* Workflow Step 2: Pemeriksaan & Penyesuaian Matriks Nutrisi (Formulasi Ransum) */}
          {currentView === 'workflow-step2' && (
            <WorkflowStep2Nutrients
              ingredients={activeWorkflowIngredients}
              masterIngredients={ingredients}
              customOverrides={customNutrientOverrides}
              onUpdateNutrient={updateFormulationNutrient}
              onApplyPreset={applyMatrixPreset}
              onResetIngredient={resetIngredientNutrientsToDefault}
              onResetAll={resetAllNutrientsToDefault}
              isCustom={isIngredientCustom}
              onNext={() => navigateTo('workflow-step3')}
              onBack={() => navigateTo('workflow-step1')}
              onGoHome={handleGoHome}
              onSaveAsPreset={async (pName, newPreset) => {
                if (newPreset) {
                  setSelectedPresetForWorkflow(newPreset);
                }
              }}
            />
          )}

          {/* Workflow Step 3: Pengaturan Target Nutrisi */}
          {currentView === 'workflow-step3' && (
            <WorkflowStep3Targets
              livestock={livestock}
              setLivestock={setLivestock}
              ageValue={ageValue}
              setAgeValue={setAgeValue}
              ageUnit={ageUnit}
              setAgeUnit={setAgeUnit}
              batchKg={batchKg}
              setBatchKg={setBatchKg}
              ingredients={activeWorkflowIngredients}
              presetTargets={selectedPresetForWorkflow?.targetSpecs || selectedPresetForWorkflow?.targetRows}
              presetName={selectedPresetForWorkflow?.name}
              onCalculate={(customNutrients, customConstraints, targetPhaseName) => {
                handleCalculate(customNutrients, customConstraints, activeWorkflowIngredients, targetPhaseName);
                navigateTo('workflow-result');
              }}
              onBack={() => navigateTo('workflow-step2')}
              onGoHome={handleGoHome}
            />
          )}

          {/* Workflow Result: Hasil Formulasi Least Cost Simplex LP */}
          {currentView === 'workflow-result' && (
            currentResult ? (
              <FormulaResultScreen
                data={currentResult}
                onModify={() => navigateTo('workflow-step3')}
                onGoHome={handleGoHome}
                onSendToDispense={() => {
                  if (currentResult) {
                    const nowStr = 'Hari ini, ' + new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB';
                    addDispenseLog({
                      id: `disp-${Date.now()}`,
                      batchName: currentResult.batchName || 'Formula Ransum Mandiri',
                      batchNumber: currentResult.batchNumber || `#CF-${Math.floor(100 + Math.random() * 900)}`,
                      dateStr: nowStr,
                      totalKg: currentResult.totalBatchKg || batchKg || 500,
                      status: 'selesai',
                      kandang: 'Kandang A',
                      ingredientsSummary: currentResult.ingredients?.map(i => `${i.name.split(' ')[0]} ${Number(i.kg.toFixed(1))} kg`) || [],
                    });
                  }
                  navigateTo('dispense');
                }}
                onAskAI={() => navigateTo('tab', 'asisten-ai')}
                onForceSave={() => navigateTo('dispense')}
                onOpenMarketPriceModal={() => setShowMarketPriceModal(true)}
                onSaveFormula={(formula, meta) => {
                  const title = meta?.formulaName || formula.batchName;
                  const timeStr = meta?.dateRangeStr || ('Hari ini, ' + new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB');
                  const kandangInfo = meta?.kandang ? ` • ${meta.kandang}` : '';
                  const icon = meta?.icon || (formula.livestock === 'broiler' ? 'grain' : 'egg');
                  const pills = formula.ingredients.slice(0, 4).map(i => `${i.name.split(' ')[0]} ${Number(i.percentage.toFixed(1))}%`);

                  // Simpan ke Riwayat
                  addHistory({
                    id: formula.id || `cf-${Date.now()}`,
                    title,
                    batchInfo: `${formula.batchNumber}${kandangInfo} (${formula.totalBatchKg} kg)`,
                    timeStr,
                    status: formula.isFeasible ? 'layak' : 'koreksi',
                    statusLabel: formula.isFeasible ? 'Layak SNI' : 'Perlu Koreksi',
                    pills,
                    totalWeight: formula.totalBatchKg,
                    costPerKg: formula.costPerKg,
                    totalCost: formula.totalCost,
                    icon,
                    category: formula.isFeasible ? 'layak' : 'koreksi',
                  }).catch(console.error);

                  // Simpan juga ke Preset
                  addPreset({
                    title,
                    phase: meta?.kandang || 'Ransum Mandiri',
                    category: formula.livestock === 'broiler' ? 'broiler' : 'layer',
                    standardBadge: formula.isFeasible ? 'Standar SNI' : 'Formula Mandiri',
                    pk: `${Number((formula.nutrientResults?.find(n => n.id === 'pk')?.calculated || 20).toFixed(1))}%`,
                    em: `${Math.round(formula.nutrientResults?.find(n => n.id === 'em')?.calculated || 2950)} kkal`,
                    ca: `${Number((formula.nutrientResults?.find(n => n.id === 'ca')?.calculated || 0.9).toFixed(2))}%`,
                    note: `Disimpan untuk ${meta?.kandang || 'Kandang'} (${timeStr})`,
                    icon,
                    isCustom: true,
                    isFavorite: true
                  }).catch(console.error);
                }}
              />
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
                <span className="material-symbols-outlined text-[48px] text-[#6d7b6c] mb-2">assignment_late</span>
                <p className="text-[14px] font-medium text-[#121c2a]">Belum ada hasil formulasi aktif</p>
                <button
                  type="button"
                  onClick={() => navigateTo('workflow-step1')}
                  className="mt-4 px-5 py-2.5 rounded-full bg-[#006e2f] text-white font-semibold text-[13px] hover:bg-[#005524] transition-all shadow-md"
                >
                  Mulai Formulasi Baru
                </button>
              </div>
            )
          )}

          {/* Dispense Screen: Kontrol Dispenser ESP32 IoT & Riwayat Dispense */}
          {currentView === 'dispense' && (
            <DispenseScreen
              batchName={currentResult?.batchName || dispenseHistory[0]?.batchName || 'Broiler Grower 500 kg'}
              batchKg={currentResult?.totalBatchKg || dispenseHistory[0]?.totalKg || batchKg}
              batchNumber={currentResult?.batchNumber || dispenseHistory[0]?.batchNumber || '#CF-462'}
              dispenseHistory={dispenseHistory}
              onAddDispenseLog={addDispenseLog}
              onDeleteDispenseLog={removeDispenseLog}
              onClearAllDispenseHistory={clearAllDispenseHistory}
              onBack={() => {
                if (currentResult) navigateTo('workflow-result');
                else navigateTo('tab', 'beranda');
              }}
              onGoToFormulation={() => navigateTo('workflow-step1')}
            />
          )}

          {/* Preset Nutrisi Catalog Screen */}
          {currentView === 'presets' && (
            <PresetNutrisiScreen
              presets={presets}
              onSelectPreset={onSelectPresetAndNavigate}
              onAddPreset={addPreset}
              onUpdatePreset={updatePreset}
              onDeletePreset={removePreset}
              onBack={() => navigateTo('tab', 'beranda')}
            />
          )}

          {/* Halaman Baru: Tambah Preset & Bahan Baku Baru (Tabel Interaktif + AI) */}
          {currentView === 'tambah-preset-bahan' && (
            <TambahPresetBahanScreen
              onBack={() => navigateTo('tab', 'matrix')}
              initialIngredients={customPresetIngredients || undefined}
              onGoToStep2={(customIngredients: Ingredient[]) => {
                if (customIngredients && customIngredients.length > 0) {
                  setCustomPresetIngredients(customIngredients as Ingredient[]);
                }
                navigateTo('tambah-preset-target');
              }}
              onSaveSuccess={() => {
                navigateTo('tab', 'matrix');
              }}
              onAddIngredientToMaster={addIngredient}
            />
          )}

          {/* Halaman Baru: Tambah Preset Tahap 2 (Pemenuhan Target Nutrisi Preset) */}
          {currentView === 'tambah-preset-target' && (
            <WorkflowStep2TargetMatching
              ingredients={customPresetIngredients && customPresetIngredients.length > 0 ? customPresetIngredients : formulationIngredients}
              masterIngredients={ingredients}
              presetTargets={customPresetTargets || selectedPresetForWorkflow?.targetRows || selectedPresetForWorkflow?.targetSpecs}
              activePresetName={selectedPresetForWorkflow?.name}
              livestock={livestock}
              setLivestock={setLivestock}
              ageValue={ageValue}
              setAgeValue={setAgeValue}
              ageUnit={ageUnit}
              setAgeUnit={setAgeUnit}
              batchKg={batchKg}
              setBatchKg={setBatchKg}
              onAddIngredient={async (ing) => {
                const res = await addIngredient(ing);
                if (customPresetIngredients) {
                  setCustomPresetIngredients(prev => [...(prev || []), ing as Ingredient]);
                }
                return res;
              }}
              onApplyRecommendedAndReturnToStep1={(updatedList, currentTargets) => {
                setCustomPresetIngredients(updatedList);
                if (currentTargets) {
                  setCustomPresetTargets(currentTargets);
                }
                navigateTo('tambah-preset-bahan');
              }}
              onSavePresetTarget={(preset) => {
                addPreset(preset);
                setCustomPresetTargets(null);
                setCustomPresetIngredients(null);
                navigateTo('tab', 'matrix');
              }}
              onSaveSuccess={() => {
                setCustomPresetTargets(null);
                setCustomPresetIngredients(null);
                navigateTo('tab', 'matrix');
              }}
              onProceedToFormulation={(customNutrients, customConstraints, targetPhaseName) => {
                const formulationIngs = customPresetIngredients && customPresetIngredients.length > 0 
                  ? customPresetIngredients 
                  : activeWorkflowIngredients;
                handleCalculate(customNutrients, customConstraints, formulationIngs, targetPhaseName);
                navigateTo('workflow-result');
              }}
              onBack={() => {
                navigateTo('tambah-preset-bahan');
              }}
              onGoHome={handleGoHome}
            />
          )}

          {/* Tab Views */}
          {currentView === 'tab' && (
            <div className="flex-1 w-full min-h-0 flex flex-col overflow-hidden">
              {activeTab === 'beranda' && (
                <BerandaScreen
                  farmConfig={farmConfig}
                  kandang={kandang}
                  sensor={sensor}
                  schedule={schedule}
                  history={history}
                  presets={presets}
                  dispenseHistory={dispenseHistory}
                  onSelectPreset={onSelectPresetAndNavigate}
                  onRepeatFormula={onRepeatFormulaAndNavigate}
                  onDeleteHistory={removeHistory}
                  onStartFormulation={() => navigateTo('workflow-step1')}
                  onOpenIngredients={() => navigateTo('workflow-step1')}
                  onOpenPrices={() => setShowMarketPriceModal(true)}
                  onOpenMarketPriceModal={() => setShowMarketPriceModal(true)}
                  onOpenTargets={() => navigateTo('tab', 'matrix')}
                  onOpenDispense={() => navigateTo('dispense')}
                  onOpenStock={() => setShowStockModal(true)}
                  onOpenHistory={() => navigateTo('tab', 'riwayat')}
                  onOpenAssistant={() => navigateTo('tab', 'asisten-ai')}
                  onViewLastFormula={(item) => onViewFormulaDetailsAndNavigate(item, 'beranda')}
                  onOpenFormulaPage={() => navigateTo('tab', 'formula')}
                />
              )}

              {activeTab === 'formula' && (
                <FormulaTersimpanScreen
                  history={history}
                  onRepeatFormula={onRepeatFormulaAndNavigate}
                  onViewDetails={(item) => onViewFormulaDetailsAndNavigate(item, 'beranda')}
                  onStartFormulation={() => navigateTo('workflow-step1')}
                  onDeleteFormula={removeHistory}
                  onBack={() => navigateTo('tab', 'beranda')}
                />
              )}

              {activeTab === 'riwayat' && (
                <RiwayatScreen
                  history={history}
                  onViewDetails={(item) => onViewFormulaDetailsAndNavigate(item, 'riwayat')}
                  onRepeatFormula={onRepeatFormulaAndNavigate}
                  onAddHistory={addHistory}
                  onUpdateHistory={updateHistory}
                  onDeleteHistory={removeHistory}
                  onClearAllHistory={clearAllHistory}
                />
              )}

              {activeTab === 'asisten-ai' && (
                <AsistenAiScreen
                  onApplySubstitution={onAISubstitution}
                />
              )}

              {activeTab === 'matrix' && (
                <BahanBakuTargetScreen
                  ingredients={ingredients}
                  onUpdateIngredient={updateIngredient}
                  onAddIngredient={addIngredient}
                  onRemoveIngredient={removeIngredient}
                  onNavigateToTambahPreset={() => {
                    setCustomPresetIngredients(null);
                    setCustomPresetTargets(null);
                    navigateTo('tambah-preset-bahan');
                  }}
                  onSelectTargetPreset={onSelectPresetAndNavigate}
                  onDirtyStateChange={setIsBahanBakuDirty}
                  onRegisterSaveHandler={(fn) => { savePresetHandlerRef.current = fn; }}
                />
              )}

              {activeTab === 'profil' && (
                <ProfilScreen
                  onOpenPresets={() => navigateTo('presets')}
                  onOpenStock={() => setShowStockModal(true)}
                  onOpenCalibration={() => setShowCalibrationModal(true)}
                  onOpenSNIGuide={() => navigateTo('presets')}
                  onContactSupport={() => alert('Menghubungkan ke Tim Teknisi WhatsApp CluckFeed: +62 811-9988-7766')}
                  users={users}
                  currentUser={currentUser}
                  onAddUser={addUser}
                  onUpdateUser={updateUser}
                  onDeleteUser={deleteUser}
                  onLogout={logout}
                  sessionExpiresAt={sessionExpiresAt}
                />
              )}
            </div>
          )}
        </main>

        {/* Global Bottom Navigation on Tab Views */}
        {currentView === 'tab' && (
          <BottomNav
            activeTab={activeTab}
            onTabChange={(tab) => navigateTo('tab', tab)}
          />
        )}

        {/* Modals */}
        {showNotificationModal && (
          <NotificationModal onClose={() => setShowNotificationModal(false)} />
        )}

        {showStockModal && (
          <StokGudangModal
            ingredients={ingredients}
            onUpdateStock={handleUpdateStock}
            onClose={() => setShowStockModal(false)}
          />
        )}

        {showCalibrationModal && (
          <HardwareCalibrationModal onClose={() => setShowCalibrationModal(false)} />
        )}

        {showMarketPriceModal && (
          <HargaPasarModal
            currentPrices={marketPrices}
            onSave={updateMarketPrices}
            onClose={() => setShowMarketPriceModal(false)}
          />
        )}

        {/* Modal Alerting Konfirmasi Simpan Saat Meninggalkan Halaman Bahan Baku & Target */}
        {showLeavePresetModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4 animate-fadeIn">
            <div className="bg-white rounded-[26px] max-w-md w-full p-6 shadow-2xl border border-slate-100 flex flex-col gap-4 text-center">
              <div className="w-14 h-14 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
                <span className="material-symbols-outlined text-[32px]">warning</span>
              </div>
              <div>
                <h3 className="font-extrabold text-[17px] text-[#121c2a]">Simpan Perubahan di Preset Ini?</h3>
                <p className="text-[12px] text-[#6d7b6c] mt-1.5 leading-relaxed">
                  Terdapat perubahan pada matriks bahan baku atau target yang belum disimpan. Apakah Anda ingin menyimpannya sekarang sebelum meninggalkan halaman?
                </p>
              </div>
              <div className="flex flex-col gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    savePresetHandlerRef.current?.();
                    setIsBahanBakuDirty(false);
                    setShowLeavePresetModal(false);
                    if (pendingNavigation) {
                      executeNavigation(pendingNavigation.view, pendingNavigation.tab);
                      setPendingNavigation(null);
                    }
                  }}
                  className="w-full py-2.5 px-4 rounded-full bg-[#006e2f] hover:bg-[#005524] text-white font-bold text-[13px] flex items-center justify-center gap-1.5 shadow-sm cursor-pointer transition-all active:scale-95"
                >
                  <span className="material-symbols-outlined text-[17px]">save</span>
                  <span>Simpan Perubahan &amp; Keluar</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsBahanBakuDirty(false);
                    setShowLeavePresetModal(false);
                    if (pendingNavigation) {
                      executeNavigation(pendingNavigation.view, pendingNavigation.tab);
                      setPendingNavigation(null);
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
                    setShowLeavePresetModal(false);
                    setPendingNavigation(null);
                  }}
                  className="w-full py-2 px-4 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[12px] cursor-pointer transition-all"
                >
                  Batal
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </DeviceFrame>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}
