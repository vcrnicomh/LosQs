/**
 * Resumen del Turno — live shift sales summary for cashiers.
 *
 * Data is scoped to the currently open caja session (openedAt timestamp),
 * so totals and recent sales reflect the actual shift, not the calendar day.
 * Pull-to-refresh and query invalidation after checkout keep numbers current.
 */
import React from 'react';
import {
  ActivityIndicator,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { apiFetch } from '@/utils/api';
import { useQuery } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// ── Types ─────────────────────────────────────────────────────────────────────

type PaymentMethod = 'efectivo' | 'tarjeta' | 'transferencia';

interface RecentSale {
  id: number;
  customerName: string | null;
  userName: string | null;
  total: number;
  paymentMethod: PaymentMethod;
  createdAt: string;
}

interface PaymentBreakdownEntry {
  total: number;
  count: number;
}

interface ShiftStats {
  sessionId: number;
  openedAt: string;
  initialBalance: number;
  salesCount: number;
  totalRevenue: number;
  paymentBreakdown: {
    efectivo: PaymentBreakdownEntry;
    tarjeta: PaymentBreakdownEntry;
    transferencia: PaymentBreakdownEntry;
  };
  recentSales: RecentSale[];
}

// ── Constants ─────────────────────────────────────────────────────────────────

/** Query key used here and in the POS tab to trigger invalidation after checkout. */
export const SHIFT_STATS_QUERY_KEY = ['shift-stats'] as const;

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  efectivo: 'Efectivo',
  tarjeta: 'Tarjeta',
  transferencia: 'Transferencia',
};

const PAYMENT_ICONS: Record<PaymentMethod, keyof typeof Ionicons.glyphMap> = {
  efectivo: 'cash-outline',
  tarjeta: 'card-outline',
  transferencia: 'swap-horizontal-outline',
};

const PAYMENT_COLORS: Record<PaymentMethod, string> = {
  efectivo: '#16A34A',
  tarjeta: '#2563EB',
  transferencia: '#7C3AED',
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatMXN(n: number) {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: 2,
  }).format(n);
}

function formatTime(iso: string) {
  try {
    return new Date(iso).toLocaleTimeString('es-MX', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

function formatOpenedAt(iso: string) {
  try {
    return new Date(iso).toLocaleTimeString('es-MX', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

// ── Sub-components ────────────────────────────────────────────────────────────

function StatCard({
  label,
  value,
  icon,
  accent,
  colors,
}: {
  label: string;
  value: string;
  icon: keyof typeof Ionicons.glyphMap;
  accent: string;
  colors: ReturnType<typeof useColors>;
}) {
  return (
    <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={[styles.statIconWrap, { backgroundColor: accent + '18' }]}>
        <Ionicons name={icon} size={22} color={accent} />
      </View>
      <Text
        style={[styles.statValue, { color: colors.foreground }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Text>
      <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>{label}</Text>
    </View>
  );
}

function PaymentRow({
  method,
  entry,
  colors,
}: {
  method: PaymentMethod;
  entry: PaymentBreakdownEntry;
  colors: ReturnType<typeof useColors>;
}) {
  const accent = PAYMENT_COLORS[method];
  return (
    <View style={[styles.payRow, { borderBottomColor: colors.border }]}>
      <View style={[styles.payIconWrap, { backgroundColor: accent + '18' }]}>
        <Ionicons name={PAYMENT_ICONS[method]} size={18} color={accent} />
      </View>
      <Text style={[styles.payLabel, { color: colors.foreground }]}>{PAYMENT_LABELS[method]}</Text>
      <View style={styles.payRight}>
        <Text style={[styles.payCount, { color: colors.mutedForeground }]}>
          {entry.count} {entry.count === 1 ? 'venta' : 'ventas'}
        </Text>
        <Text style={[styles.payTotal, { color: accent }]}>{formatMXN(entry.total)}</Text>
      </View>
    </View>
  );
}

function RecentSaleRow({
  sale,
  colors,
}: {
  sale: RecentSale;
  colors: ReturnType<typeof useColors>;
}) {
  const accent = PAYMENT_COLORS[sale.paymentMethod] ?? colors.primary;
  return (
    <View style={[styles.recentRow, { borderBottomColor: colors.border }]}>
      <View style={[styles.recentIconWrap, { backgroundColor: accent + '18' }]}>
        <Ionicons name="receipt-outline" size={18} color={accent} />
      </View>
      <View style={styles.recentInfo}>
        <Text style={[styles.recentCustomer, { color: colors.foreground }]} numberOfLines={1}>
          {sale.customerName ?? 'Público general'}
        </Text>
        <Text style={[styles.recentMeta, { color: colors.mutedForeground }]}>
          {PAYMENT_LABELS[sale.paymentMethod]} · {formatTime(sale.createdAt)}
        </Text>
      </View>
      <Text style={[styles.recentAmount, { color: colors.foreground }]}>
        {formatMXN(sale.total)}
      </Text>
    </View>
  );
}

function SectionHeader({
  title,
  colors,
}: {
  title: string;
  colors: ReturnType<typeof useColors>;
}) {
  return <Text style={[styles.sectionHeader, { color: colors.mutedForeground }]}>{title}</Text>;
}

// ── Main Screen ───────────────────────────────────────────────────────────────

export default function ResumenScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === 'web';
  const topPad = isWeb ? 67 : insets.top;
  const bottomPad = isWeb ? 34 : insets.bottom;

  const {
    data: stats,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: SHIFT_STATS_QUERY_KEY,
    queryFn: () => apiFetch<ShiftStats>('/api/shift/stats'),
    refetchInterval: 60_000, // auto-refresh every minute while tab is visible
    retry: 1,
  });

  // Detect "no open caja" as a distinct state (API returns 404)
  const isNoCaja =
    isError && (error as { status?: number })?.status === 404;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: topPad, backgroundColor: colors.primary }]}>
        <Text style={styles.headerTitle}>Resumen del Turno</Text>
        {stats ? (
          <Text style={styles.headerDate}>
            Turno desde las {formatOpenedAt(stats.openedAt)}
          </Text>
        ) : (
          <Text style={styles.headerDate}>
            {new Date().toLocaleDateString('es-MX', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            })}
          </Text>
        )}
      </View>

      {/* ── Loading ── */}
      {isLoading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : isNoCaja ? (
        /* ── No open caja session ── */
        <View style={styles.centered}>
          <Ionicons name="lock-closed-outline" size={52} color={colors.border} />
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>Caja cerrada</Text>
          <Text style={[styles.emptySubtitle, { color: colors.mutedForeground }]}>
            Abre la caja desde el sistema web para ver el resumen del turno.
          </Text>
        </View>
      ) : isError ? (
        /* ── Generic fetch error ── */
        <ScrollView
          contentContainerStyle={styles.centered}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={refetch}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
        >
          <Ionicons name="cloud-offline-outline" size={52} color={colors.border} />
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
            No se pudo cargar
          </Text>
          <Text style={[styles.emptySubtitle, { color: colors.mutedForeground }]}>
            Desliza hacia abajo para intentar de nuevo.
          </Text>
        </ScrollView>
      ) : (
        /* ── Data ── */
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: bottomPad + 24 }]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={refetch}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
        >
          {/* Top stats */}
          <SectionHeader title="TURNO ACTUAL" colors={colors} />
          <View style={styles.statsGrid}>
            <StatCard
              label="Ventas totales"
              value={formatMXN(stats!.totalRevenue)}
              icon="trending-up-outline"
              accent={colors.primary}
              colors={colors}
            />
            <StatCard
              label="Número de ventas"
              value={String(stats!.salesCount)}
              icon="receipt-outline"
              accent="#F59E0B"
              colors={colors}
            />
          </View>

          {/* Payment breakdown */}
          <SectionHeader title="POR FORMA DE PAGO" colors={colors} />
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {(['efectivo', 'tarjeta', 'transferencia'] as PaymentMethod[]).map((method) => (
              <PaymentRow
                key={method}
                method={method}
                entry={stats!.paymentBreakdown[method]}
                colors={colors}
              />
            ))}
          </View>

          {/* Recent sales */}
          <SectionHeader title="ÚLTIMAS VENTAS" colors={colors} />
          {stats!.recentSales.length === 0 ? (
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Ionicons name="receipt-outline" size={36} color={colors.border} />
              <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
                Sin ventas en este turno
              </Text>
            </View>
          ) : (
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              {stats!.recentSales.map((sale) => (
                <RecentSaleRow key={sale.id} sale={sale} colors={colors} />
              ))}
            </View>
          )}

          {/* Caja balance */}
          <SectionHeader title="CAJA" colors={colors} />
          <View
            style={[
              styles.cajaCard,
              {
                backgroundColor: colors.primary + '12',
                borderColor: colors.primary + '30',
              },
            ]}
          >
            <Ionicons name="cash-outline" size={24} color={colors.primary} />
            <View style={styles.cajaInfo}>
              <Text style={[styles.cajaLabel, { color: colors.mutedForeground }]}>
                Saldo inicial de caja
              </Text>
              <Text style={[styles.cajaValue, { color: colors.primary }]}>
                {formatMXN(stats!.initialBalance)}
              </Text>
            </View>
          </View>
        </ScrollView>
      )}
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  screen: { flex: 1 },

  header: {
    paddingBottom: 16,
    paddingHorizontal: 16,
  },
  headerTitle: {
    fontSize: 22,
    fontFamily: 'Inter_700Bold',
    color: '#FFFFFF',
    paddingTop: 12,
  },
  headerDate: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: 'rgba(255,255,255,0.75)',
    marginTop: 2,
    textTransform: 'capitalize',
  },

  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    padding: 40,
  },

  content: { paddingHorizontal: 16, paddingTop: 8 },

  sectionHeader: {
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
    letterSpacing: 0.8,
    marginTop: 20,
    marginBottom: 8,
    marginLeft: 2,
  },

  // Stats grid
  statsGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  statCard: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    alignItems: 'flex-start',
    gap: 8,
  },
  statIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statValue: {
    fontSize: 20,
    fontFamily: 'Inter_700Bold',
    lineHeight: 24,
  },
  statLabel: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    lineHeight: 16,
  },

  // Generic card
  card: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },

  // Payment row
  payRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 12,
  },
  payIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  payLabel: {
    flex: 1,
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
  },
  payRight: {
    alignItems: 'flex-end',
    gap: 2,
  },
  payCount: {
    fontSize: 11,
    fontFamily: 'Inter_400Regular',
  },
  payTotal: {
    fontSize: 15,
    fontFamily: 'Inter_700Bold',
  },

  // Recent sale row
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 12,
  },
  recentIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  recentInfo: { flex: 1, gap: 2 },
  recentCustomer: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
  },
  recentMeta: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
  },
  recentAmount: {
    fontSize: 15,
    fontFamily: 'Inter_700Bold',
  },

  // Caja card
  cajaCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 14,
  },
  cajaInfo: { flex: 1 },
  cajaLabel: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    marginBottom: 2,
  },
  cajaValue: {
    fontSize: 20,
    fontFamily: 'Inter_700Bold',
  },

  // Empty / no-caja states
  emptyCard: {
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 32,
  },
  emptyText: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
  },
  emptyTitle: {
    fontSize: 18,
    fontFamily: 'Inter_600SemiBold',
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
    lineHeight: 20,
  },
});
