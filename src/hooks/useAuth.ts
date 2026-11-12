import { useState, useEffect, useCallback } from 'react';

export type UserRole = 'Admin' | 'Pengunjung' | 'Peternak';

export interface UserAccount {
  id: string;
  username: string;
  password: string;
  fullName: string;
  role: UserRole;
  createdAt: string;
}

export interface AuthSession {
  user: UserAccount;
  expiresAt: number; // Timestamp in milliseconds
}

const USERS_STORAGE_KEY = 'cluckfeed_users_store';
const SESSION_STORAGE_KEY = 'cluckfeed_auth_session';
export const SESSION_DURATION_MS = 60 * 60 * 1000; // 1 jam (60 menit)

const DEFAULT_USERS: UserAccount[] = [
  {
    id: 'user-admin',
    username: 'admin',
    password: 'cluckfeed123',
    fullName: 'Pak Budi (Admin Kandang)',
    role: 'Admin',
    createdAt: '12 Nov 2026',
  },
  {
    id: 'user-pengunjung',
    username: 'pengunjung',
    password: 'pengunjung123',
    fullName: 'Tamu Pengunjung',
    role: 'Pengunjung',
    createdAt: '12 Nov 2026',
  },
];

export function useAuth() {
  // 1. Load users from localStorage or default (dengan migrasi otomatis Operator -> Pengunjung)
  const [users, setUsers] = useState<UserAccount[]>(() => {
    try {
      const saved = localStorage.getItem(USERS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((u: any) => ({
            ...u,
            role: u.role === 'Operator' ? 'Pengunjung' : (u.role as UserRole),
          }));
        }
      }
    } catch (e) {
      console.warn('Failed to parse users from localStorage', e);
    }
    return DEFAULT_USERS;
  });

  // 2. Load active session from localStorage
  const [session, setSession] = useState<AuthSession | null>(() => {
    try {
      const savedSession = localStorage.getItem(SESSION_STORAGE_KEY);
      if (savedSession) {
        const parsed: AuthSession = JSON.parse(savedSession);
        // Validasi apakah sesi masih berlaku (< 1 jam)
        if (parsed.expiresAt && Date.now() < parsed.expiresAt) {
          if (parsed.user && (parsed.user as any).role === 'Operator') {
            parsed.user.role = 'Pengunjung';
          }
          return parsed;
        } else {
          localStorage.removeItem(SESSION_STORAGE_KEY);
        }
      }
    } catch (e) {
      console.warn('Failed to parse session from localStorage', e);
    }
    return null;
  });

  // Sync users to localStorage
  const syncUsers = (newUsers: UserAccount[]) => {
    setUsers(newUsers);
    try {
      localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(newUsers));
    } catch (e) {
      console.warn('Failed to save users to localStorage', e);
    }
  };

  // Sync session to localStorage
  const syncSession = (newSession: AuthSession | null) => {
    setSession(newSession);
    try {
      if (newSession) {
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(newSession));
      } else {
        localStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch (e) {
      console.warn('Failed to save session to localStorage', e);
    }
  };

  // 3. Periodic timer to check session expiry (every 10 seconds)
  useEffect(() => {
    const timer = setInterval(() => {
      if (session) {
        if (Date.now() >= session.expiresAt) {
          // Sesi 1 jam telah berakhir
          syncSession(null);
        }
      }
    }, 10000);

    return () => clearInterval(timer);
  }, [session]);

  // Login handler
  const login = useCallback(
    (usernameInput: string, passwordInput: string): { success: boolean; message?: string } => {
      const cleanUser = usernameInput.trim().toLowerCase();
      const cleanPass = passwordInput.trim();

      const matched = users.find(
        (u) => u.username.toLowerCase() === cleanUser && u.password === cleanPass
      );

      if (!matched) {
        return {
          success: false,
          message: 'Username atau password salah. Silakan coba lagi.',
        };
      }

      // Buat sesi baru berlaku 1 jam
      const newSession: AuthSession = {
        user: matched,
        expiresAt: Date.now() + SESSION_DURATION_MS,
      };

      syncSession(newSession);
      return { success: true };
    },
    [users]
  );

  // Logout handler
  const logout = useCallback(() => {
    syncSession(null);
  }, []);

  // CRUD: Tambah user baru
  const addUser = useCallback(
    (userData: Omit<UserAccount, 'id' | 'createdAt'>): { success: boolean; message?: string } => {
      if (session?.user.role === 'Pengunjung') {
        return { success: false, message: 'Akses ditolak: Pengunjung tidak memiliki izin mengelola pengguna.' };
      }

      const cleanUser = userData.username.trim().toLowerCase();
      if (!cleanUser || !userData.password.trim() || !userData.fullName.trim()) {
        return { success: false, message: 'Semua kolom wajib diisi!' };
      }

      if (users.some((u) => u.username.toLowerCase() === cleanUser)) {
        return { success: false, message: `Username "${cleanUser}" sudah terdaftar!` };
      }

      const newUser: UserAccount = {
        ...userData,
        id: `user-${Date.now()}`,
        username: cleanUser,
        createdAt: new Date().toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }),
      };

      const updated = [...users, newUser];
      syncUsers(updated);
      return { success: true };
    },
    [users]
  );

  // CRUD: Update user
  const updateUser = useCallback(
    (id: string, patch: Partial<UserAccount>): { success: boolean; message?: string } => {
      if (session?.user.role === 'Pengunjung') {
        return { success: false, message: 'Akses ditolak: Pengunjung tidak memiliki izin mengelola pengguna.' };
      }

      const target = users.find((u) => u.id === id);
      if (!target) return { success: false, message: 'User tidak ditemukan' };

      if (patch.username) {
        const cleanUser = patch.username.trim().toLowerCase();
        if (users.some((u) => u.id !== id && u.username.toLowerCase() === cleanUser)) {
          return { success: false, message: `Username "${cleanUser}" sudah digunakan!` };
        }
      }

      const updated = users.map((u) => (u.id === id ? { ...u, ...patch } : u));
      syncUsers(updated);

      // Jika user yang diupdate adalah user yang sedang login, perbarui data sesinya
      if (session && session.user.id === id) {
        syncSession({
          ...session,
          user: { ...session.user, ...patch },
        });
      }

      return { success: true };
    },
    [users, session]
  );

  // CRUD: Hapus user
  const deleteUser = useCallback(
    (id: string): { success: boolean; message?: string } => {
      if (session?.user.role === 'Pengunjung') {
        return { success: false, message: 'Akses ditolak: Pengunjung tidak memiliki izin mengelola pengguna.' };
      }

      // Proteksi jangan sampai menghapus user yang sedang login
      if (session && session.user.id === id) {
        return { success: false, message: 'Anda tidak dapat menghapus akun Anda sendiri saat sedang login!' };
      }

      // Sisakan minimal 1 user admin
      const remainingAdmins = users.filter((u) => u.id !== id && u.role === 'Admin');
      const targetUser = users.find((u) => u.id === id);
      if (targetUser?.role === 'Admin' && remainingAdmins.length === 0) {
        return { success: false, message: 'Harus ada minimal satu akun Admin yang tersisa!' };
      }

      const updated = users.filter((u) => u.id !== id);
      syncUsers(updated);
      return { success: true };
    },
    [users, session]
  );

  return {
    currentUser: session?.user || null,
    isAuthenticated: !!session && Date.now() < session.expiresAt,
    sessionExpiresAt: session?.expiresAt || null,
    users,
    login,
    logout,
    addUser,
    updateUser,
    deleteUser,
  };
}
