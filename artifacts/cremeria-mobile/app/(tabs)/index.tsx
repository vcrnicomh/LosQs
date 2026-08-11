/**
 * POS Screen — product search, cart management, and sale submission.
 */
import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useColors } from '@/hooks/useColors';
import { useAuth } from '@/context/AuthContext';
import { useNetwork } from '@/context/NetworkContext';
import { apiFetch } from '@/utils/api';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// ── Types ─────────────────────────────────────────────────────────────────────

interface Product {
  id: number;
  sku: string;
  barcode?: string | null;
  name: string;
  categoryId: number;
  categoryName?: string | null;
  brand?: string | null;
  unit: string;
  salePrice: number;
  taxPct: number;
  stock: number;
  minStock: number;
  active: boolean;
}

interface Category {
  id: number;
  name: string;
  active: boolean;
}

interface Customer {
  id: number;
  name: string;
  active: boolean;
}

interface CartItem {
  product: Product;
  quantity: number;
}

type PaymentMethod = 'efectivo' | 'tarjeta' | 'transferencia';

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatMXN(amount: number) {
  return `$${amount.toFixed(2)}`;
}

// ── Sub-components ────────────────────────────────────────────────────────────

function ProductCard({
  product,
  cartQty,
  onAdd,
  colors,
}: {
  product: Product;
  cartQty: number;
  onAdd: (product: Product) => void;
  colors: ReturnType<typeof useColors>;
}) {
  const outOfStock = product.stock <= 0;

  return (
    <Pressable
      onPress={() => !outOfStock && onAdd(product)}
      style={({ pressed }) => [
        styles.productCard,
        { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius },
        pressed && !outOfStock && { opacity: 0.8 },
        outOfStock && { opacity: 0.45 },
      ]}
      testID={`product-${product.id}`}
    >
      {cartQty > 0 && (
        <View style={[styles.cartBadge, { backgroundColor: colors.primary }]}>
          <Text style={styles.cartBadgeText}>{cartQty}</Text>
        </View>
      )}
      <View style={[styles.productIconBox, { backgroundColor: colors.secondary }]}>
        <Ionicons name="storefront-outline" size={28} color={colors.primary} />
      </View>
      <Text style={[styles.productName, { color: colors.foreground }]} numberOfLines={2}>
        {product.name}
      </Text>
      {product.brand ? (
        <Text style={[styles.productBrand, { color: colors.mutedForeground }]} numberOfLines={1}>
          {product.brand}
        </Text>
      ) : null}
      <Text style={[styles.productPrice, { color: colors.primary }]}>
        {formatMXN(product.salePrice)}
      </Text>
      <Text style={[styles.productUnit, { color: colors.mutedForeground }]}>
        {product.unit} · Stock: {product.stock}
      </Text>
      {outOfStock && (
        <View style={[styles.outOfStockBanner, { backgroundColor: colors.destructive }]}>
          <Text style={styles.outOfStockText}>Sin stock</Text>
        </View>
      )}
    </Pressable>
  );
}

function CartModal({
  visible,
  cartItems,
  onClose,
  onUpdateQty,
  onCheckout,
  colors,
}: {
  visible: boolean;
  cartItems: CartItem[];
  onClose: () => void;
  onUpdateQty: (productId: number, delta: number) => void;
  onCheckout: () => void;
  colors: ReturnType<typeof useColors>;
}) {
  const insets = useSafeAreaInsets();
  const total = cartItems.reduce((s, i) => s + i.product.salePrice * i.quantity, 0);
  const isEmpty = cartItems.length === 0;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={[styles.modalContainer, { backgroundColor: colors.background, paddingBottom: insets.bottom + 16 }]}>
        {/* Header */}
        <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
          <Text style={[styles.modalTitle, { color: colors.foreground }]}>Carrito</Text>
          <Pressable onPress={onClose} hitSlop={8} style={styles.closeBtn}>
            <Ionicons name="close" size={24} color={colors.mutedForeground} />
          </Pressable>
        </View>

        {isEmpty ? (
          <View style={styles.emptyCart}>
            <Ionicons name="cart-outline" size={64} color={colors.border} />
            <Text style={[styles.emptyCartText, { color: colors.mutedForeground }]}>
              El carrito está vacío
            </Text>
            <Text style={[styles.emptyCartHint, { color: colors.mutedForeground }]}>
              Agrega productos desde la pantalla de venta
            </Text>
          </View>
        ) : (
          <>
            <FlatList
              data={cartItems}
              keyExtractor={i => String(i.product.id)}
              style={styles.cartList}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => (
                <View style={[styles.cartItem, { borderBottomColor: colors.border }]}>
                  <View style={styles.cartItemInfo}>
                    <Text style={[styles.cartItemName, { color: colors.foreground }]} numberOfLines={2}>
                      {item.product.name}
                    </Text>
                    <Text style={[styles.cartItemUnit, { color: colors.mutedForeground }]}>
                      {formatMXN(item.product.salePrice)} / {item.product.unit}
                    </Text>
                  </View>
                  <View style={styles.cartQtyRow}>
                    <Pressable
                      onPress={() => onUpdateQty(item.product.id, -1)}
                      style={[styles.qtyBtn, { borderColor: colors.border, backgroundColor: colors.muted }]}
                      hitSlop={4}
                    >
                      <Ionicons name="remove" size={16} color={colors.foreground} />
                    </Pressable>
                    <Text style={[styles.qtyText, { color: colors.foreground }]}>{item.quantity}</Text>
                    <Pressable
                      onPress={() => onUpdateQty(item.product.id, 1)}
                      style={[styles.qtyBtn, { borderColor: colors.primary, backgroundColor: colors.primary }]}
                      hitSlop={4}
                    >
                      <Ionicons name="add" size={16} color="#FFFFFF" />
                    </Pressable>
                    <Text style={[styles.cartItemTotal, { color: colors.foreground }]}>
                      {formatMXN(item.product.salePrice * item.quantity * (1 + item.product.taxPct / 100))}
                    </Text>
                  </View>
                </View>
              )}
            />

            {/* Total & checkout */}
            <View style={[styles.cartFooter, { borderTopColor: colors.border }]}>
              <View style={styles.cartTotalRow}>
                <Text style={[styles.cartTotalLabel, { color: colors.mutedForeground }]}>Total</Text>
                <Text style={[styles.cartTotalValue, { color: colors.foreground }]}>{formatMXN(total)}</Text>
              </View>
              <Pressable
                style={({ pressed }) => [
                  styles.checkoutBtn,
                  { backgroundColor: colors.primary, borderRadius: colors.radius },
                  pressed && { opacity: 0.85 },
                ]}
                onPress={onCheckout}
              >
                <Ionicons name="card-outline" size={20} color="#FFFFFF" />
                <Text style={styles.checkoutBtnText}>Cobrar {formatMXN(total)}</Text>
              </Pressable>
            </View>
          </>
        )}
      </View>
    </Modal>
  );
}

function PaymentModal({
  visible,
  total,
  cartItems,
  onClose,
  onSuccess,
  colors,
}: {
  visible: boolean;
  total: number;
  cartItems: CartItem[];
  onClose: () => void;
  onSuccess: () => void;
  colors: ReturnType<typeof useColors>;
}) {
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { isOffline } = useNetwork();
  const [method, setMethod] = useState<PaymentMethod>('efectivo');
  const [amountStr, setAmountStr] = useState('');

  const { data: customers } = useQuery({
    queryKey: ['customers'],
    queryFn: () => apiFetch<Customer[]>('/api/customers'),
    enabled: visible,
  });

  const amountPaid = method === 'efectivo' ? parseFloat(amountStr) || 0 : total;
  const change = Math.max(0, amountPaid - total);
  const defaultCustomerId = customers?.[0]?.id ?? 1;

  const mutation = useMutation({
    mutationFn: async () => {
      if (method === 'efectivo' && amountPaid < total) {
        throw new Error('El monto recibido es menor al total');
      }
      return apiFetch('/api/sales', {
        method: 'POST',
        body: JSON.stringify({
          customerId: defaultCustomerId,
          paymentMethod: method,
          amountPaid,
          items: cartItems.map(i => ({
            productId: i.product.id,
            quantity: i.quantity,
            unitPrice: i.product.salePrice,
          })),
        }),
      });
    },
    onSuccess: async () => {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['products'] }),
        qc.invalidateQueries({ queryKey: ['shift-stats'] }),
      ]);
      onSuccess();
    },
    onError: (e: Error) => {
      Alert.alert('Error al registrar venta', e.message);
    },
  });

  const methodOptions: { key: PaymentMethod; label: string; icon: string }[] = [
    { key: 'efectivo', label: 'Efectivo', icon: 'cash-outline' },
    { key: 'tarjeta', label: 'Tarjeta', icon: 'card-outline' },
    { key: 'transferencia', label: 'Transferencia', icon: 'phone-portrait-outline' },
  ];

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={[styles.modalContainer, { backgroundColor: colors.background, paddingBottom: insets.bottom + 16 }]}>
        <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
          <Text style={[styles.modalTitle, { color: colors.foreground }]}>Pago</Text>
          <Pressable onPress={onClose} hitSlop={8} style={styles.closeBtn}>
            <Ionicons name="close" size={24} color={colors.mutedForeground} />
          </Pressable>
        </View>

        <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 20, gap: 20 }}>
          {/* Total */}
          <View style={[styles.totalBanner, { backgroundColor: colors.primary, borderRadius: colors.radius }]}>
            <Text style={styles.totalBannerLabel}>Total a cobrar</Text>
            <Text style={styles.totalBannerAmount}>{formatMXN(total)}</Text>
          </View>

          {/* Cliente */}
          <View style={styles.paymentSection}>
            <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>Cliente</Text>
            <View style={[styles.customerRow, { backgroundColor: colors.muted, borderColor: colors.border, borderRadius: colors.radius }]}>
              <Ionicons name="person-outline" size={16} color={colors.mutedForeground} />
              <Text style={[styles.customerName, { color: colors.foreground }]}>
                {customers?.[0]?.name ?? 'Público en general'}
              </Text>
            </View>
          </View>

          {/* Método de pago */}
          <View style={styles.paymentSection}>
            <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>Método de pago</Text>
            <View style={styles.methodRow}>
              {methodOptions.map(opt => (
                <Pressable
                  key={opt.key}
                  onPress={() => setMethod(opt.key)}
                  style={[
                    styles.methodBtn,
                    { borderRadius: colors.radius, borderColor: method === opt.key ? colors.primary : colors.border },
                    method === opt.key && { backgroundColor: colors.primary },
                  ]}
                >
                  <Ionicons
                    name={opt.icon as any}
                    size={20}
                    color={method === opt.key ? '#FFFFFF' : colors.mutedForeground}
                  />
                  <Text
                    style={[
                      styles.methodLabel,
                      { color: method === opt.key ? '#FFFFFF' : colors.foreground },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          {/* Monto recibido (solo efectivo) */}
          {method === 'efectivo' && (
            <View style={styles.paymentSection}>
              <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>Monto recibido</Text>
              <View style={[styles.inputRow, { backgroundColor: colors.muted, borderColor: colors.border, borderRadius: colors.radius }]}>
                <Text style={[styles.currencyPrefix, { color: colors.mutedForeground }]}>$</Text>
                <TextInput
                  style={[styles.amountInput, { color: colors.foreground }]}
                  placeholder={total.toFixed(2)}
                  placeholderTextColor={colors.mutedForeground}
                  value={amountStr}
                  onChangeText={setAmountStr}
                  keyboardType="decimal-pad"
                  returnKeyType="done"
                  testID="amount-input"
                />
              </View>
              {amountPaid >= total && (
                <View style={[styles.changeRow, { backgroundColor: colors.secondary, borderRadius: colors.radius }]}>
                  <Text style={[styles.changeLabel, { color: colors.secondaryForeground }]}>Cambio</Text>
                  <Text style={[styles.changeAmount, { color: colors.primary }]}>{formatMXN(change)}</Text>
                </View>
              )}
            </View>
          )}
        </ScrollView>

        <View style={[styles.cartFooter, { borderTopColor: colors.border, paddingHorizontal: 20 }]}>
          {isOffline && (
            <View style={[styles.offlineNotice, { backgroundColor: '#FEF2F2', borderColor: '#FECACA', borderRadius: colors.radius }]}>
              <Ionicons name="cloud-offline-outline" size={15} color="#B91C1C" />
              <Text style={styles.offlineNoticeText}>Sin conexión — no se puede registrar la venta</Text>
            </View>
          )}
          <Pressable
            style={({ pressed }) => [
              styles.checkoutBtn,
              { backgroundColor: isOffline ? '#94A3B8' : colors.primary, borderRadius: colors.radius },
              pressed && !isOffline && { opacity: 0.85 },
              (mutation.isPending || isOffline) && { opacity: isOffline ? 1 : 0.6 },
            ]}
            onPress={() => mutation.mutate()}
            disabled={mutation.isPending || isOffline}
          >
            {mutation.isPending ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="checkmark-circle-outline" size={20} color="#FFFFFF" />
                <Text style={styles.checkoutBtnText}>Confirmar venta</Text>
              </>
            )}
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

// ── Barcode Scanner Modal ─────────────────────────────────────────────────────

function BarcodeScannerModal({
  visible,
  onClose,
  onProductFound,
  colors,
}: {
  visible: boolean;
  onClose: () => void;
  onProductFound: (product: Product) => void;
  colors: ReturnType<typeof useColors>;
}) {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanStatus, setScanStatus] = useState<'idle' | 'found' | 'not_found'>('idle');
  const [scannedName, setScannedName] = useState('');
  const cooldownRef = useRef(false);

  const handleBarcodeScanned = useCallback(
    async ({ data }: { data: string }) => {
      if (cooldownRef.current) return;
      cooldownRef.current = true;

      try {
        // Exact barcode lookup — the API returns 404 when no product has this
        // barcode, so we never fall back to fuzzy name/SKU matches.
        const params = new URLSearchParams({ barcode: data });
        const product = await apiFetch<Product>(`/api/products?${params}`);

        setScannedName(product.name);
        setScanStatus('found');
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        onProductFound(product);
        setTimeout(() => {
          setScanStatus('idle');
          cooldownRef.current = false;
        }, 1500);
      } catch {
        // 404 (not found) or any network error → show not-found state
        setScanStatus('not_found');
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        setTimeout(() => {
          setScanStatus('idle');
          cooldownRef.current = false;
        }, 2000);
      }
    },
    [onProductFound],
  );

  const handleClose = useCallback(() => {
    setScanStatus('idle');
    cooldownRef.current = false;
    onClose();
  }, [onClose]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={handleClose}
    >
      <View style={[scanStyles.container, { backgroundColor: '#000' }]}>
        {/* Header */}
        <View style={[scanStyles.header, { paddingTop: insets.top + 12 }]}>
          <Text style={scanStyles.headerTitle}>Escanear código</Text>
          <Pressable onPress={handleClose} hitSlop={12} style={scanStyles.closeBtn}>
            <Ionicons name="close" size={26} color="#FFFFFF" />
          </Pressable>
        </View>

        {/* Camera / permissions */}
        {!permission ? (
          <View style={scanStyles.centered}>
            <ActivityIndicator color="#FFFFFF" />
          </View>
        ) : !permission.granted ? (
          <View style={scanStyles.centered}>
            <Ionicons name="camera-outline" size={56} color="rgba(255,255,255,0.4)" />
            <Text style={scanStyles.permText}>Se necesita acceso a la cámara</Text>
            <Pressable
              onPress={requestPermission}
              style={[scanStyles.permBtn, { backgroundColor: colors.primary }]}
            >
              <Text style={scanStyles.permBtnText}>Permitir acceso</Text>
            </Pressable>
          </View>
        ) : (
          <View style={{ flex: 1 }}>
            <CameraView
              style={{ flex: 1 }}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39'] }}
              onBarcodeScanned={handleBarcodeScanned}
            />

            {/* Viewfinder overlay */}
            <View style={scanStyles.overlay} pointerEvents="none">
              <View style={scanStyles.viewfinder}>
                {/* Corner marks */}
                <View style={[scanStyles.corner, scanStyles.cornerTL]} />
                <View style={[scanStyles.corner, scanStyles.cornerTR]} />
                <View style={[scanStyles.corner, scanStyles.cornerBL]} />
                <View style={[scanStyles.corner, scanStyles.cornerBR]} />
              </View>
              <Text style={scanStyles.hint}>
                Apunta al código de barras del producto
              </Text>
            </View>

            {/* Status toast */}
            {scanStatus !== 'idle' && (
              <View
                style={[
                  scanStyles.toast,
                  {
                    backgroundColor:
                      scanStatus === 'found'
                        ? 'rgba(34,197,94,0.95)'
                        : 'rgba(239,68,68,0.95)',
                  },
                ]}
              >
                <Ionicons
                  name={scanStatus === 'found' ? 'checkmark-circle' : 'alert-circle'}
                  size={22}
                  color="#FFFFFF"
                />
                <Text style={scanStyles.toastText}>
                  {scanStatus === 'found'
                    ? `Agregado: ${scannedName}`
                    : 'Código de barras no encontrado'}
                </Text>
              </View>
            )}
          </View>
        )}
      </View>
    </Modal>
  );
}

const scanStyles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
    backgroundColor: 'rgba(0,0,0,0.6)',
    zIndex: 10,
  },
  headerTitle: { fontSize: 18, fontFamily: 'Inter_600SemiBold', color: '#FFFFFF' },
  closeBtn: { padding: 4 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 32 },
  permText: { fontSize: 16, fontFamily: 'Inter_500Medium', color: '#FFFFFF', textAlign: 'center' },
  permBtn: { paddingHorizontal: 24, paddingVertical: 12, borderRadius: 10 },
  permBtnText: { fontSize: 15, fontFamily: 'Inter_600SemiBold', color: '#FFFFFF' },
  overlay: {
    position: 'absolute',
    inset: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 24,
  },
  viewfinder: {
    width: 260,
    height: 160,
    position: 'relative',
  },
  corner: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderColor: '#FFFFFF',
  },
  cornerTL: { top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3 },
  cornerTR: { top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3 },
  cornerBL: { bottom: 0, left: 0, borderBottomWidth: 3, borderLeftWidth: 3 },
  cornerBR: { bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3 },
  hint: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: 'rgba(255,255,255,0.85)',
    textAlign: 'center',
    paddingHorizontal: 32,
  },
  toast: {
    position: 'absolute',
    bottom: 60,
    left: 24,
    right: 24,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 8,
  },
  toastText: { flex: 1, fontSize: 14, fontFamily: 'Inter_500Medium', color: '#FFFFFF' },
});

// ── Main POS Screen ────────────────────────────────────────────────────────────

export default function POSScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<number | null>(null);
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [showCart, setShowCart] = useState(false);
  const [showPayment, setShowPayment] = useState(false);
  const [showScanner, setShowScanner] = useState(false);

  const isWeb = Platform.OS === 'web';
  const topPad = isWeb ? 67 : insets.top;
  const bottomPad = isWeb ? 84 : 0;

  // Queries
  const { data: categories } = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiFetch<Category[]>('/api/categories'),
  });

  const { data: products, isLoading, refetch } = useQuery({
    queryKey: ['products', search, selectedCategory],
    queryFn: () => {
      const params = new URLSearchParams({ active: 'true' });
      if (search) params.set('search', search);
      if (selectedCategory != null) params.set('categoryId', String(selectedCategory));
      return apiFetch<Product[]>(`/api/products?${params}`);
    },
  });

  // Cart operations
  const addToCart = useCallback((product: Product) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCartItems(prev => {
      const idx = prev.findIndex(i => i.product.id === product.id);
      if (idx >= 0) {
        const updated = [...prev];
        const current = updated[idx];
        if (current) {
          updated[idx] = { ...current, quantity: current.quantity + 1 };
        }
        return updated;
      }
      return [...prev, { product, quantity: 1 }];
    });
  }, []);

  const updateQty = useCallback((productId: number, delta: number) => {
    Haptics.selectionAsync();
    setCartItems(prev => {
      const idx = prev.findIndex(i => i.product.id === productId);
      if (idx < 0) return prev;
      const item = prev[idx];
      if (!item) return prev;
      const newQty = item.quantity + delta;
      if (newQty <= 0) return prev.filter(i => i.product.id !== productId);
      const updated = [...prev];
      updated[idx] = { ...item, quantity: newQty };
      return updated;
    });
  }, []);

  // Total includes tax on each line: salePrice * qty * (1 + taxPct/100)
  // This matches the API's server-side computation in routes/sales.ts.
  const cartTotal = useMemo(
    () => cartItems.reduce(
      (s, i) => s + i.product.salePrice * i.quantity * (1 + i.product.taxPct / 100),
      0,
    ),
    [cartItems],
  );
  const cartCount = useMemo(
    () => cartItems.reduce((s, i) => s + i.quantity, 0),
    [cartItems],
  );

  const handleSaleSuccess = () => {
    setShowPayment(false);
    setShowCart(false);
    setCartItems([]);
    Alert.alert('Venta registrada', 'La venta se registró correctamente.');
  };

  const cartQtyMap = useMemo(() => {
    const map: Record<number, number> = {};
    cartItems.forEach(i => { map[i.product.id] = i.quantity; });
    return map;
  }, [cartItems]);

  const renderProduct = useCallback(
    ({ item }: { item: Product }) => (
      <ProductCard
        product={item}
        cartQty={cartQtyMap[item.id] ?? 0}
        onAdd={addToCart}
        colors={colors}
      />
    ),
    [cartQtyMap, addToCart, colors],
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: topPad, backgroundColor: colors.primary }]}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.headerTitle}>Venta</Text>
            <Text style={styles.headerSub}>{user?.name ?? ''}</Text>
          </View>
          <Pressable onPress={logout} hitSlop={8} style={styles.logoutBtn}>
            <Ionicons name="log-out-outline" size={22} color="rgba(255,255,255,0.8)" />
          </Pressable>
        </View>

        {/* Search + Scan */}
        <View style={styles.searchRow}>
          <View style={[styles.searchBar, { backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: colors.radius, flex: 1 }]}>
            <Ionicons name="search-outline" size={18} color="rgba(255,255,255,0.7)" />
            <TextInput
              style={styles.searchInput}
              placeholder="Buscar producto..."
              placeholderTextColor="rgba(255,255,255,0.6)"
              value={search}
              onChangeText={setSearch}
              returnKeyType="search"
              autoCorrect={false}
              testID="search-input"
            />
            {search.length > 0 && (
              <Pressable onPress={() => setSearch('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color="rgba(255,255,255,0.7)" />
              </Pressable>
            )}
          </View>
          <Pressable
            onPress={() => setShowScanner(true)}
            hitSlop={8}
            style={({ pressed }) => [
              styles.scanBtn,
              { backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: colors.radius },
              pressed && { opacity: 0.7 },
            ]}
            testID="scan-button"
          >
            <Ionicons name="barcode-outline" size={22} color="#FFFFFF" />
          </Pressable>
        </View>
      </View>

      {/* Category chips */}
      {categories && categories.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={[styles.categoryBar, { backgroundColor: colors.background }]}
          contentContainerStyle={styles.categoryBarContent}
          keyboardShouldPersistTaps="handled"
        >
          <Pressable
            onPress={() => setSelectedCategory(null)}
            style={[
              styles.chip,
              { borderRadius: 20, borderColor: selectedCategory == null ? colors.primary : colors.border },
              selectedCategory == null && { backgroundColor: colors.primary },
            ]}
          >
            <Text style={[styles.chipText, { color: selectedCategory == null ? '#FFFFFF' : colors.foreground }]}>
              Todos
            </Text>
          </Pressable>
          {categories.filter(c => c.active).map(cat => (
            <Pressable
              key={cat.id}
              onPress={() => setSelectedCategory(selectedCategory === cat.id ? null : cat.id)}
              style={[
                styles.chip,
                { borderRadius: 20, borderColor: selectedCategory === cat.id ? colors.primary : colors.border },
                selectedCategory === cat.id && { backgroundColor: colors.primary },
              ]}
            >
              <Text style={[styles.chipText, { color: selectedCategory === cat.id ? '#FFFFFF' : colors.foreground }]}>
                {cat.name}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}

      {/* Product grid */}
      {isLoading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : !products?.length ? (
        <View style={styles.centered}>
          <Ionicons name="search-outline" size={48} color={colors.border} />
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>No se encontraron productos</Text>
        </View>
      ) : (
        <FlatList
          data={products}
          keyExtractor={item => String(item.id)}
          numColumns={2}
          renderItem={renderProduct}
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={[
            styles.grid,
            { paddingBottom: bottomPad + (cartCount > 0 ? 88 : 24) },
          ]}
          keyboardShouldPersistTaps="handled"
          onRefresh={refetch}
          refreshing={isLoading}
          showsVerticalScrollIndicator={false}
        />
      )}

      {/* Cart bar */}
      {cartCount > 0 && (
        <Pressable
          onPress={() => setShowCart(true)}
          style={({ pressed }) => [
            styles.cartBar,
            { backgroundColor: colors.primary, bottom: bottomPad + insets.bottom + 8 },
            pressed && { opacity: 0.9 },
          ]}
          testID="cart-bar"
        >
          <View style={styles.cartBarLeft}>
            <View style={[styles.cartCountBadge, { backgroundColor: 'rgba(255,255,255,0.25)' }]}>
              <Text style={styles.cartCountText}>{cartCount}</Text>
            </View>
            <Text style={styles.cartBarLabel}>Ver carrito</Text>
          </View>
          <Text style={styles.cartBarTotal}>{formatMXN(cartTotal)}</Text>
        </Pressable>
      )}

      {/* Cart modal */}
      <CartModal
        visible={showCart}
        cartItems={cartItems}
        onClose={() => setShowCart(false)}
        onUpdateQty={updateQty}
        onCheckout={() => { setShowCart(false); setShowPayment(true); }}
        colors={colors}
      />

      {/* Payment modal */}
      <PaymentModal
        visible={showPayment}
        total={cartTotal}
        cartItems={cartItems}
        onClose={() => setShowPayment(false)}
        onSuccess={handleSaleSuccess}
        colors={colors}
      />

      {/* Barcode scanner */}
      <BarcodeScannerModal
        visible={showScanner}
        onClose={() => setShowScanner(false)}
        onProductFound={(product) => {
          addToCart(product);
        }}
        colors={colors}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },

  // Header
  header: { paddingBottom: 12, paddingHorizontal: 16 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12 },
  headerTitle: { fontSize: 22, fontFamily: 'Inter_700Bold', color: '#FFFFFF' },
  headerSub: { fontSize: 12, fontFamily: 'Inter_400Regular', color: 'rgba(255,255,255,0.7)', marginTop: 2 },
  logoutBtn: { padding: 4 },

  // Search
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchBar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, height: 42 },
  searchInput: { flex: 1, fontSize: 15, fontFamily: 'Inter_400Regular', color: '#FFFFFF' },
  scanBtn: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },

  // Categories
  categoryBar: { maxHeight: 52, flexGrow: 0 },
  categoryBarContent: { paddingHorizontal: 12, paddingVertical: 8, gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderWidth: 1,
  },
  chipText: { fontSize: 13, fontFamily: 'Inter_500Medium' },

  // Product grid
  grid: { paddingHorizontal: 8, paddingTop: 8 },
  gridRow: { gap: 8, paddingHorizontal: 4 },
  productCard: {
    flex: 1,
    margin: 4,
    padding: 12,
    borderWidth: 1,
    gap: 4,
    overflow: 'hidden',
  },
  cartBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 22,
    height: 22,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1,
  },
  cartBadgeText: { fontSize: 11, fontFamily: 'Inter_700Bold', color: '#FFFFFF' },
  productIconBox: {
    width: 52,
    height: 52,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  productName: { fontSize: 13, fontFamily: 'Inter_600SemiBold', lineHeight: 18 },
  productBrand: { fontSize: 11, fontFamily: 'Inter_400Regular' },
  productPrice: { fontSize: 16, fontFamily: 'Inter_700Bold', marginTop: 2 },
  productUnit: { fontSize: 11, fontFamily: 'Inter_400Regular' },
  outOfStockBanner: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 4,
    alignItems: 'center',
  },
  outOfStockText: { fontSize: 11, fontFamily: 'Inter_600SemiBold', color: '#FFFFFF' },

  // Cart bar
  cartBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    borderRadius: 14,
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 6,
  },
  cartBarLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cartCountBadge: { width: 28, height: 28, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  cartCountText: { fontSize: 13, fontFamily: 'Inter_700Bold', color: '#FFFFFF' },
  cartBarLabel: { fontSize: 15, fontFamily: 'Inter_600SemiBold', color: '#FFFFFF' },
  cartBarTotal: { fontSize: 16, fontFamily: 'Inter_700Bold', color: '#FFFFFF' },

  // Modals
  modalContainer: { flex: 1 },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  modalTitle: { fontSize: 20, fontFamily: 'Inter_700Bold' },
  closeBtn: { padding: 4 },

  // Empty cart
  emptyCart: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 40 },
  emptyCartText: { fontSize: 18, fontFamily: 'Inter_600SemiBold', textAlign: 'center' },
  emptyCartHint: { fontSize: 14, fontFamily: 'Inter_400Regular', textAlign: 'center' },

  // Cart items
  cartList: { flex: 1 },
  cartItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 12,
  },
  cartItemInfo: { flex: 1, gap: 2 },
  cartItemName: { fontSize: 14, fontFamily: 'Inter_500Medium' },
  cartItemUnit: { fontSize: 12, fontFamily: 'Inter_400Regular' },
  cartQtyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  qtyBtn: { width: 30, height: 30, borderRadius: 15, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  qtyText: { fontSize: 16, fontFamily: 'Inter_600SemiBold', minWidth: 24, textAlign: 'center' },
  cartItemTotal: { fontSize: 14, fontFamily: 'Inter_600SemiBold', minWidth: 64, textAlign: 'right' },

  // Footer
  cartFooter: { borderTopWidth: 1, paddingTop: 16, gap: 12 },
  cartTotalRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20 },
  cartTotalLabel: { fontSize: 14, fontFamily: 'Inter_500Medium' },
  cartTotalValue: { fontSize: 22, fontFamily: 'Inter_700Bold' },
  checkoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 52,
    marginHorizontal: 20,
  },
  checkoutBtnText: { fontSize: 16, fontFamily: 'Inter_600SemiBold', color: '#FFFFFF' },

  // Payment
  totalBanner: { alignItems: 'center', paddingVertical: 20, gap: 4 },
  totalBannerLabel: { fontSize: 13, fontFamily: 'Inter_500Medium', color: 'rgba(255,255,255,0.8)', textTransform: 'uppercase', letterSpacing: 0.5 },
  totalBannerAmount: { fontSize: 36, fontFamily: 'Inter_700Bold', color: '#FFFFFF' },
  paymentSection: { gap: 10 },
  sectionLabel: { fontSize: 12, fontFamily: 'Inter_500Medium', textTransform: 'uppercase', letterSpacing: 0.5 },
  customerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderWidth: 1 },
  customerName: { fontSize: 14, fontFamily: 'Inter_500Medium' },
  methodRow: { flexDirection: 'row', gap: 8 },
  methodBtn: { flex: 1, alignItems: 'center', paddingVertical: 12, gap: 6, borderWidth: 1.5 },
  methodLabel: { fontSize: 12, fontFamily: 'Inter_500Medium', textAlign: 'center' },
  inputRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, paddingHorizontal: 12, height: 50 },
  currencyPrefix: { fontSize: 18, fontFamily: 'Inter_600SemiBold', marginRight: 4 },
  amountInput: { flex: 1, fontSize: 22, fontFamily: 'Inter_600SemiBold' },
  changeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 12, marginTop: 4 },
  changeLabel: { fontSize: 14, fontFamily: 'Inter_500Medium' },
  changeAmount: { fontSize: 20, fontFamily: 'Inter_700Bold' },

  // Offline notice in payment modal
  offlineNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    marginHorizontal: 20,
  },
  offlineNoticeText: { flex: 1, fontSize: 12, fontFamily: 'Inter_500Medium', color: '#B91C1C' },

  // Misc
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
  emptyText: { fontSize: 16, fontFamily: 'Inter_500Medium' },
});
