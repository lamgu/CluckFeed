import React, { useState, useEffect } from 'react';
import { HopperItem } from '../types';
import { INITIAL_HOPPERS } from '../data/mockData';
import { DispenseHistoryItem } from '../hooks/useDispenseHistory';

interface DispenseScreenProps {
  batchName?: string;
  batchKg?: number;
  batchNumber?: string;
  dispenseHistory?: DispenseHistoryItem[];
  onAddDispenseLog?: (log: Omit<DispenseHistoryItem, 'id'> & { id?: string }) => void;
  onDeleteDispenseLog?: (id: string) => void;
  onClearAllDispenseHistory?: () => void;
  onBack: () => void;
  onGoToFormulation?: () => void;
}

export const DispenseScreen: React.FC<DispenseScreenProps> = ({
  batchName = 'Broiler Grower 500 kg',
  batchKg = 500,
  batchNumber = '#CF-462',
  dispenseHistory = [],
  onAddDispenseLog,
  onDeleteDispenseLog,
  onClearAllDispenseHistory,
  onBack,
  onGoToFormulation
}) => {
  const [activeTab, setActiveTab] = useState<'control' | 'history'>('control');
  const [activeBatchName, setActiveBatchName] = useState(batchName);
  const [activeBatchKg, setActiveBatchKg] = useState(batchKg);

  const [hoppers, setHoppers] = useState<HopperItem[]>(INITIAL_HOPPERS);
  const [isRunning, setIsRunning] = useState<boolean>(true);
  const [mixerStatus, setMixerStatus] = useState<'Standby' | 'Mengaduk' | 'Selesai'>('Standby');
  const [isEmergencyStopped, setIsEmergencyStopped] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  // Calculate overall progress
  const totalTargetKg = hoppers.reduce((acc, h) => acc + h.targetKg, 0);
  const totalCurrentKg = hoppers.reduce((acc, h) => acc + h.currentKg, 0);
  const overallPercentage = Math.min(100, Math.round((totalCurrentKg / (totalTargetKg || 1)) * 100));

  // Live simulation ticker when running
  useEffect(() => {
    if (!isRunning || isEmergencyStopped || overallPercentage >= 100) return;

    const interval = setInterval(() => {
      setHoppers((prevHoppers) => {
        const next = [...prevHoppers];
        const activeIdx = next.findIndex((h) => h.status === 'menimbang');

        if (activeIdx !== -1) {
          const hopper = { ...next[activeIdx] };
          hopper.currentKg = Math.min(hopper.targetKg, Number((hopper.currentKg + 2.5).toFixed(1)));

          if (hopper.currentKg >= hopper.targetKg) {
            hopper.status = 'selesai';
            if (activeIdx + 1 < next.length) {
              next[activeIdx + 1] = {
                ...next[activeIdx + 1],
                status: 'menimbang',
                currentKg: 2.5
              };
            } else {
              setMixerStatus('Mengaduk');
            }
          }
          next[activeIdx] = hopper;
          return next;
        } else {
          setMixerStatus('Mengaduk');
          return next;
        }
      });
    }, 1200);

    return () => clearInterval(interval);
  }, [isRunning, isEmergencyStopped, overallPercentage]);

  const handleToggleDispense = () => {
    if (isEmergencyStopped) {
      setIsEmergencyStopped(false);
      setIsRunning(true);
      return;
    }
    setIsRunning(!isRunning);
  };

  const handleEmergencyStop = () => {
    setIsEmergencyStopped(true);
    setIsRunning(false);
  };

  const handleResetSimulation = () => {
    setHoppers(INITIAL_HOPPERS);
    setIsEmergencyStopped(false);
    setIsRunning(true);
    setMixerStatus('Standby');
  };

  const handleRepeatDispense = (item: DispenseHistoryItem) => {
    setActiveBatchName(item.batchName);
    setActiveBatchKg(item.totalKg);
    handleResetSimulation();
    setActiveTab('control');
    showToast(`Memuat batch "${item.batchName}" ke dispenser`);
  };

  return (
    <div className="flex flex-col w-full h-full overflow-hidden bg-[#f8f9ff]">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-4 right-4 z-50 bg-[#006e2f] text-white px-4 py-2.5 rounded-full shadow-lg text-[13px] font-bold flex items-center gap-2 animate-fadeIn">
          <span className="material-symbols-outlined text-[18px]">check_circle</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Header Bar & Tabs */}
      <div className="shrink-0 bg-white border-b border-[#e6eeff] px-4 sm:px-6 lg:px-8 py-3">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              aria-label="Kembali"
              className="w-9 h-9 rounded-full bg-[#eff4ff] flex items-center justify-center text-[#121c2a] hover:bg-[#e6eeff] transition-all cursor-pointer shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]">arrow_back</span>
            </button>
            <div className="flex flex-col">
              <h1 className="text-[18px] sm:text-[20px] font-extrabold text-[#121c2a] leading-tight">
                Kontrol Dispenser Mesin
              </h1>
              <p className="text-[12px] text-[#6d7b6c]">
                ESP32 Auto-Mixer IoT &amp; Log Penimbangan Pakan
              </p>
            </div>
          </div>

          {/* Sub Navigation Tabs */}
          <div className="flex items-center gap-1 bg-[#eff4ff] p-1 rounded-full border border-[#e6eeff] self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setActiveTab('control')}
              className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12px] font-bold transition-all cursor-pointer ${
                activeTab === 'control'
                  ? 'bg-white text-[#006e2f] shadow-xs'
                  : 'text-[#6d7b6c] hover:text-[#121c2a]'
              }`}
            >
              <span className="material-symbols-outlined text-[17px]">precision_manufacturing</span>
              <span>Mesin Aktif</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12px] font-bold transition-all cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-white text-[#006e2f] shadow-xs'
                  : 'text-[#6d7b6c] hover:text-[#121c2a]'
              }`}
            >
              <span className="material-symbols-outlined text-[17px]">history</span>
              <span>Riwayat Dispense ({dispenseHistory.length})</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Tab View Area */}
      <div className="flex-1 overflow-y-auto phone-scrollbar py-4">
        <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 flex flex-col gap-5 pb-20">
          {/* TAB 1: KONTROL MESIN DISPENSER IOT */}
          {activeTab === 'control' && (
            <>
              {/* Context & Live Status Header */}
              <section className="bg-white rounded-[22px] p-4 sm:p-5 shadow-xs border border-[#e5e7eb] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-[16px] bg-[#7cf994]/30 text-[#006e2f] flex items-center justify-center shrink-0 border border-[#7cf994]/40">
                    <span className="material-symbols-outlined text-[26px]">precision_manufacturing</span>
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-[11px] font-bold text-[#6d7b6c] uppercase tracking-wider">
                      Batch Aktif • {batchNumber}
                    </span>
                    <h2 className="text-[18px] sm:text-[22px] font-black text-[#121c2a] truncate">
                      {activeBatchName}
                    </h2>
                    <p className="text-[12px] text-[#6d7b6c] mt-0.5">
                      Target Bobot: {activeBatchKg} kg • Formulasi Presisi Otomatis
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#eff4ff] text-[#3d4a3d] text-[11px] font-bold border border-[#e6eeff]">
                    <span className="material-symbols-outlined text-[15px] text-[#6d7b6c]">tune</span>
                    <span>Mode Otomatis IoT</span>
                  </div>

                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white text-[#006e2f] text-[11px] font-bold border border-emerald-200 shadow-2xs">
                    <span className="relative flex h-2 w-2">
                      <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${isEmergencyStopped ? 'bg-red-500' : 'bg-[#22c55e]'} opacity-75`}></span>
                      <span className={`relative inline-flex rounded-full h-2 w-2 ${isEmergencyStopped ? 'bg-red-500' : 'bg-[#22c55e]'}`}></span>
                    </span>
                    <span className="text-[#121c2a]">
                      {isEmergencyStopped ? 'STOP DARURAT AKTIF' : 'ESP32 Terhubung'}
                    </span>
                  </div>
                </div>
              </section>

              {/* Emergency Alert Banner if stopped */}
              {isEmergencyStopped && (
                <div className="p-3.5 bg-red-100 border border-red-300 rounded-[18px] flex items-center justify-between gap-3 text-red-900 animate-fadeIn">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-red-600 text-[22px]">warning</span>
                    <span className="text-[12px] font-bold">Mesin dihentikan darurat. Katup hopper ditutup.</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetSimulation}
                    className="px-3.5 py-1 bg-red-600 text-white text-[11px] font-bold rounded-full hover:bg-red-700 transition-colors"
                  >
                    Reset
                  </button>
                </div>
              )}

              {/* Overall Progress Card */}
              <section className="bg-white rounded-[24px] p-4 sm:p-5 shadow-xs border border-[#e5e7eb] flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-[14px] bg-[#7cf994]/30 flex items-center justify-center text-[#006e2f]">
                      <span className="material-symbols-outlined text-[22px]">scale</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-[#6d7b6c] uppercase tracking-wider font-bold">
                        Progres Penimbangan
                      </span>
                      <div className="text-[18px] font-black text-[#121c2a]">
                        {totalCurrentKg.toFixed(1)} <span className="text-[12px] text-[#6d7b6c] font-normal">/ {totalTargetKg.toFixed(1)} kg</span>
                      </div>
                    </div>
                  </div>

                  <span className="text-[26px] sm:text-[32px] text-[#006e2f] font-black">
                    {overallPercentage}%
                  </span>
                </div>

                {/* Linear High-Glance Progress Bar */}
                <div className="w-full bg-[#eff4ff] h-3.5 rounded-full overflow-hidden p-0.5 border border-[#e6eeff]">
                  <div
                    className="bg-[#22c55e] h-full rounded-full transition-all duration-500 ease-out flex items-center justify-end pr-1"
                    style={{ width: `${overallPercentage}%` }}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-white shadow-xs"></span>
                  </div>
                </div>

                {/* Sub metrics */}
                <div className="flex items-center justify-between pt-1 text-[11px] text-[#6d7b6c]">
                  <div className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px] text-[#855300]">hourglass_top</span>
                    <span className="font-semibold text-[#121c2a]">
                      {overallPercentage >= 100 ? 'Selesai ditimbang!' : 'Estimasi: ± 2-3 Menit'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 text-[#006e2f] font-bold">
                    <span className="material-symbols-outlined text-[15px]">speed</span>
                    <span>1.8 kg/detik</span>
                  </div>
                </div>
              </section>

              {/* Status Wadah Hopper List */}
              <section className="flex flex-col gap-3">
                <div className="flex items-center justify-between px-0.5">
                  <h3 className="text-[15px] font-bold text-[#121c2a]">
                    Status Wadah Bahan (Hopper)
                  </h3>
                  <span className="text-[11px] font-bold text-[#6d7b6c]">
                    {hoppers.filter((h) => h.status === 'selesai').length} dari {hoppers.length} Selesai
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {hoppers.map((hopper) => {
                    const pct = Math.min(100, Math.round((hopper.currentKg / (hopper.targetKg || 1)) * 100));
                    return (
                      <div
                        key={hopper.id}
                        className="bg-white rounded-[20px] p-4 shadow-xs border border-[#e5e7eb] flex flex-col justify-between gap-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-col min-w-0">
                            <span className="text-[10px] font-bold text-[#6d7b6c] uppercase">
                              {hopper.name.split(':')[0]}
                            </span>
                            <h4 className="text-[13px] font-bold text-[#121c2a] truncate" title={hopper.ingredientName}>
                              {hopper.ingredientName}
                            </h4>
                          </div>

                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                              hopper.status === 'selesai'
                                ? 'bg-[#7cf994]/40 text-[#007230]'
                                : hopper.status === 'menimbang'
                                ? 'bg-amber-100 text-amber-800 animate-pulse'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {hopper.status}
                          </span>
                        </div>

                        <div>
                          <div className="flex items-baseline justify-between text-[13px] font-bold mb-1">
                            <span className="text-[#121c2a]">{hopper.currentKg} kg</span>
                            <span className="text-[#6d7b6c] text-[11px]">/ {hopper.targetKg} kg</span>
                          </div>
                          <div className="w-full bg-[#eff4ff] h-2 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                hopper.status === 'selesai' ? 'bg-[#22c55e]' : 'bg-[#ef9900]'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Mixer Status Banner */}
              <section className="bg-[#eff4ff] rounded-[20px] p-4 flex items-center gap-3 text-[#121c2a] shadow-xs border border-[#e6eeff]">
                <div
                  className={`w-11 h-11 rounded-[14px] flex items-center justify-center shrink-0 ${
                    mixerStatus === 'Mengaduk' ? 'bg-[#22c55e] text-white animate-spin' : 'bg-[#d9e3f6] text-[#006e2f]'
                  }`}
                >
                  <span className="material-symbols-outlined text-[22px]">blender</span>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-bold text-[#121c2a]">Status Mesin Mixer:</span>
                    <span
                      className={`text-[11px] px-2.5 py-0.5 rounded-full font-bold ${
                        mixerStatus === 'Mengaduk'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-white text-[#6d7b6c] border border-slate-200'
                      }`}
                    >
                      {mixerStatus}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#6d7b6c] truncate mt-0.5">
                    {mixerStatus === 'Mengaduk'
                      ? 'Sedang mengaduk campuran pakan homogen (15 menit)'
                      : 'Menunggu penimbangan seluruh hopper selesai secara otomatis'}
                  </p>
                </div>
              </section>
            </>
          )}

          {/* TAB 2: RIWAYAT DISPENSE */}
          {activeTab === 'history' && (
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between px-0.5">
                <div>
                  <h2 className="text-[18px] font-black text-[#121c2a]">Riwayat Sesi Dispense</h2>
                  <p className="text-[12px] text-[#6d7b6c]">
                    Daftar formula pakan yang telah dikirim dan diproses pada dispenser mesin IoT
                  </p>
                </div>
                {dispenseHistory.length > 0 && onClearAllDispenseHistory && (
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm('Bersihkan semua riwayat dispense?')) {
                        onClearAllDispenseHistory();
                        showToast('Riwayat dispense dibersihkan');
                      }
                    }}
                    className="text-[12px] font-bold text-red-600 hover:underline"
                  >
                    Hapus Semua
                  </button>
                )}
              </div>

              {dispenseHistory.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {dispenseHistory.map((item) => (
                    <div
                      key={item.id}
                      className="bg-white rounded-[22px] p-4 sm:p-5 shadow-xs border border-[#e5e7eb] hover:border-[#22c55e] transition-all flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-11 h-11 rounded-[16px] bg-[#7cf994]/25 text-[#006e2f] flex items-center justify-center shrink-0 border border-[#7cf994]/30">
                            <span className="material-symbols-outlined text-[24px]">precision_manufacturing</span>
                          </div>
                          <div className="flex flex-col min-w-0">
                            <h3 className="font-bold text-[15px] text-[#121c2a] truncate" title={item.batchName}>
                              {item.batchName}
                            </h3>
                            <p className="text-[12px] text-[#6d7b6c] truncate">
                              {item.batchNumber} {item.kandang ? `• ${item.kandang}` : ''}
                            </p>
                          </div>
                        </div>

                        <span className="px-2.5 py-0.5 rounded-full bg-[#7cf994]/40 text-[#007230] text-[10px] font-extrabold border border-[#7cf994] shrink-0 flex items-center gap-1">
                          <span className="material-symbols-outlined text-[13px]" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>
                          <span>Selesai Ditimbang</span>
                        </span>
                      </div>

                      {/* Detail Bobot & Tanggal */}
                      <div className="grid grid-cols-2 gap-2 bg-[#eff4ff] p-3 rounded-[16px] border border-[#d9e3f6] text-center">
                        <div className="flex flex-col">
                          <span className="text-[10px] text-[#6d7b6c] font-medium">Total Bobot</span>
                          <span className="text-[14px] font-black text-[#121c2a]">{item.totalKg} kg</span>
                        </div>
                        <div className="flex flex-col border-l border-[#d9e3f6]">
                          <span className="text-[10px] text-[#6d7b6c] font-medium">Waktu Sesi</span>
                          <span className="text-[12px] font-bold text-[#121c2a] truncate">{item.dateStr}</span>
                        </div>
                      </div>

                      {/* Bahan Ringkasan Pills */}
                      {item.ingredientsSummary && item.ingredientsSummary.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {item.ingredientsSummary.map((ing, i) => (
                            <span key={i} className="px-2.5 py-0.5 rounded-full bg-slate-50 text-slate-700 text-[11px] font-medium border border-slate-200">
                              {ing}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Actions */}
                      <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => handleRepeatDispense(item)}
                          className="flex-1 h-9 rounded-full bg-[#006e2f] hover:bg-[#005524] text-white text-[12px] font-bold flex items-center justify-center gap-1 transition-all active:scale-95 cursor-pointer shadow-xs"
                        >
                          <span className="material-symbols-outlined text-[16px]">replay</span>
                          <span>Dispense Ulang Batch Ini</span>
                        </button>

                        {onDeleteDispenseLog && (
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteDispenseLog(item.id);
                              showToast('Log dispense dihapus');
                            }}
                            title="Hapus Log"
                            className="w-9 h-9 rounded-full bg-slate-50 hover:bg-red-50 text-slate-400 hover:text-red-600 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                          >
                            <span className="material-symbols-outlined text-[17px]">delete_outline</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                /* Empty State Riwayat Dispense */
                <div className="bg-white rounded-[24px] p-8 sm:p-12 shadow-xs border border-[#e5e7eb] flex flex-col items-center justify-center text-center gap-3">
                  <div className="w-16 h-16 rounded-full bg-[#eff4ff] text-[#006e2f] flex items-center justify-center">
                    <span className="material-symbols-outlined text-[32px]">history_toggle_drop</span>
                  </div>
                  <div>
                    <h3 className="font-bold text-[17px] text-[#121c2a]">
                      Belum Ada Riwayat Dispense
                    </h3>
                    <p className="text-[13px] text-[#6d7b6c] mt-0.5 max-w-sm">
                      Setelah selesai meracik formula di Beranda, klik tombol <strong>Kirim ke Dispense</strong> agar penimbangan otomatis tercatat di sini.
                    </p>
                  </div>
                  {onGoToFormulation && (
                    <button
                      type="button"
                      onClick={onGoToFormulation}
                      className="mt-2 h-10 px-5 rounded-full bg-[#006e2f] hover:bg-[#005524] text-white font-bold text-[13px] flex items-center gap-2 shadow-md transition-all active:scale-95 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px]">add</span>
                      <span>Buat Formula Pakan Sekarang</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Pinned Bottom Control Panel for Machine (Only in control tab) */}
      {activeTab === 'control' && (
        <div className="shrink-0 w-full bg-white/95 backdrop-blur-md px-4 sm:px-6 lg:px-8 py-3.5 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] border-t border-[#e6eeff] z-30">
          <div className="max-w-6xl mx-auto w-full flex items-center gap-3">
            <button
              type="button"
              onClick={handleEmergencyStop}
              className="h-12 px-4 rounded-full bg-[#ffdad6] text-[#93000a] flex items-center justify-center gap-1.5 font-label-lg text-[13px] font-bold active:scale-95 transition-all shrink-0 border border-red-200 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[20px]" style={{ fontVariationSettings: "'FILL' 1" }}>
                error
              </span>
              <span>Stop Darurat</span>
            </button>

            <button
              type="button"
              onClick={handleToggleDispense}
              className={`h-12 flex-1 rounded-full text-white flex items-center justify-center gap-2 font-label-lg text-[13px] font-bold shadow-md transition-all active:scale-95 cursor-pointer ${
                isRunning ? 'bg-[#ef9900] hover:bg-[#855300]' : 'bg-[#22c55e] hover:bg-[#006e2f]'
              }`}
            >
              <span className="material-symbols-outlined text-[22px]">
                {isRunning ? 'pause' : 'play_arrow'}
              </span>
              <span>{isRunning ? 'Jeda Dispense' : 'Lanjutkan Dispense'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
