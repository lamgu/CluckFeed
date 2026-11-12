import React, { useState } from 'react';
import { CLUCKFEED_LOGO_URL } from '../components/Header';

interface LoginScreenProps {
  onLogin: (username: string, pass: string) => { success: boolean; message?: string };
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLogin }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!username.trim() || !password.trim()) {
      setErrorMessage('Silakan masukkan username dan password.');
      return;
    }

    setIsLoading(true);

    setTimeout(() => {
      const res = onLogin(username, password);
      setIsLoading(false);
      if (!res.success) {
        setErrorMessage(res.message || 'Login gagal');
      }
    }, 400);
  };

  return (
    <div className="min-h-screen h-[100dvh] w-full bg-[#f8f9ff] flex flex-col justify-between p-4 sm:p-6 overflow-y-auto phone-scrollbar">
      {/* Spacer for centering */}
      <div />

      {/* Main Card */}
      <div className="w-full max-w-md mx-auto my-auto py-6 animate-fadeIn">
        <div className="bg-white rounded-[28px] p-6 sm:p-8 shadow-sm border border-[#e5e7eb] flex flex-col gap-6">
          {/* Brand Header */}
          <div className="flex flex-col items-center text-center gap-2">
            <div className="w-16 h-16 rounded-[22px] bg-[#7cf994]/25 p-2 flex items-center justify-center border border-[#7cf994]/40 shadow-xs mb-1">
              <img
                src={CLUCKFEED_LOGO_URL}
                alt="CluckFeed Logo"
                className="w-12 h-12 object-contain"
              />
            </div>
            <div>
              <h1 className="text-[22px] sm:text-[24px] font-black text-[#121c2a] tracking-tight">
                Masuk ke CluckFeed
              </h1>
              <p className="text-[12px] sm:text-[13px] text-[#6d7b6c] mt-0.5">
                Sistem Formulasi Pakan &amp; IoT Mixer Kandang
              </p>
            </div>
          </div>

          {/* Error Alert */}
          {errorMessage && (
            <div className="p-3 rounded-[16px] bg-red-50 border border-red-200 text-red-800 text-[12px] font-semibold flex items-center gap-2 animate-fadeIn">
              <span className="material-symbols-outlined text-red-600 text-[18px] shrink-0">
                error
              </span>
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {/* Input Username */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[12px] font-bold text-[#121c2a] px-1">
                Username
              </label>
              <div className="flex items-center gap-2.5 bg-[#eff4ff] border border-[#e6eeff] focus-within:border-[#006e2f] focus-within:bg-white rounded-[16px] px-3.5 py-2.5 transition-all">
                <span className="material-symbols-outlined text-[#6d7b6c] text-[20px] shrink-0">
                  person
                </span>
                <input
                  type="text"
                  placeholder="Masukkan username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoCapitalize="none"
                  autoCorrect="off"
                  className="w-full bg-transparent text-[13px] text-[#121c2a] placeholder-[#6d7b6c] font-medium outline-none"
                />
              </div>
            </div>

            {/* Input Password */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[12px] font-bold text-[#121c2a] px-1">
                Password
              </label>
              <div className="flex items-center gap-2.5 bg-[#eff4ff] border border-[#e6eeff] focus-within:border-[#006e2f] focus-within:bg-white rounded-[16px] px-3.5 py-2.5 transition-all">
                <span className="material-symbols-outlined text-[#6d7b6c] text-[20px] shrink-0">
                  key
                </span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Masukkan password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-transparent text-[13px] text-[#121c2a] placeholder-[#6d7b6c] font-medium outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="text-[#6d7b6c] hover:text-[#121c2a] transition-colors p-1"
                >
                  <span className="material-symbols-outlined text-[19px]">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </div>

            {/* Session Info */}
            <div className="flex items-center gap-2 bg-[#f8f9ff] p-2.5 rounded-[14px] border border-[#e6eeff] text-[#6d7b6c] text-[11px]">
              <span className="material-symbols-outlined text-[#006e2f] text-[16px]">schedule</span>
              <span>Sesi login aktif otomatis selama <strong>1 jam</strong>.</span>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isLoading}
              className="mt-1 w-full h-12 rounded-full bg-[#006e2f] hover:bg-[#005524] active:scale-95 text-white text-[13px] font-extrabold flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all cursor-pointer disabled:opacity-60"
            >
              {isLoading ? (
                <>
                  <span className="material-symbols-outlined text-[20px] animate-spin">
                    progress_activity
                  </span>
                  <span>Memverifikasi Akun...</span>
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-[19px]">login</span>
                  <span>Masuk ke Sistem</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>

      {/* Footer */}
      <div className="w-full text-center text-[11px] text-[#6d7b6c] py-2">
        <span>CluckFeed IoT System &copy; 2026 • Peternak Unggas Mandiri</span>
      </div>
    </div>
  );
};
