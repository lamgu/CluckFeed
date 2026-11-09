import React, { useState, useRef, useEffect } from 'react';
import { ChatMessage } from '../types';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { OfflineAiNotice } from '../components/OfflineAiNotice';
import { askGeminiNutritionist, getGeminiApiKey, setGeminiApiKey } from '../services/geminiAi';

interface AsistenAiScreenProps {
  onApplySubstitution?: () => void;
}

export const AsistenAiScreen: React.FC<AsistenAiScreenProps> = ({ onApplySubstitution }) => {
  const { isOnline, setIsOnline } = useOnlineStatus();
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);
  const [customKeyInput, setCustomKeyInput] = useState(() => getGeminiApiKey());
  
  // Obrolan bersih dimulai dari kosong (tanpa pesan template mock bawaan)
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem('cluckfeed_ai_chat_history');
      if (saved) return JSON.parse(saved);
    } catch (_) {}
    return [];
  });

  // Simpan riwayat obrolan secara otomatis
  useEffect(() => {
    try {
      localStorage.setItem('cluckfeed_ai_chat_history', JSON.stringify(messages));
    } catch (_) {}
  }, [messages]);

  const [applied, setApplied] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleClearChat = () => {
    setMessages([]);
    try {
      localStorage.removeItem('cluckfeed_ai_chat_history');
    } catch (_) {}
    showToast('✓ Riwayat percakapan telah dibersihkan');
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  const quickPrompts = [
    { label: 'Cari bahan alternatif', icon: 'manage_search', prompt: 'Cari bahan alternatif pengganti bungkil kedelai lokal yang murah.' },
    { label: 'Lebih murah', icon: 'payments', prompt: 'Bagaimana racikan formula yang biayanya paling murah tapi tetap lulus SNI?' },
    { label: 'Kenapa tidak layak?', icon: 'help', prompt: 'Kenapa formula saat ini dianggap tidak layak standar SNI?' },
    { label: 'Ganti jagung', icon: 'grass', prompt: 'Apa bahan terbaik untuk mensubstitusi jagung pipil jika harganya naik?' }
  ];

  // Handler Kirim Pesan ke Gemini Generative AI
  const handleSendMessage = async (textToSend?: string) => {
    const text = (textToSend || inputText).trim();
    if (!text) return;

    if (!isOnline) {
      showToast('Offline: tidak dapat menggunakan fitur AI');
      return;
    }

    const timeStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

    // Tambah pesan user
    const userMsg: ChatMessage = {
      id: 'usr-' + Date.now(),
      sender: 'user',
      text,
      time: timeStr
    };

    setMessages(prev => [...prev, userMsg]);
    if (!textToSend) setInputText('');
    setIsTyping(true);

    try {
      const history = messages.map(m => ({ sender: m.sender, text: m.text }));
      const aiResponse = await askGeminiNutritionist(text, history);

      const botMsg: ChatMessage = {
        id: 'bot-' + Date.now(),
        sender: 'assistant',
        text: aiResponse.text,
        time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
        richCard: aiResponse.richCard
      };

      setMessages(prev => [...prev, botMsg]);
    } catch (err) {
      console.error('Error saat menghubungi AI:', err);
      const errorMsg: ChatMessage = {
        id: 'bot-err-' + Date.now(),
        sender: 'assistant',
        text: 'Maaf, terjadi kendala saat memproses respons AI. Pastikan perangkat online dan API key terkonfigurasi.',
        time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleApplyCard = () => {
    setApplied(true);
    if (onApplySubstitution) {
      onApplySubstitution();
    }
    showToast('✓ Substitusi bahan pakan berhasil diterapkan ke kalkulator!');
  };

  const handleSaveApiKey = () => {
    setGeminiApiKey(customKeyInput);
    setShowApiKeyModal(false);
    showToast(customKeyInput.trim() ? '✓ Gemini API Key berhasil disimpan!' : 'API Key dihapus, menggunakan bawaan.');
  };

  return (
    <div className="flex flex-col w-full h-full overflow-hidden bg-[#f9fafb]">
      {/* Assistant Identity Banner (Shrink-0) */}
      <div className="shrink-0 w-full max-w-4xl mx-auto px-4 mt-2 mb-2">
        <div className="p-3 rounded-[20px] bg-white shadow-xs border border-[#e5e7eb] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="relative w-11 h-11 rounded-full bg-[#7cf994]/40 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[26px] text-[#006e2f]" style={{ fontVariationSettings: "'FILL' 1" }}>
                smart_toy
              </span>
              <span className={`absolute bottom-0 right-0 w-3 h-3 rounded-full ring-2 ring-white ${isOnline ? 'bg-[#22c55e]' : 'bg-red-500'}`}></span>
            </div>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-title-md text-[14px] font-bold text-[#121c2a] truncate">
                  CluckAI Dokter Nutrisi
                </span>
                <span className="material-symbols-outlined text-[15px] text-[#006e2f]" style={{ fontVariationSettings: "'FILL' 1" }}>
                  verified
                </span>
              </div>
              <span className="font-body-sm text-[11px] text-[#6d7b6c] truncate">
                Pakar formulasi mandiri &amp; substitusi lokal • Powered by Gemini AI
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Tombol Bersihkan Obrolan */}
            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleClearChat}
                title="Bersihkan riwayat percakapan"
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-600 flex items-center justify-center transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[17px]">delete_sweep</span>
              </button>
            )}

            {/* Tombol API Key */}
            <button
              type="button"
              onClick={() => {
                setCustomKeyInput(getGeminiApiKey());
                setShowApiKeyModal(true);
              }}
              title="Pengaturan Gemini API Key"
              className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[17px]">key</span>
            </button>

            {/* Tombol Mode Online / Offline */}
            <button
              onClick={() => setIsOnline(!isOnline)}
              title={isOnline ? 'Klik untuk simulasi mode offline' : 'Klik untuk kembali ke mode online'}
              className={`px-2.5 py-1.5 rounded-full transition-colors flex items-center gap-1 text-[11px] font-bold border cursor-pointer ${
                isOnline
                  ? 'bg-[#eff4ff] text-[#006e2f] hover:bg-[#e6eeff] border-[#e6eeff]'
                  : 'bg-amber-100 text-amber-900 border-amber-300'
              }`}
            >
              <span className="material-symbols-outlined text-[15px]">
                {isOnline ? 'wifi' : 'wifi_off'}
              </span>
              <span>{isOnline ? 'Online' : 'Offline'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Offline Warning Banner jika Posisi Sedang Offline */}
      {!isOnline && (
        <div className="shrink-0 w-full max-w-4xl mx-auto px-4 mb-2 animate-fadeIn">
          <OfflineAiNotice message="Offline: tidak dapat menggunakan fitur AI" />
        </div>
      )}

      {/* Chat Stream Container (Scrollable Middle) */}
      <div className="flex-1 overflow-y-auto phone-scrollbar px-4 pt-2 pb-8 flex flex-col gap-3.5 min-h-0 w-full max-w-4xl mx-auto">
        {messages.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-4 sm:p-6 my-auto animate-fadeIn">
            <div className="w-16 h-16 rounded-[24px] bg-[#7cf994]/30 border border-[#7cf994]/60 flex items-center justify-center text-[#006e2f] mb-3 shadow-xs">
              <span className="material-symbols-outlined text-[36px]" style={{ fontVariationSettings: "'FILL' 1" }}>
                smart_toy
              </span>
            </div>
            <h3 className="font-title-lg text-[18px] font-bold text-[#121c2a]">
              Konsultasi Nutrisi &amp; Formulasi Ransum
            </h3>
            <p className="font-body-md text-[13px] text-[#6d7b6c] max-w-md mt-1 mb-6">
              Mulai tanyakan seputar substitusi bahan pakan murah, cara menaikkan kadar protein, menyeimbangkan energi metabolis, atau memenuhi standar SNI Kementan RI.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-lg">
              {quickPrompts.map((qp, idx) => (
                <button
                  key={idx}
                  onClick={() => handleSendMessage(qp.prompt)}
                  disabled={!isOnline}
                  className="flex items-center gap-2.5 p-3 rounded-[16px] bg-white border border-[#e5e7eb] hover:border-[#006e2f]/40 hover:bg-[#eff4ff]/40 text-left transition-all active:scale-95 cursor-pointer shadow-2xs group disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <div className="w-8 h-8 rounded-full bg-[#eff4ff] group-hover:bg-[#7cf994]/30 flex items-center justify-center shrink-0 text-[#006e2f]">
                    <span className="material-symbols-outlined text-[18px]">{qp.icon}</span>
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="font-label-md text-[12px] font-bold text-[#121c2a] group-hover:text-[#006e2f] truncate">
                      {qp.label}
                    </span>
                    <span className="font-body-sm text-[11px] text-[#6d7b6c] truncate">
                      {qp.prompt}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
          const isBot = msg.sender === 'assistant';
          return (
            <div
              key={msg.id}
              className={`flex gap-2.5 ${isBot ? 'max-w-[90%] sm:max-w-[80%] self-start items-end' : 'max-w-[85%] sm:max-w-[75%] self-end items-end flex-row-reverse'}`}
            >
              {isBot && (
                <div className="w-7 h-7 rounded-full bg-[#7cf994]/50 flex items-center justify-center shrink-0 mb-1 text-[#006e2f]">
                  <span className="material-symbols-outlined text-[16px]">psychology</span>
                </div>
              )}

              <div className="flex flex-col gap-1 w-full">
                <div
                  className={`p-3.5 shadow-xs ${
                    isBot
                      ? 'rounded-[20px] rounded-bl-xs bg-[#eff4ff] text-[#121c2a] border border-[#e6eeff]'
                      : 'rounded-[20px] rounded-br-xs bg-[#22c55e] text-white'
                  }`}
                >
                  <p className="font-body-md text-[13px] leading-relaxed whitespace-pre-wrap">
                    {msg.text}
                  </p>

                  {/* Rich Recommendation Card */}
                  {msg.richCard && (
                    <div className="mt-3 bg-white p-3.5 shadow-xs rounded-[16px] border border-[#e5e7eb] flex flex-col gap-2.5 text-[#121c2a]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#7cf994]/40 text-[#007230] font-label-sm text-[11px] font-bold">
                          {msg.richCard.title}
                        </span>
                        <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#eff4ff] text-[#006e2f] border border-[#e6eeff]">
                          <span className="material-symbols-outlined text-[15px]" style={{ fontVariationSettings: "'FILL' 1" }}>
                            verified
                          </span>
                          <span className="font-label-sm text-[10px] font-bold">{msg.richCard.matchRate}</span>
                        </div>
                      </div>

                      <div>
                        <h4 className="font-title-md text-[14px] font-bold">{msg.richCard.headline}</h4>
                        <p className="font-body-sm text-[11px] text-[#6d7b6c] mt-0.5">{msg.richCard.desc}</p>
                      </div>

                      <div className="grid grid-cols-2 gap-2 bg-[#f9fafb] p-2.5 rounded-[12px] border border-[#f1f5f9]">
                        <div>
                          <span className="font-label-sm text-[10px] text-[#6d7b6c] block">Protein Kasar (PK)</span>
                          <span className="font-headline-sm text-[13px] font-bold text-[#006e2f]">{msg.richCard.pkCurrent}</span>
                          <span className="font-body-sm text-[10px] text-[#6d7b6c] ml-1">{msg.richCard.pkTarget}</span>
                        </div>
                        <div>
                          <span className="font-label-sm text-[10px] text-[#6d7b6c] block">Dampak Biaya</span>
                          <span className="font-headline-sm text-[13px] font-bold text-[#121c2a]">{msg.richCard.costImpact}</span>
                          <span className="font-body-sm text-[10px] text-[#6d7b6c] block">{msg.richCard.totalCost}</span>
                        </div>
                      </div>

                      <p className="font-body-sm text-[10px] text-[#6d7b6c] bg-[#eff4ff]/60 p-2 rounded-[10px]">
                        💡 {msg.richCard.note}
                      </p>

                      <button
                        onClick={handleApplyCard}
                        disabled={applied}
                        className={`w-full py-2 rounded-full font-label-md text-[12px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                          applied
                            ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                            : 'bg-[#006e2f] hover:bg-[#005524] text-white active:scale-95 shadow-xs'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[16px]">
                          {applied ? 'check_circle' : 'add_task'}
                        </span>
                        <span>{applied ? 'Tersimpan di Kalkulator Batch!' : 'Terapkan & Hitung Ulang Batch'}</span>
                      </button>
                    </div>
                  )}
                </div>

                <span className={`font-label-sm text-[10px] text-[#6d7b6c] px-1 ${isBot ? 'text-left' : 'text-right'}`}>
                  {msg.time}
                </span>
              </div>
            </div>
          );
        }))}

        {isTyping && (
          <div className="flex gap-2 max-w-[80%] self-start items-end">
            <div className="w-7 h-7 rounded-full bg-[#7cf994]/50 flex items-center justify-center shrink-0 mb-1 text-[#006e2f]">
              <span className="material-symbols-outlined text-[16px]">psychology</span>
            </div>
            <div className="p-3.5 rounded-[20px] rounded-bl-xs bg-[#eff4ff] text-[#121c2a] shadow-xs flex items-center gap-1.5 border border-[#e6eeff]">
              <span className="w-2 h-2 rounded-full bg-[#6d7b6c] animate-bounce"></span>
              <span className="w-2 h-2 rounded-full bg-[#6d7b6c] animate-bounce [animation-delay:0.2s]"></span>
              <span className="w-2 h-2 rounded-full bg-[#6d7b6c] animate-bounce [animation-delay:0.4s]"></span>
              <span className="text-[11px] text-[#6d7b6c] font-medium ml-1">CluckAI sedang berpikir...</span>
            </div>
          </div>
        )}
        <div ref={chatEndRef} className="h-4 shrink-0" />
      </div>

      {/* Pinned Bottom Input & Suggestion Dock (Always Fixed at Bottom) */}
      <div className="shrink-0 w-full bg-white/95 backdrop-blur-md pt-2 pb-3 px-4 border-t border-[#e6eeff] z-30 shadow-[0_-4px_16px_rgba(0,0,0,0.05)]">
        <div className="max-w-4xl mx-auto w-full">
          
          {/* Offline Warning Notice tepat di atas input */}
          {!isOnline && (
            <div className="mb-2 p-2 rounded-xl bg-amber-50 text-amber-900 border border-amber-200 text-center text-[11px] font-bold flex items-center justify-center gap-1.5 shadow-2xs">
              <span className="material-symbols-outlined text-[15px] text-amber-700">wifi_off</span>
              <span>Offline: tidak dapat menggunakan fitur AI. Sambungkan koneksi internet untuk mengobrol.</span>
            </div>
          )}

          {/* Quick Reply Suggestion Chips */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-2">
            {quickPrompts.map((q, idx) => (
              <button
                key={idx}
                disabled={!isOnline}
                onClick={() => {
                  if (!isOnline) {
                    showToast('Offline: tidak dapat menggunakan fitur AI');
                    return;
                  }
                  handleSendMessage(q.prompt);
                }}
                className={`quick-chip shrink-0 px-3 py-1 rounded-full text-[#121c2a] border border-[#e6eeff] transition-all flex items-center gap-1.5 ${
                  isOnline
                    ? 'bg-[#eff4ff] hover:bg-[#d9e7ff] active:scale-95 cursor-pointer'
                    : 'bg-slate-100 opacity-60 cursor-not-allowed'
                }`}
              >
                <span className="material-symbols-outlined text-[15px] text-[#006e2f]">
                  {q.icon}
                </span>
                <span className="font-label-md text-[11px] font-semibold">{q.label}</span>
              </button>
            ))}
          </div>

          {/* Input Box Bar */}
          <form
            onSubmit={(e) => { e.preventDefault(); handleSendMessage(); }}
            className={`w-full flex items-center gap-2 rounded-full p-1.5 border transition-all ${
              isOnline ? 'bg-[#eff4ff] border-[#e6eeff]' : 'bg-slate-100 border-slate-300 opacity-75'
            }`}
          >
            <button
              type="button"
              disabled={!isOnline}
              aria-label="Unggah foto label atau bahan"
              className="w-9 h-9 rounded-full flex items-center justify-center text-[#6d7b6c] hover:text-[#121c2a] hover:bg-white transition-colors shrink-0 disabled:opacity-40"
            >
              <span className="material-symbols-outlined text-[19px]">add_photo_alternate</span>
            </button>

            <input
              type="text"
              disabled={!isOnline}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={isOnline ? "Tanya nutrisi atau ganti bahan (AI)..." : "Offline: tidak dapat menggunakan fitur AI"}
              className="flex-1 bg-transparent text-[#121c2a] placeholder:text-[#6d7b6c] text-[13px] font-body-md outline-none px-1 disabled:cursor-not-allowed"
            />

            <button
              type="button"
              disabled={!isOnline}
              aria-label="Input Suara"
              className="w-9 h-9 rounded-full flex items-center justify-center text-[#6d7b6c] hover:text-[#121c2a] hover:bg-white transition-colors shrink-0 disabled:opacity-40"
            >
              <span className="material-symbols-outlined text-[19px]">mic</span>
            </button>

            <button
              type="submit"
              disabled={!isOnline || !inputText.trim() || isTyping}
              aria-label="Kirim Pesan"
              title={!isOnline ? "Offline: tidak dapat menggunakan fitur AI" : "Kirim Pesan"}
              className={`w-9 h-9 rounded-full flex items-center justify-center shadow-xs transition-all shrink-0 ${
                isOnline && inputText.trim() && !isTyping
                  ? 'bg-[#22c55e] text-white hover:bg-[#006e2f] active:scale-95 cursor-pointer'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed'
              }`}
            >
              <span className="material-symbols-outlined text-[17px] ml-0.5">send</span>
            </button>
          </form>
        </div>
      </div>

      {/* Modal Pengaturan Gemini API Key */}
      {showApiKeyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4 animate-fadeIn">
          <div className="bg-white rounded-[24px] max-w-md w-full p-6 shadow-2xl border border-slate-100 flex flex-col gap-4 animate-scaleUp">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-full bg-[#7cf994]/40 text-[#006e2f] flex items-center justify-center">
                  <span className="material-symbols-outlined text-[22px]">key</span>
                </div>
                <div>
                  <h3 className="font-bold text-[15px] text-[#121c2a]">Google Gemini API Key</h3>
                  <p className="text-[11px] text-[#6d7b6c]">Hubungkan model AI generatif untuk konsultasi pakan</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowApiKeyModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="flex flex-col gap-2 text-[12px]">
              <label className="font-bold text-[#121c2a]">API Key Gemini:</label>
              <input
                type="password"
                value={customKeyInput}
                onChange={(e) => setCustomKeyInput(e.target.value)}
                placeholder="Masukkan API Key (AIzaSy...)"
                className="w-full px-3 py-2 rounded-[12px] bg-slate-50 border border-slate-200 text-[#121c2a] text-[12px] font-mono outline-none focus:border-[#006e2f]"
              />
              <div className="flex items-center justify-between text-[11px] text-[#6d7b6c] mt-0.5">
                <span>Belum punya key?</span>
                <a
                  href="https://aistudio.google.com/app/apikey"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#006e2f] hover:underline font-bold flex items-center gap-1"
                >
                  <span>Dapatkan Gratis di Google AI Studio</span>
                  <span className="material-symbols-outlined text-[14px]">open_in_new</span>
                </a>
              </div>
              <p className="text-[10px] text-[#6d7b6c] leading-relaxed">
                Kunci ini disimpan aman di browser Anda dan langsung menghubungkan model Gemini 2.5 Flash untuk analisis ilmiah dan konsultasi pakan mandiri tanpa batas.
              </p>
            </div>

            <div className="flex items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowApiKeyModal(false)}
                className="flex-1 py-2 rounded-full bg-slate-100 text-slate-700 text-[12px] font-bold hover:bg-slate-200 transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveApiKey}
                className="flex-1 py-2 rounded-full bg-[#006e2f] text-white text-[12px] font-bold hover:bg-[#005524] transition-colors shadow-xs"
              >
                Simpan Key
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-20 right-6 z-50 bg-[#121c2a] text-white px-4 py-2.5 rounded-full shadow-2xl border border-slate-700 text-[12px] font-semibold flex items-center gap-2 animate-fadeIn">
          <span className="material-symbols-outlined text-[#7cf994] text-[18px]">info</span>
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
};
