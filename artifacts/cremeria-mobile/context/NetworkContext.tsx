/**
 * NetworkContext — tracks whether the API server is reachable.
 *
 * Registers callbacks with `apiFetch` via `setNetworkHandlers`.
 * When a network error (fetch throws or 5xx) is detected, `isOffline`
 * flips to true and a fixed banner renders above all other content.
 * The banner dismisses automatically when the next request succeeds.
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { onlineManager } from '@tanstack/react-query';
import { setNetworkHandlers } from '@/utils/api';

interface NetworkContextType {
  isOffline: boolean;
}

const NetworkContext = createContext<NetworkContextType>({ isOffline: false });

export function useNetwork(): NetworkContextType {
  return useContext(NetworkContext);
}

// ── Animated offline banner ───────────────────────────────────────────────────

function OfflineBanner({ visible }: { visible: boolean }) {
  const translateY = useRef(new Animated.Value(-60)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(translateY, {
        toValue: visible ? 0 : -60,
        useNativeDriver: true,
        tension: 80,
        friction: 12,
      }),
      Animated.timing(opacity, {
        toValue: visible ? 1 : 0,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start();
  }, [visible, translateY, opacity]);

  return (
    <Animated.View
      style={[bannerStyles.container, { transform: [{ translateY }], opacity }]}
      pointerEvents="none"
    >
      <Ionicons name="cloud-offline-outline" size={18} color="#FFFFFF" />
      <Text style={bannerStyles.text}>Sin conexión — esperando red…</Text>
    </Animated.View>
  );
}

const bannerStyles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 9999,
    backgroundColor: '#B91C1C',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 10,
  },
  text: {
    color: '#FFFFFF',
    fontSize: 13,
    fontFamily: 'Inter_500Medium',
  },
});

// ── Provider ──────────────────────────────────────────────────────────────────

export function NetworkProvider({ children }: { children: React.ReactNode }) {
  const [isOffline, setIsOffline] = useState(false);

  // Use a ref to avoid stale closures in the handlers.
  const isOfflineRef = useRef(false);

  const handleNetworkError = useCallback(() => {
    if (!isOfflineRef.current) {
      isOfflineRef.current = true;
      setIsOffline(true);
      // Pause all react-query queries/retries while the server is unreachable.
      onlineManager.setOnline(false);
    }
  }, []);

  const handleNetworkRecovered = useCallback(() => {
    if (isOfflineRef.current) {
      isOfflineRef.current = false;
      setIsOffline(false);
      // Resume queries now that the server is back.
      onlineManager.setOnline(true);
    }
  }, []);

  useEffect(() => {
    setNetworkHandlers(handleNetworkError, handleNetworkRecovered);
    return () => {
      setNetworkHandlers(null, null);
      // Restore online state so queries aren't stuck paused after unmount.
      onlineManager.setOnline(true);
    };
  }, [handleNetworkError, handleNetworkRecovered]);

  return (
    <NetworkContext.Provider value={{ isOffline }}>
      {children}
      <OfflineBanner visible={isOffline} />
    </NetworkContext.Provider>
  );
}
