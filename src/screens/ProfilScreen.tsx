import React, { useState } from 'react';
import { BUDI_AVATAR_URL } from '../components/Header';
import type { UserAccount, UserRole } from '../hooks/useAuth';

interface ProfilScreenProps {
  onOpenPresets: () => void;
  onOpenStock: () => void;
  onOpenCalibration: () => void;
  onOpenSNIGuide: () => void;
  onContactSupport: () => void;
  users?: UserAccount[];
  currentUser?: UserAccount | null;
  onAddUser?: (user: Omit<UserAccount, 'id' | 'createdAt'>) => { success: boolean; message?: string };
  onUpdateUser?: (id: string, patch: Partial<UserAccount>) => { success: boolean; message?: string };
  onDeleteUser?: (id: string) => { success: boolean; message?: string };
  onLogout?: () => void;
  sessionExpiresAt?: number | null;
}

export const ProfilScreen: React.FC<ProfilScreenProps> = ({
  onOpenPresets,
  onOpenStock,
  onOpenCalibration,
  onOpenSNIGuide,
  onContactSupport,
  users = [],
  currentUser,
  onAddUser,
  onUpdateUser,
  onDeleteUser,
  onLogout,
  sessionExpiresAt,
}) => {
  const isPengunjung = currentUser?.role === 'Pengunjung';

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'Semua' | 'Admin' | 'Peternak' | 'Pengunjung'>('Semua');

  // Password visibility set
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});

  // Modal State
  const [showUserModal, setShowUserModal] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [editingUserId, setEditingUserId] = useState<string | null>(null);

  // Form Fields
  const [formFullName, setFormFullName] = useState('');
  const [formUsername, setFormUsername] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formRole, setFormRole] = useState<UserRole>('Peternak');
  const [formError, setFormError] = useState<string | null>(null);

  // Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  const togglePasswordVisibility = (id: string) => {
    setVisiblePasswords((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Open Create Modal
  const handleOpenCreate = () => {
    setModalMode('create');
    setEditingUserId(null);
    setFormFullName('');
    setFormUsername('');
    setFormPassword('');
    setFormRole('Peternak');
    setFormError(null);
    setShowUserModal(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (user: UserAccount) => {
    setModalMode('edit');
    setEditingUserId(user.id);
    setFormFullName(user.fullName);
    setFormUsername(user.username);
    setFormPassword(user.password);
    setFormRole(user.role);
    setFormError(null);
    setShowUserModal(true);
  };

  // Submit Modal Form
  const handleSaveUser = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!formFullName.trim() || !formUsername.trim() || !formPassword.trim()) {
      setFormError('Semua kolom (Nama, Username, Password) wajib diisi!');
      return;
    }

    if (modalMode === 'create' && onAddUser) {
      const res = onAddUser({
        fullName: formFullName.trim(),
        username: formUsername.trim(),
        password: formPassword.trim(),
        role: formRole,
      });

      if (!res.success) {
        setFormError(res.message || 'Gagal menambahkan user');
        return;
      }

      showToast(`User "${formUsername}" berhasil ditambahkan`);
      setShowUserModal(false);
    } else if (modalMode === 'edit' && editingUserId && onUpdateUser) {
      const res = onUpdateUser(editingUserId, {
        fullName: formFullName.trim(),
        username: formUsername.trim(),
        password: formPassword.trim(),
        role: formRole,
      });

      if (!res.success) {
        setFormError(res.message || 'Gagal mengubah user');
        return;
      }

      showToast(`Data user "${formUsername}" diperbarui`);
      setShowUserModal(false);
    }
  };

  // Delete User
  const handleDeleteUser = (user: UserAccount) => {
    if (!onDeleteUser) return;

    if (confirm(`Hapus akun user "${user.username}" (${user.fullName})?`)) {
      const res = onDeleteUser(user.id);
      if (!res.success) {
        alert(res.message || 'Gagal menghapus user');
      } else {
        showToast(`User "${user.username}" telah dihapus`);
      }
    }
  };

  // Filtered Users
  const filteredUsers = users.filter((u) => {
    const q = searchQuery.toLowerCase().trim();
    const matchQuery = !q || u.fullName.toLowerCase().includes(q) || u.username.toLowerCase().includes(q);
    const matchRole = roleFilter === 'Semua' || u.role === roleFilter;
    return matchQuery && matchRole;
  });

  // Calculate session remaining time
  const formatExpiryTime = () => {
    if (!sessionExpiresAt) return '1 Jam';
    const diffMs = sessionExpiresAt - Date.now();
    if (diffMs <= 0) return 'Kedaluwarsa';
    const minutes = Math.ceil(diffMs / (60 * 1000));
    return `${minutes} menit lagi`;
  };

  return (
    <div className="flex-1 min-h-0 w-full overflow-y-auto phone-scrollbar px-4 sm:px-6 lg:px-8 pb-28 md:pb-12 pt-3 flex flex-col overscroll-contain">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-4 right-4 z-50 bg-[#006e2f] text-white px-4 py-2.5 rounded-full shadow-lg text-[13px] font-bold flex items-center gap-2 animate-fadeIn">
          <span className="material-symbols-outlined text-[18px]">check_circle</span>
          <span>{toastMessage}</span>
        </div>
      )}

      <div className="max-w-6xl mx-auto w-full flex flex-col gap-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Profile, IoT Device, Account */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            {/* Farmer Profile Header */}
            <div className="bg-white rounded-[24px] p-4 sm:p-5 shadow-xs border border-[#e5e7eb] flex flex-col gap-3 relative overflow-hidden">
              <div className="absolute -top-12 -right-12 w-28 h-28 bg-[#7cf994]/20 rounded-full blur-xl pointer-events-none"></div>

              <div className="flex items-center gap-3.5">
                <div className="relative shrink-0">
                  <img
                    alt={currentUser?.fullName || 'Budi Santoso'}
                    src={BUDI_AVATAR_URL}
                    className="w-16 h-16 rounded-full object-cover shadow-xs border-2 border-white"
                  />
                  <div className="absolute -bottom-1 -right-1 bg-white rounded-full p-0.5 shadow-xs">
                    <span
                      className="material-symbols-outlined text-[#006e2f] text-[18px]"
                      style={{ fontVariationSettings: "'FILL' 1" }}
                    >
                      verified
                    </span>
                  </div>
                </div>

                <div className="flex flex-col min-w-0 flex-1">
                  <h2 className="font-headline-sm text-[17px] text-[#121c2a] font-bold truncate">
                    {currentUser?.fullName || 'Budi Santoso'}
                  </h2>
                  <p className="font-body-sm text-[12px] text-[#6d7b6c] truncate">
                    @{currentUser?.username || 'admin'} • {currentUser?.role || 'Admin'}
                  </p>
                  <div className="mt-1 flex items-center gap-1 bg-[#7cf994]/30 px-2.5 py-0.5 rounded-full w-fit">
                    <span
                      className="material-symbols-outlined text-[#006e2f] text-[13px]"
                      style={{ fontVariationSettings: "'FILL' 1" }}
                    >
                      shield
                    </span>
                    <span className="font-label-sm text-[10px] text-[#006e2f] font-bold">
                      {currentUser?.role === 'Admin'
                        ? 'Admin Kandang Penuh'
                        : currentUser?.role === 'Pengunjung'
                        ? 'Akses Pengunjung'
                        : 'Peternak Terdaftar'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Session Tag */}
              <div className="flex items-center justify-between bg-[#eff4ff] px-3 py-2 rounded-[14px] text-[#3d4a3d] border border-[#e6eeff]">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                  <span className="material-symbols-outlined text-[#006e2f] text-[16px]">schedule</span>
                  <span>Sisa Sesi: <strong>{formatExpiryTime()}</strong></span>
                </div>
                <span className="text-[10px] bg-white px-2 py-0.5 rounded-full text-[#006e2f] font-bold border border-[#e6eeff]">
                  Sesi 1 Jam
                </span>
              </div>
            </div>

            {/* IoT Hardware Connection Card */}
            <div className="bg-white rounded-[24px] p-4 sm:p-5 shadow-xs border border-[#e5e7eb] flex flex-col gap-3 relative overflow-hidden">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-[12px] bg-[#7cf994]/30 flex items-center justify-center text-[#006e2f]">
                    <span className="material-symbols-outlined text-[19px]">memory</span>
                  </div>
                  <h3 className="font-title-md text-[14px] text-[#121c2a] font-bold">
                    Koneksi Mesin Mixer &amp; Dispenser
                  </h3>
                </div>
                <span className="bg-[#eff4ff] text-[#3d4a3d] px-2 py-0.5 rounded-full font-label-sm text-[10px] font-bold border border-[#e6eeff]">
                  ESP32 IoT
                </span>
              </div>

              <div className="bg-[#eff4ff] p-3 rounded-[16px] flex flex-col gap-2 border border-[#e6eeff]">
                <div className="flex items-center justify-between">
                  <span className="font-label-md text-[12px] text-[#121c2a] font-bold">
                    ESP32 Auto-Mixer v2.1
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#22c55e] opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-[#22c55e]"></span>
                    </span>
                    <span className="font-label-sm text-[11px] text-[#006e2f] font-bold">Terhubung</span>
                  </div>
                </div>
                <p className="font-body-sm text-[11px] text-[#6d7b6c] flex items-center gap-1">
                  <span className="material-symbols-outlined text-[15px] text-[#6d7b6c]">wifi</span>
                  SSID: cluckfeed • http://cluckfeed.local
                </p>
              </div>

              {/* Actions */}
              <div className="flex gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={onOpenCalibration}
                  className="flex-1 py-2.5 px-3 rounded-full bg-[#eff4ff] text-[#006e2f] font-label-md text-[12px] font-bold flex items-center justify-center gap-1.5 hover:bg-[#e6eeff] active:scale-95 transition-all border border-[#e6eeff] cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">tune</span>
                  <span>Kalibrasi Alat</span>
                </button>
              </div>
            </div>

            {/* Group: Akun & Logout */}
            <div className="flex flex-col gap-1.5">
              <span className="font-label-md text-[11px] text-[#6d7b6c] px-1 font-bold uppercase tracking-wider">
                Keamanan &amp; Sesi
              </span>
              <div className="bg-white rounded-[22px] shadow-xs border border-[#e5e7eb] overflow-hidden flex flex-col">
                <button
                  type="button"
                  onClick={() => {
                    if (confirm('Keluar dari sesi akun saat ini?')) {
                      if (onLogout) onLogout();
                    }
                  }}
                  className="w-full flex items-center justify-between p-3.5 hover:bg-red-50 active:bg-red-100 transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-[14px] bg-[#ffdad6] flex items-center justify-center text-[#ba1a1a] shrink-0">
                      <span className="material-symbols-outlined text-[22px]">logout</span>
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="font-label-lg text-[13px] text-[#ba1a1a] font-bold truncate">
                        Keluar Akun (Logout)
                      </span>
                      <span className="font-body-sm text-[11px] text-[#ba1a1a]/80 truncate">
                        Kunci kembali akses sistem
                      </span>
                    </div>
                  </div>
                  <span className="material-symbols-outlined text-[#ba1a1a] text-[20px] shrink-0">arrow_forward</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Settings & Shortcuts */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            {/* Group: Pengaturan Formulasi */}
            <div className="flex flex-col gap-1.5">
              <span className="font-label-md text-[11px] text-[#6d7b6c] px-1 font-bold uppercase tracking-wider">
                Fitur &amp; Konfigurasi
              </span>
              <div className="bg-white rounded-[22px] shadow-xs border border-[#e5e7eb] overflow-hidden flex flex-col">
                <button
                  type="button"
                  onClick={onOpenPresets}
                  className="flex items-center justify-between p-3.5 hover:bg-[#eff4ff]/60 active:bg-[#eff4ff] transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-[14px] bg-[#7cf994]/30 flex items-center justify-center text-[#006e2f] shrink-0">
                      <span className="material-symbols-outlined text-[22px]">adjust</span>
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="font-label-lg text-[13px] text-[#121c2a] font-bold truncate">
                        Target &amp; Preset Nutrisi
                      </span>
                      <span className="font-body-sm text-[11px] text-[#6d7b6c] truncate">
                        Kelola preset aktif (Broiler &amp; Layer)
                      </span>
                    </div>
                  </div>
                  <span className="material-symbols-outlined text-[#6d7b6c] text-[20px] shrink-0">chevron_right</span>
                </button>

                <div className="h-[1px] bg-[#f0f4ff] mx-3"></div>

                <button
                  type="button"
                  onClick={onOpenStock}
                  className="flex items-center justify-between p-3.5 hover:bg-[#eff4ff]/60 active:bg-[#eff4ff] transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-[14px] bg-[#7cf994]/30 flex items-center justify-center text-[#006e2f] shrink-0">
                      <span className="material-symbols-outlined text-[22px]">inventory_2</span>
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="font-label-lg text-[13px] text-[#121c2a] font-bold truncate">
                        Stok &amp; Gudang Bahan Pakan
                      </span>
                      <span className="font-body-sm text-[11px] text-[#6d7b6c] truncate">
                        Kelola sisa stok &amp; harga bahan lokal
                      </span>
                    </div>
                  </div>
                  <span className="material-symbols-outlined text-[#6d7b6c] text-[20px] shrink-0">chevron_right</span>
                </button>

                <div className="h-[1px] bg-[#f0f4ff] mx-3"></div>

                <button
                  type="button"
                  onClick={onOpenSNIGuide}
                  className="flex items-center justify-between p-3.5 hover:bg-[#eff4ff]/60 active:bg-[#eff4ff] transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-[14px] bg-[#7cf994]/30 flex items-center justify-center text-[#006e2f] shrink-0">
                      <span className="material-symbols-outlined text-[22px]">menu_book</span>
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="font-label-lg text-[13px] text-[#121c2a] font-bold truncate">
                        Panduan &amp; Standar SNI Pakan
                      </span>
                      <span className="font-body-sm text-[11px] text-[#6d7b6c] truncate">
                        SNI 01-3930-2006 &amp; tips formulasi
                      </span>
                    </div>
                  </div>
                  <span className="material-symbols-outlined text-[#6d7b6c] text-[20px] shrink-0">chevron_right</span>
                </button>
              </div>
            </div>

            {/* Quick Support */}
            <div className="bg-[#eff4ff] rounded-[22px] p-4 border border-[#e6eeff] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-[14px] bg-white text-[#006e2f] flex items-center justify-center shadow-xs">
                  <span className="material-symbols-outlined text-[22px]">support_agent</span>
                </div>
                <div>
                  <h4 className="text-[13px] font-bold text-[#121c2a]">Pusat Bantuan &amp; WhatsApp CS</h4>
                  <p className="text-[11px] text-[#6d7b6c]">Konsultasi mesin IoT &amp; formulasi</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onContactSupport}
                className="px-4 py-2 rounded-full bg-[#006e2f] text-white text-[12px] font-bold hover:bg-[#005524] transition-all cursor-pointer"
              >
                Kontak
              </button>
            </div>
          </div>
        </div>

        {/* ================= SECTION MANAJEMEN PENGGUNA (USER CRUD TABLE) ================= */}
        {isPengunjung ? (
          <div className="bg-white rounded-[24px] p-4 sm:p-5 shadow-xs border border-[#e5e7eb] flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-[14px] bg-slate-100 text-slate-500 flex items-center justify-center shrink-0 border border-slate-200">
              <span className="material-symbols-outlined text-[22px]">lock</span>
            </div>
            <div className="flex flex-col">
              <h4 className="text-[13px] font-bold text-[#121c2a]">Manajemen Pengguna Dibatasi</h4>
              <p className="text-[11px] text-[#6d7b6c]">
                Akun dengan hak akses <strong>Pengunjung</strong> tidak memiliki izin untuk melihat dan mengelola data pengguna sistem.
              </p>
            </div>
          </div>
        ) : (
          <section className="bg-white rounded-[24px] p-4 sm:p-6 shadow-xs border border-[#e5e7eb] flex flex-col gap-4">
            {/* Header Section */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-[14px] bg-[#7cf994]/25 text-[#006e2f] flex items-center justify-center shrink-0 border border-[#7cf994]/40">
                  <span className="material-symbols-outlined text-[22px]">group</span>
                </div>
                <div className="flex flex-col">
                  <div className="flex items-center gap-2">
                    <h3 className="text-[16px] font-black text-[#121c2a]">
                      Manajemen Pengguna (User CRUD)
                    </h3>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#eff4ff] text-[#006e2f] text-[11px] font-bold border border-[#e6eeff]">
                      {users.length} Akun
                    </span>
                  </div>
                  <p className="text-[12px] text-[#6d7b6c]">
                    Kelola akun pengguna yang berhak login ke sistem CluckFeed (tanpa pendaftaran publik).
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleOpenCreate}
                className="self-start sm:self-auto h-10 px-4 rounded-full bg-[#006e2f] hover:bg-[#005524] active:scale-95 text-white text-[12px] font-bold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[17px]">person_add</span>
                <span>+ Tambah Pengguna</span>
              </button>
            </div>

            {/* Search & Filter Toolbar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[#6d7b6c] text-[18px]">
                  search
                </span>
                <input
                  type="text"
                  placeholder="Cari nama atau username..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-full bg-[#f8f9ff] text-[12px] text-[#121c2a] placeholder-[#6d7b6c] border border-[#e6eeff] focus:outline-none focus:border-[#006e2f] font-medium"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto phone-scrollbar pb-1 sm:pb-0">
                {(['Semua', 'Admin', 'Peternak', 'Pengunjung'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRoleFilter(r)}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                      roleFilter === r
                        ? 'bg-[#006e2f] text-white shadow-2xs'
                        : 'bg-[#eff4ff] text-[#6d7b6c] hover:text-[#121c2a]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
            </div>
          </div>

          {/* Users Table */}
          <div className="overflow-x-auto phone-scrollbar rounded-[18px] border border-[#e6eeff]">
            <table className="w-full text-left text-[12px]">
              <thead className="bg-[#eff4ff] text-[#6d7b6c] font-bold border-b border-[#e6eeff] select-none">
                <tr>
                  <th className="py-2.5 px-3 w-10 text-center">No</th>
                  <th className="py-2.5 px-3">Nama Lengkap</th>
                  <th className="py-2.5 px-3">Username</th>
                  <th className="py-2.5 px-3">Role</th>
                  <th className="py-2.5 px-3">Password</th>
                  <th className="py-2.5 px-3">Dibuat</th>
                  <th className="py-2.5 px-3 text-center w-24">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0f4ff]">
                {filteredUsers.length > 0 ? (
                  filteredUsers.map((u, idx) => {
                    const isCurrent = currentUser?.id === u.id;
                    const isPassVisible = !!visiblePasswords[u.id];

                    return (
                      <tr key={u.id} className="hover:bg-[#f8f9ff] transition-colors">
                        <td className="py-3 px-3 text-center text-slate-400 font-mono">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-full bg-[#7cf994]/30 text-[#006e2f] flex items-center justify-center font-bold text-[11px]">
                              {u.fullName.charAt(0).toUpperCase()}
                            </div>
                            <div className="flex flex-col">
                              <span className="font-bold text-[#121c2a] flex items-center gap-1.5">
                                {u.fullName}
                                {isCurrent && (
                                  <span className="px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-extrabold uppercase">
                                    Akun Anda
                                  </span>
                                )}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono text-[#006e2f] font-semibold">
                          @{u.username}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              u.role === 'Admin'
                                ? 'bg-[#7cf994]/40 text-[#007230]'
                                : u.role === 'Pengunjung'
                                ? 'bg-slate-100 text-slate-700'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {u.role}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-slate-700 bg-slate-50 px-2 py-0.5 rounded border border-slate-200">
                              {isPassVisible ? u.password : '••••••••'}
                            </span>
                            <button
                              type="button"
                              onClick={() => togglePasswordVisibility(u.id)}
                              className="text-slate-400 hover:text-slate-700 p-0.5"
                              title={isPassVisible ? 'Sembunyikan password' : 'Lihat password'}
                            >
                              <span className="material-symbols-outlined text-[16px]">
                                {isPassVisible ? 'visibility_off' : 'visibility'}
                              </span>
                            </button>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-[#6d7b6c] text-[11px]">
                          {u.createdAt}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(u)}
                              className="w-7 h-7 rounded-full bg-[#eff4ff] hover:bg-[#e6eeff] text-[#006e2f] flex items-center justify-center transition-colors cursor-pointer"
                              title="Edit User"
                            >
                              <span className="material-symbols-outlined text-[15px]">edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteUser(u)}
                              disabled={isCurrent}
                              className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                                isCurrent
                                  ? 'bg-slate-100 text-slate-300 cursor-not-allowed'
                                  : 'bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer'
                              }`}
                              title={isCurrent ? 'Tidak bisa menghapus akun sendiri' : 'Hapus User'}
                            >
                              <span className="material-symbols-outlined text-[15px]">delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-[#6d7b6c]">
                      Tidak ada pengguna yang cocok dengan pencarian.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
        )}

        {/* App Version Footer */}
        <div className="flex flex-col items-center justify-center text-center pt-2 pb-2">
          <div className="flex items-center gap-1.5 text-[#6d7b6c]">
            <span className="material-symbols-outlined text-[16px] text-[#006e2f]">eco</span>
            <span className="font-label-sm text-[11px] font-bold text-[#121c2a]">CluckFeed v1.4.0</span>
          </div>
          <p className="font-body-sm text-[11px] text-[#6d7b6c] mt-0.5">
            Dibuat dengan bangga untuk Peternak Indonesia • Siap Deploy Vercel
          </p>
        </div>
      </div>

      {/* ================= MODAL TAMBAH / EDIT PENGGUNA ================= */}
      {showUserModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-fadeIn">
          <div className="bg-white rounded-[24px] max-w-md w-full p-5 sm:p-6 shadow-2xl border border-slate-200 flex flex-col gap-4">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-[12px] bg-[#7cf994]/30 text-[#006e2f] flex items-center justify-center">
                  <span className="material-symbols-outlined text-[18px]">
                    {modalMode === 'create' ? 'person_add' : 'manage_accounts'}
                  </span>
                </div>
                <div>
                  <h3 className="font-bold text-[15px] text-[#121c2a]">
                    {modalMode === 'create' ? 'Tambah Pengguna Baru' : 'Edit Data Pengguna'}
                  </h3>
                  <p className="text-[11px] text-[#6d7b6c]">
                    Akun ini dapat digunakan untuk login ke sistem
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowUserModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:text-slate-800 flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            {/* Error Alert */}
            {formError && (
              <div className="p-2.5 rounded-[12px] bg-red-50 text-red-700 text-[11px] font-semibold border border-red-200">
                {formError}
              </div>
            )}

            {/* Modal Form */}
            <form onSubmit={handleSaveUser} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-bold text-[#121c2a]">Nama Lengkap</label>
                <input
                  type="text"
                  placeholder="Contoh: Pak Budi Santoso"
                  value={formFullName}
                  onChange={(e) => setFormFullName(e.target.value)}
                  className="px-3.5 py-2 rounded-[14px] bg-[#f8f9ff] border border-[#e6eeff] text-[12px] text-[#121c2a] outline-none focus:border-[#006e2f]"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-bold text-[#121c2a]">Username</label>
                <input
                  type="text"
                  placeholder="Contoh: budi_kandang"
                  value={formUsername}
                  onChange={(e) => setFormUsername(e.target.value)}
                  autoCapitalize="none"
                  className="px-3.5 py-2 rounded-[14px] bg-[#f8f9ff] border border-[#e6eeff] text-[12px] text-[#121c2a] outline-none focus:border-[#006e2f] font-mono"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-bold text-[#121c2a]">Password</label>
                <input
                  type="text"
                  placeholder="Masukkan password akun"
                  value={formPassword}
                  onChange={(e) => setFormPassword(e.target.value)}
                  className="px-3.5 py-2 rounded-[14px] bg-[#f8f9ff] border border-[#e6eeff] text-[12px] text-[#121c2a] outline-none focus:border-[#006e2f] font-mono"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-bold text-[#121c2a]">Hak Akses (Role)</label>
                <select
                  value={formRole}
                  onChange={(e) => setFormRole(e.target.value as any)}
                  className="px-3 py-2 rounded-[14px] bg-[#f8f9ff] border border-[#e6eeff] text-[12px] text-[#121c2a] outline-none focus:border-[#006e2f]"
                >
                  <option value="Admin">Admin (Akses Penuh &amp; Kelola User)</option>
                  <option value="Peternak">Peternak (Monitoring &amp; Formulasi Pakan)</option>
                  <option value="Pengunjung">Pengunjung (Hanya Lihat / Akses Terbatas)</option>
                </select>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2 pt-2 border-t border-slate-100 mt-2">
                <button
                  type="button"
                  onClick={() => setShowUserModal(false)}
                  className="flex-1 py-2.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-[12px] font-bold transition-all cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-full bg-[#006e2f] hover:bg-[#005524] text-white text-[12px] font-bold shadow-xs transition-all cursor-pointer flex items-center justify-center gap-1"
                >
                  <span className="material-symbols-outlined text-[16px]">check</span>
                  <span>Simpan Pengguna</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
