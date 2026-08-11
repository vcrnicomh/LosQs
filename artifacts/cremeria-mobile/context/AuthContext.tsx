import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { apiFetch, setOn401Handler } from '@/utils/api';

export interface AuthUser {
  id: number;
  username: string;
  name: string;
  role: 'admin' | 'encargado' | 'cajero';
  active: boolean;
  createdAt: string;
}

interface AuthContextType {
  user: AuthUser | null;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AUTH_USER_KEY = '@cremeria_auth_user';

const AuthContext = createContext<AuthContextType | null>(null);

async function loadStoredUser(): Promise<AuthUser | null> {
  try {
    const raw = await AsyncStorage.getItem(AUTH_USER_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

async function storeUser(user: AuthUser): Promise<void> {
  try {
    await AsyncStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
  } catch {
    // storage failure is non-fatal
  }
}

async function clearStoredUser(): Promise<void> {
  try {
    await AsyncStorage.removeItem(AUTH_USER_KEY);
  } catch {
    // storage failure is non-fatal
  }
}

// ── Re-auth modal ─────────────────────────────────────────────────────────────

interface ReAuthModalProps {
  visible: boolean;
  username: string;
  onSuccess: () => void;
  onCancel: () => void;
}

function ReAuthModal({ visible, username, onSuccess, onCancel }: ReAuthModalProps) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  // Reset state each time the modal becomes visible
  useEffect(() => {
    if (visible) {
      setPassword('');
      setShowPassword(false);
      setError('');
      setIsLoading(false);
    }
  }, [visible]);

  const handleSubmit = async () => {
    if (!password.trim()) {
      setError('Ingresa tu contraseña.');
      return;
    }
    setIsLoading(true);
    setError('');
    try {
      await apiFetch<{ user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      onSuccess();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Contraseña incorrecta';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <View style={s.backdrop}>
        <View style={s.card}>
          {/* Icon */}
          <View style={s.iconCircle}>
            <Ionicons name="lock-closed" size={28} color="#238F8F" />
          </View>

          <Text style={s.title}>Sesión expirada</Text>
          <Text style={s.subtitle}>
            Vuelve a ingresar tu contraseña para continuar.{'\n'}Tu carrito está guardado.
          </Text>

          {/* Username (read-only) */}
          <View style={s.fieldGroup}>
            <Text style={s.label}>Usuario</Text>
            <View style={[s.inputRow, s.inputRowDisabled]}>
              <Ionicons name="person-outline" size={16} color="#94A3B8" style={s.inputIcon} />
              <Text style={s.disabledText}>{username}</Text>
            </View>
          </View>

          {/* Password */}
          <View style={s.fieldGroup}>
            <Text style={s.label}>Contraseña</Text>
            <View style={s.inputRow}>
              <Ionicons name="lock-closed-outline" size={16} color="#94A3B8" style={s.inputIcon} />
              <TextInput
                style={s.input}
                placeholder="Ingresa tu contraseña"
                placeholderTextColor="#94A3B8"
                value={password}
                onChangeText={t => { setPassword(t); setError(''); }}
                secureTextEntry={!showPassword}
                returnKeyType="done"
                onSubmitEditing={handleSubmit}
                autoFocus
                testID="reauth-password-input"
              />
              <Pressable onPress={() => setShowPassword(v => !v)} hitSlop={8} style={s.eyeBtn}>
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={16}
                  color="#94A3B8"
                />
              </Pressable>
            </View>
          </View>

          {/* Error message */}
          {error ? (
            <View style={s.errorRow}>
              <Ionicons name="alert-circle-outline" size={14} color="#EF4444" />
              <Text style={s.errorText}>{error}</Text>
            </View>
          ) : null}

          {/* Actions */}
          <Pressable
            style={({ pressed }) => [s.submitBtn, pressed && { opacity: 0.85 }, isLoading && { opacity: 0.6 }]}
            onPress={handleSubmit}
            disabled={isLoading}
            testID="reauth-submit-button"
          >
            {isLoading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="checkmark-circle-outline" size={18} color="#FFFFFF" />
                <Text style={s.submitBtnText}>Continuar</Text>
              </>
            )}
          </Pressable>

          <Pressable onPress={onCancel} style={s.cancelBtn} testID="reauth-cancel-button">
            <Text style={s.cancelBtnText}>Cerrar sesión</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 28,
    alignItems: 'center',
    gap: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 16,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#E6F4F4',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  title: {
    fontSize: 20,
    fontFamily: 'Inter_700Bold',
    color: '#0F172A',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 20,
  },
  fieldGroup: {
    width: '100%',
    gap: 6,
  },
  label: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    height: 48,
  },
  inputRowDisabled: {
    opacity: 0.6,
  },
  inputIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    fontSize: 15,
    fontFamily: 'Inter_400Regular',
    color: '#0F172A',
  },
  disabledText: {
    flex: 1,
    fontSize: 15,
    fontFamily: 'Inter_400Regular',
    color: '#0F172A',
  },
  eyeBtn: {
    padding: 4,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
  },
  errorText: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: '#EF4444',
    flexShrink: 1,
  },
  submitBtn: {
    width: '100%',
    height: 52,
    backgroundColor: '#238F8F',
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  submitBtnText: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: '#FFFFFF',
  },
  cancelBtn: {
    paddingVertical: 8,
  },
  cancelBtnText: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: '#94A3B8',
  },
});

// ── Provider ──────────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [reAuthVisible, setReAuthVisible] = useState(false);

  // Holds the resolve/reject of the re-auth promise so the modal can settle it.
  const reAuthResolveRef = useRef<(() => void) | null>(null);
  const reAuthRejectRef = useRef<((err: Error) => void) | null>(null);

  // Register the 401 handler with the api module.
  useEffect(() => {
    const handler = (): Promise<void> =>
      new Promise<void>((resolve, reject) => {
        reAuthResolveRef.current = resolve;
        reAuthRejectRef.current = reject;
        setReAuthVisible(true);
      });

    setOn401Handler(handler);
    return () => setOn401Handler(null);
  }, []);

  const handleReAuthSuccess = useCallback(() => {
    setReAuthVisible(false);
    reAuthResolveRef.current?.();
    reAuthResolveRef.current = null;
    reAuthRejectRef.current = null;
  }, []);

  const handleReAuthCancel = useCallback(async () => {
    setReAuthVisible(false);
    const reject = reAuthRejectRef.current;
    reAuthResolveRef.current = null;
    reAuthRejectRef.current = null;
    // Log out: clear storage + state, then reject so callers get an error
    await clearStoredUser();
    setUser(null);
    reject?.(new Error('Session expired'));
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      // 1. Hydrate from cache immediately so the auth gate can decide without waiting
      const cached = await loadStoredUser();
      if (!cancelled) {
        setUser(cached);
      }

      // 2. Always verify with the server — the session cookie may have expired
      try {
        const fresh = await apiFetch<AuthUser>('/api/auth/me');
        if (!cancelled) {
          setUser(fresh);
          await storeUser(fresh);
        }
      } catch (err: unknown) {
        // 401 means the session is gone — clear cached state so login is required
        const status = (err as { status?: number })?.status;
        if (status === 401 || status === 403) {
          await clearStoredUser();
          if (!cancelled) setUser(null);
        }
        // Other errors (network down, 5xx) — keep the cached user so the app
        // can continue in an offline/degraded state; the next successful call
        // will refresh it.
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    init();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const data = await apiFetch<{ user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    await storeUser(data.user);
    setUser(data.user);
  }, []);

  const logout = useCallback(async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    await clearStoredUser();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, isLoading, login, logout }}>
      {children}
      {/* Re-auth modal is rendered here so it overlays any screen without
          navigation or state loss. The cart and all other UI stays mounted. */}
      <ReAuthModal
        visible={reAuthVisible}
        username={user?.username ?? ''}
        onSuccess={handleReAuthSuccess}
        onCancel={handleReAuthCancel}
      />
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be inside AuthProvider');
  return ctx;
}
