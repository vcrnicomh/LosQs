/**
 * Stock Check Screen — search products and view current stock levels.
 */
import React, { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { apiFetch } from '@/utils/api';
import { useQuery } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// ── Types ─────────────────────────────────────────────────────────────────────

interface Product {
  id: number;
  sku: string;
  name: string;
  categoryName?: string | null;
  brand?: string | null;
  unit: string;
  salePrice: number;
  purchasePrice: number;
  stock: number;
  minStock: number;
  maxStock: number;
  active: boolean;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

type StockStatus = 'ok' | 'low' | 'out';

function getStockStatus(product: Product): StockStatus {
  if (product.stock <= 0) return 'out';
  if (product.stock <= product.minStock) return 'low';
  return 'ok';
}

function formatMXN(n: number) {
  return `$${n.toFixed(2)}`;
}

// ── Stock Row ─────────────────────────────────────────────────────────────────

function StockRow({ product, colors }: { product: Product; colors: ReturnType<typeof useColors> }) {
  const status = getStockStatus(product);

  const statusConfig = {
    ok: { bg: '#E6F5EC', text: '#1A7D3E', label: 'OK' },
    low: { bg: '#FEF3C7', text: '#92400E', label: 'Bajo' },
    out: { bg: '#FEE2E2', text: '#991B1B', label: 'Agotado' },
  } as const;

  const cfg = statusConfig[status];

  return (
    <View style={[styles.row, { borderBottomColor: colors.border }]}>
      {/* Icon */}
      <View style={[styles.rowIcon, { backgroundColor: colors.secondary }]}>
        <Ionicons name="cube-outline" size={22} color={colors.primary} />
      </View>

      {/* Info */}
      <View style={styles.rowInfo}>
        <Text style={[styles.rowName, { color: colors.foreground }]} numberOfLines={1}>
          {product.name}
        </Text>
        <Text style={[styles.rowMeta, { color: colors.mutedForeground }]}>
          {product.sku}{product.brand ? ` · ${product.brand}` : ''} · {product.categoryName ?? '—'}
        </Text>
        <Text style={[styles.rowPrice, { color: colors.mutedForeground }]}>
          Precio: {formatMXN(product.salePrice)} / {product.unit}
        </Text>
      </View>

      {/* Stock badge */}
      <View style={styles.rowRight}>
        <View style={[styles.stockBadge, { backgroundColor: cfg.bg }]}>
          <Text style={[styles.stockNumber, { color: cfg.text }]}>{product.stock}</Text>
          <Text style={[styles.stockUnit, { color: cfg.text }]}>{product.unit}</Text>
        </View>
        <View style={[styles.statusPill, { backgroundColor: cfg.bg }]}>
          <Text style={[styles.statusPillText, { color: cfg.text }]}>{cfg.label}</Text>
        </View>
      </View>
    </View>
  );
}

// ── Main Screen ───────────────────────────────────────────────────────────────

export default function StockScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'low' | 'out'>('all');

  const isWeb = Platform.OS === 'web';
  const topPad = isWeb ? 67 : insets.top;
  const bottomPad = isWeb ? 34 : insets.bottom;

  const { data: products, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['products-stock', search],
    queryFn: () => {
      const params = new URLSearchParams({ active: 'true' });
      if (search) params.set('search', search);
      return apiFetch<Product[]>(`/api/products?${params}`);
    },
  });

  const filtered = (products ?? []).filter(p => {
    if (filter === 'low') return p.stock > 0 && p.stock <= p.minStock;
    if (filter === 'out') return p.stock <= 0;
    return true;
  });

  const counts = {
    all: products?.length ?? 0,
    low: products?.filter(p => p.stock > 0 && p.stock <= p.minStock).length ?? 0,
    out: products?.filter(p => p.stock <= 0).length ?? 0,
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: topPad, backgroundColor: colors.primary }]}>
        <Text style={styles.headerTitle}>Inventario</Text>

        <View style={[styles.searchBar, { backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: colors.radius }]}>
          <Ionicons name="search-outline" size={18} color="rgba(255,255,255,0.7)" />
          <TextInput
            style={styles.searchInput}
            placeholder="Buscar producto..."
            placeholderTextColor="rgba(255,255,255,0.6)"
            value={search}
            onChangeText={setSearch}
            returnKeyType="search"
            autoCorrect={false}
            testID="stock-search-input"
          />
          {search.length > 0 && (
            <Pressable onPress={() => setSearch('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color="rgba(255,255,255,0.7)" />
            </Pressable>
          )}
        </View>
      </View>

      {/* Filter tabs */}
      <View style={[styles.filterBar, { borderBottomColor: colors.border, backgroundColor: colors.background }]}>
        {(['all', 'low', 'out'] as const).map(f => {
          const labels = { all: 'Todos', low: 'Stock bajo', out: 'Agotados' };
          const dotColors = { all: colors.primary, low: '#F59E0B', out: colors.destructive };
          const isActive = filter === f;
          return (
            <Pressable
              key={f}
              onPress={() => setFilter(f)}
              style={[
                styles.filterTab,
                isActive && { borderBottomColor: colors.primary, borderBottomWidth: 2 },
              ]}
            >
              <View style={[styles.filterDot, { backgroundColor: dotColors[f] }]} />
              <Text
                style={[
                  styles.filterLabel,
                  { color: isActive ? colors.primary : colors.mutedForeground },
                ]}
              >
                {labels[f]}
              </Text>
              {counts[f] > 0 && (
                <View style={[styles.filterCount, { backgroundColor: isActive ? colors.primary : colors.muted }]}>
                  <Text style={[styles.filterCountText, { color: isActive ? '#FFFFFF' : colors.mutedForeground }]}>
                    {counts[f]}
                  </Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>

      {/* List */}
      {isLoading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : !filtered.length ? (
        <View style={styles.centered}>
          <Ionicons
            name={filter === 'out' ? 'alert-circle-outline' : 'cube-outline'}
            size={52}
            color={colors.border}
          />
          <Text style={[styles.emptyTitle, { color: colors.mutedForeground }]}>
            {search ? 'Sin resultados' : filter === 'out' ? 'Sin productos agotados' : filter === 'low' ? 'Sin stock bajo' : 'Sin productos'}
          </Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={item => String(item.id)}
          renderItem={({ item }) => <StockRow product={item} colors={colors} />}
          onRefresh={refetch}
          refreshing={isRefetching}
          contentContainerStyle={{ paddingBottom: bottomPad + 16 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },

  // Header
  header: { paddingBottom: 12, paddingHorizontal: 16 },
  headerTitle: { fontSize: 22, fontFamily: 'Inter_700Bold', color: '#FFFFFF', paddingVertical: 12 },
  searchBar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, height: 42, marginBottom: 4 },
  searchInput: { flex: 1, fontSize: 15, fontFamily: 'Inter_400Regular', color: '#FFFFFF' },

  // Filter bar
  filterBar: { flexDirection: 'row', borderBottomWidth: 1 },
  filterTab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 10, paddingHorizontal: 4 },
  filterDot: { width: 7, height: 7, borderRadius: 3.5 },
  filterLabel: { fontSize: 12, fontFamily: 'Inter_500Medium' },
  filterCount: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8, minWidth: 20, alignItems: 'center' },
  filterCountText: { fontSize: 11, fontFamily: 'Inter_600SemiBold' },

  // Row
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 12,
  },
  rowIcon: { width: 44, height: 44, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  rowInfo: { flex: 1, gap: 2 },
  rowName: { fontSize: 14, fontFamily: 'Inter_600SemiBold' },
  rowMeta: { fontSize: 12, fontFamily: 'Inter_400Regular' },
  rowPrice: { fontSize: 12, fontFamily: 'Inter_400Regular' },
  rowRight: { alignItems: 'center', gap: 4 },
  stockBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, alignItems: 'center', minWidth: 56 },
  stockNumber: { fontSize: 18, fontFamily: 'Inter_700Bold', lineHeight: 22 },
  stockUnit: { fontSize: 10, fontFamily: 'Inter_400Regular', lineHeight: 12 },
  statusPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  statusPillText: { fontSize: 11, fontFamily: 'Inter_600SemiBold' },

  // Empty / loading
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12, padding: 40 },
  emptyTitle: { fontSize: 16, fontFamily: 'Inter_500Medium', textAlign: 'center' },
});
