import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useGetProducts, useCreateSale, getGetProductsQueryKey, SaleInputPaymentMethod, Product } from '@workspace/api-client-react';
import { Card, CardContent } from '@workspace/cremeria-ds/components/ui/card';
import { Input } from '@workspace/cremeria-ds/components/ui/input';
import { Button } from '@workspace/cremeria-ds/components/ui/button';
import { Search, ShoppingCart, Trash2, Plus, Minus, CreditCard, Banknote, Landmark, PackageOpen, Printer, MessageCircle, Mail } from 'lucide-react';
import { formatCurrency } from '@/lib/format';
import { useToast } from '@workspace/cremeria-ds/hooks/use-toast';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@workspace/cremeria-ds/components/ui/dialog';
import { Label } from '@workspace/cremeria-ds/components/ui/label';

type CartItem = Product & {
  cartQuantity: number;
};

type CompletedSale = {
  id: number;
  date: string;
  items: CartItem[];
  subtotal: number;
  tax: number;
  total: number;
  paymentMethod: SaleInputPaymentMethod;
  amountPaid: number;
  change: number;
};

export default function POS() {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isPaymentOpen, setIsPaymentOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<SaleInputPaymentMethod>('efectivo');
  const [amountReceived, setAmountReceived] = useState<string>('');
  const [completedSale, setCompletedSale] = useState<CompletedSale | null>(null);
  const [emailInput, setEmailInput] = useState('');
  const [showEmailInput, setShowEmailInput] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const amountInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const { data: products, isLoading } = useGetProducts(
    { search: debouncedSearch },
    { query: { enabled: debouncedSearch.length >= 2 || debouncedSearch === '', queryKey: getGetProductsQueryKey({ search: debouncedSearch }) } }
  );

  const createSale = useCreateSale();

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    searchInputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (isPaymentOpen) {
      setTimeout(() => amountInputRef.current?.focus(), 100);
    }
  }, [isPaymentOpen]);

  const addToCart = (product: Product) => {
    setCart(prev => {
      const existing = prev.find(item => item.id === product.id);
      if (existing) {
        return prev.map(item =>
          item.id === product.id
            ? { ...item, cartQuantity: item.cartQuantity + 1 }
            : item
        );
      }
      return [...prev, { ...product, cartQuantity: 1 }];
    });
    setSearch('');
    searchInputRef.current?.focus();
  };

  const updateQuantity = (id: number, qty: number) => {
    if (qty <= 0) {
      removeFromCart(id);
      return;
    }
    setCart(prev => prev.map(item => item.id === id ? { ...item, cartQuantity: qty } : item));
  };

  const removeFromCart = (id: number) => {
    setCart(prev => prev.filter(item => item.id !== id));
  };

  const subtotal = useMemo(() => cart.reduce((acc, item) => acc + (item.salePrice * item.cartQuantity), 0), [cart]);
  const tax = useMemo(() => cart.reduce((acc, item) => acc + (item.salePrice * item.cartQuantity * (item.taxPct / 100)), 0), [cart]);
  const total = subtotal + tax;

  const change = useMemo(() => {
    const received = parseFloat(amountReceived);
    if (isNaN(received) || paymentMethod !== 'efectivo') return 0;
    return Math.max(0, received - total);
  }, [amountReceived, total, paymentMethod]);

  const handleCheckout = () => {
    if (cart.length === 0) return;
    if (paymentMethod !== 'efectivo' && !amountReceived) {
      setAmountReceived(total.toString());
    }
    setIsPaymentOpen(true);
  };

  const confirmSale = () => {
    const received = parseFloat(amountReceived);
    if (paymentMethod === 'efectivo' && (isNaN(received) || received < total)) {
      toast({
        title: "Monto insuficiente",
        description: "El monto recibido debe ser mayor o igual al total.",
        variant: "destructive"
      });
      return;
    }

    const amountPaid = paymentMethod === 'efectivo' ? received : total;
    const saleChange = paymentMethod === 'efectivo' ? Math.max(0, received - total) : 0;
    const saleItems = [...cart];
    const saleSubtotal = subtotal;
    const saleTax = tax;
    const saleTotal = total;
    const saleMethod = paymentMethod;

    createSale.mutate({
      data: {
        customerId: 1,
        paymentMethod,
        amountPaid,
        discount: 0,
        items: cart.map(item => ({
          productId: item.id,
          quantity: item.cartQuantity,
          unitPrice: item.salePrice,
          discount: 0
        }))
      }
    }, {
      onSuccess: (sale) => {
        setCompletedSale({
          id: sale.id,
          date: new Date().toLocaleString('es-MX'),
          items: saleItems,
          subtotal: saleSubtotal,
          tax: saleTax,
          total: saleTotal,
          paymentMethod: saleMethod,
          amountPaid,
          change: saleChange,
        });
        setCart([]);
        setIsPaymentOpen(false);
        setAmountReceived('');
        setSearch('');
      },
      onError: () => {
        toast({
          title: "Error",
          description: "No se pudo registrar la venta.",
          variant: "destructive"
        });
      }
    });
  };

  const handlePrint = () => {
    if (!completedSale) return;

    const fmt = (n: number) =>
      new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(n);

    // Build the receipt using DOM APIs so no user-controlled value is ever
    // interpolated as raw HTML — only safe static strings go into markup.
    const printWindow = window.open('', '_blank', 'width=400,height=700');
    if (!printWindow) return;

    const doc = printWindow.document;
    doc.open();
    // Write only the static shell — no dynamic content here
    doc.write(`<!DOCTYPE html><html lang="es"><head>
<meta charset="UTF-8">
<title>Ticket</title>
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:'Courier New',Courier,monospace;font-size:11pt;color:#000;background:#fff;width:80mm;padding:8mm}
.c{text-align:center}.b{font-weight:bold}
.d{border-top:1px dashed #000;margin:6px 0}
.r{display:flex;justify-content:space-between;margin:2px 0}
.sm{color:#555;font-size:9.5pt}.lg{font-size:13pt;margin-top:4px}
.grn{color:#1a7a1a;font-weight:bold}
</style></head><body id="r"></body></html>`);
    doc.close();

    const body = doc.getElementById('r')!;

    const t = (text: string, cls = '') => {
      const d = doc.createElement('div');
      if (cls) d.className = cls;
      d.textContent = text;
      return d;
    };
    const divider = () => { const d = doc.createElement('div'); d.className = 'd'; return d; };
    const row = (left: string, right: string, cls = '') => {
      const d = doc.createElement('div');
      d.className = `r${cls ? ' ' + cls : ''}`;
      const l = doc.createElement('span'); l.textContent = left;
      const r = doc.createElement('span'); r.textContent = right;
      d.appendChild(l); d.appendChild(r);
      return d;
    };

    body.appendChild(t('Cremería', 'c b'));
    body.appendChild(t('Sistema de Punto de Venta', 'c sm'));
    body.appendChild(t(completedSale.date, 'c'));
    body.appendChild(t(`Ticket #${completedSale.id}`, 'c sm'));
    body.appendChild(divider());

    completedSale.items.forEach(item => {
      const wrap = doc.createElement('div');
      wrap.style.marginBottom = '4px';
      const name = doc.createElement('div'); name.textContent = item.name;
      const detail = doc.createElement('div');
      detail.className = 'r sm';
      const qty = doc.createElement('span');
      qty.textContent = `${item.cartQuantity} × ${fmt(item.salePrice)}`;
      const sub = doc.createElement('span');
      sub.className = 'b';
      sub.textContent = fmt(item.salePrice * item.cartQuantity);
      detail.appendChild(qty); detail.appendChild(sub);
      wrap.appendChild(name); wrap.appendChild(detail);
      body.appendChild(wrap);
    });

    body.appendChild(divider());
    body.appendChild(row('Subtotal', fmt(completedSale.subtotal)));
    body.appendChild(row('IVA', fmt(completedSale.tax)));
    body.appendChild(divider());
    body.appendChild(row('TOTAL', fmt(completedSale.total), 'lg b'));
    body.appendChild(divider());
    body.appendChild(row(`Pago (${paymentMethodLabel[completedSale.paymentMethod]})`, fmt(completedSale.amountPaid)));
    if (completedSale.change > 0) {
      body.appendChild(row('Cambio', fmt(completedSale.change), 'grn'));
    }
    body.appendChild(divider());
    body.appendChild(t('¡Gracias por su compra!', 'c sm'));

    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 250);
  };

  const handleCloseReceipt = () => {
    setCompletedSale(null);
    setShowEmailInput(false);
    setEmailInput('');
    searchInputRef.current?.focus();
  };

  const buildReceiptText = (sale: CompletedSale) => {
    const fmt = (n: number) =>
      new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(n);
    const lines: string[] = [
      '🧀 *Cremería* — Ticket de Venta',
      `Ticket #${sale.id}`,
      `Fecha: ${sale.date}`,
      '─────────────────',
      ...sale.items.map(
        item => `• ${item.name}\n  ${item.cartQuantity} × ${fmt(item.salePrice)} = ${fmt(item.salePrice * item.cartQuantity)}`
      ),
      '─────────────────',
      `Subtotal: ${fmt(sale.subtotal)}`,
      `IVA: ${fmt(sale.tax)}`,
      `*TOTAL: ${fmt(sale.total)}*`,
      `Pago (${paymentMethodLabel[sale.paymentMethod]}): ${fmt(sale.amountPaid)}`,
      ...(sale.change > 0 ? [`Cambio: ${fmt(sale.change)}`] : []),
      '─────────────────',
      '¡Gracias por su compra!',
    ];
    return lines.join('\n');
  };

  const handleWhatsApp = () => {
    if (!completedSale) return;
    const text = buildReceiptText(completedSale);
    const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleSendEmail = () => {
    if (!completedSale) return;
    const subject = encodeURIComponent(`Tu ticket de compra #${completedSale.id} — Cremería`);
    const body = encodeURIComponent(buildReceiptText(completedSale).replace(/\*/g, ''));
    const to = emailInput.trim() ? encodeURIComponent(emailInput.trim()) : '';
    window.open(`mailto:${to}?subject=${subject}&body=${body}`, '_self');
    setShowEmailInput(false);
    setEmailInput('');
  };

  const paymentMethodLabel: Record<SaleInputPaymentMethod, string> = {
    efectivo: 'Efectivo',
    tarjeta: 'Tarjeta',
    transferencia: 'Transferencia',
    mixto: 'Mixto',
  };

  return (
    <div className="flex h-[calc(100vh-8rem)] gap-4 animate-in fade-in duration-300">
      {/* Left side: Products */}
      <div className="flex-1 flex flex-col min-w-0 bg-card rounded-lg border shadow-sm">
        <div className="p-4 border-b">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
            <Input
              ref={searchInputRef}
              placeholder="Buscar por código de barras, SKU o nombre..."
              className="pl-10 h-12 text-lg"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && products?.length === 1) {
                  addToCart(products[0]);
                }
              }}
            />
          </div>
        </div>

        <div className="flex-1 overflow-auto p-4">
          {isLoading && <div className="text-center py-10 text-muted-foreground">Buscando productos...</div>}

          {!isLoading && products?.length === 0 && (
            <div className="text-center py-20 flex flex-col items-center">
              <PackageOpen className="h-12 w-12 text-muted-foreground mb-4 opacity-50" />
              <p className="text-lg font-medium text-muted-foreground">No se encontraron productos</p>
            </div>
          )}

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {products?.map(product => (
              <Card
                key={product.id}
                className={`cursor-pointer transition-all hover:border-primary hover:shadow-md ${product.stock <= 0 ? 'opacity-50 grayscale' : ''}`}
                onClick={() => product.stock > 0 && addToCart(product)}
              >
                <CardContent className="p-4 flex flex-col h-full justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">{product.sku}</p>
                    <p className="font-semibold leading-tight line-clamp-2">{product.name}</p>
                  </div>
                  <div className="mt-4 flex items-end justify-between">
                    <div>
                      <p className="text-lg font-bold text-primary">{formatCurrency(product.salePrice)}</p>
                      <p className="text-xs text-muted-foreground">por {product.unit}</p>
                    </div>
                    {product.stock <= 0 && (
                      <span className="text-xs font-bold text-destructive">Agotado</span>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>

      {/* Right side: Cart */}
      <div className="w-[400px] flex flex-col bg-card rounded-lg border shadow-sm">
        <div className="p-4 border-b bg-muted/30">
          <h2 className="font-bold flex items-center text-lg">
            <ShoppingCart className="mr-2 h-5 w-5" />
            Ticket Actual
          </h2>
        </div>

        <div className="flex-1 overflow-auto p-2">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-muted-foreground opacity-50">
              <ShoppingCart className="h-12 w-12 mb-4" />
              <p>Agrega productos para cobrar</p>
            </div>
          ) : (
            <div className="space-y-2">
              {cart.map(item => (
                <div key={item.id} className="flex flex-col p-3 border rounded-md bg-background">
                  <div className="flex justify-between items-start mb-2">
                    <p className="font-medium text-sm leading-tight flex-1 pr-2">{item.name}</p>
                    <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground hover:text-destructive shrink-0" onClick={() => removeFromCart(item.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-1">
                      <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => updateQuantity(item.id, item.cartQuantity - 1)}>
                        <Minus className="h-3 w-3" />
                      </Button>
                      <Input
                        className="w-16 h-7 text-center text-sm px-1"
                        value={item.cartQuantity}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value);
                          if (!isNaN(val)) updateQuantity(item.id, val);
                        }}
                      />
                      <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => updateQuantity(item.id, item.cartQuantity + 1)}>
                        <Plus className="h-3 w-3" />
                      </Button>
                    </div>
                    <div className="text-right">
                      <p className="font-bold">{formatCurrency(item.salePrice * item.cartQuantity)}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-4 border-t bg-muted/10 space-y-3">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Subtotal</span>
            <span>{formatCurrency(subtotal)}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">IVA</span>
            <span>{formatCurrency(tax)}</span>
          </div>
          <div className="flex justify-between text-2xl font-bold pt-2 border-t">
            <span>Total</span>
            <span className="text-primary">{formatCurrency(total)}</span>
          </div>

          <Button
            size="lg"
            className="w-full h-14 text-lg mt-2"
            disabled={cart.length === 0}
            onClick={handleCheckout}
          >
            Cobrar {formatCurrency(total)}
          </Button>
        </div>
      </div>

      {/* Payment Modal */}
      <Dialog open={isPaymentOpen} onOpenChange={setIsPaymentOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-2xl">Confirmar Pago</DialogTitle>
          </DialogHeader>

          <div className="space-y-6 py-4">
            <div className="text-center p-6 bg-primary/10 rounded-lg">
              <p className="text-sm font-medium text-primary mb-1">Total a cobrar</p>
              <p className="text-4xl font-bold text-primary">{formatCurrency(total)}</p>
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Método de Pago</Label>
                <div className="grid grid-cols-3 gap-2">
                  <Button
                    type="button"
                    variant={paymentMethod === 'efectivo' ? 'default' : 'outline'}
                    className="flex-col h-20"
                    onClick={() => setPaymentMethod('efectivo')}
                  >
                    <Banknote className="h-6 w-6 mb-2" />
                    <span>Efectivo</span>
                  </Button>
                  <Button
                    type="button"
                    variant={paymentMethod === 'tarjeta' ? 'default' : 'outline'}
                    className="flex-col h-20"
                    onClick={() => {
                      setPaymentMethod('tarjeta');
                      setAmountReceived(total.toString());
                    }}
                  >
                    <CreditCard className="h-6 w-6 mb-2" />
                    <span>Tarjeta</span>
                  </Button>
                  <Button
                    type="button"
                    variant={paymentMethod === 'transferencia' ? 'default' : 'outline'}
                    className="flex-col h-20"
                    onClick={() => {
                      setPaymentMethod('transferencia');
                      setAmountReceived(total.toString());
                    }}
                  >
                    <Landmark className="h-6 w-6 mb-2" />
                    <span>Transf.</span>
                  </Button>
                </div>
              </div>

              {paymentMethod === 'efectivo' && (
                <div className="space-y-2">
                  <Label>Monto Recibido</Label>
                  <Input
                    ref={amountInputRef}
                    type="number"
                    className="h-14 text-2xl text-center font-bold"
                    placeholder="0.00"
                    value={amountReceived}
                    onChange={(e) => setAmountReceived(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') confirmSale();
                    }}
                  />

                  <div className="grid grid-cols-4 gap-2 mt-2">
                    {[50, 100, 200, 500].map(amt => (
                      <Button
                        key={amt}
                        type="button"
                        variant="secondary"
                        onClick={() => setAmountReceived(amt.toString())}
                      >
                        ${amt}
                      </Button>
                    ))}
                  </div>

                  {change > 0 && (
                    <div className="mt-4 p-4 border rounded-lg bg-muted/50 flex justify-between items-center">
                      <span className="font-medium">Cambio a entregar:</span>
                      <span className="text-2xl font-bold text-green-600">{formatCurrency(change)}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsPaymentOpen(false)}>Cancelar</Button>
            <Button
              size="lg"
              onClick={confirmSale}
              disabled={createSale.isPending}
            >
              {createSale.isPending ? 'Procesando...' : 'Completar Venta'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Receipt Modal */}
      <Dialog open={!!completedSale} onOpenChange={(open) => { if (!open) handleCloseReceipt(); }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-xl flex items-center gap-2">
              ✓ Venta Completada
            </DialogTitle>
          </DialogHeader>

          {completedSale && (
            <>
              {/* Receipt preview (visible on screen and in print) */}
              <div id="receipt-print-area" className="border rounded-lg p-4 font-mono text-sm bg-white text-black space-y-3">
                {/* Store header */}
                <div className="text-center space-y-1">
                  <p className="font-bold text-base">🧀 Cremería</p>
                  <p className="text-xs text-gray-500">Sistema de Punto de Venta</p>
                  <p className="text-xs">{completedSale.date}</p>
                  <p className="text-xs">Ticket #{completedSale.id}</p>
                </div>

                <div className="border-t border-dashed pt-2" />

                {/* Items */}
                <div className="space-y-1">
                  {completedSale.items.map(item => (
                    <div key={item.id} className="flex justify-between text-xs gap-2">
                      <span className="flex-1 truncate">{item.name}</span>
                      <span className="shrink-0 text-gray-500">{item.cartQuantity} × {formatCurrency(item.salePrice)}</span>
                      <span className="shrink-0 font-medium">{formatCurrency(item.salePrice * item.cartQuantity)}</span>
                    </div>
                  ))}
                </div>

                <div className="border-t border-dashed pt-2 space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span>{formatCurrency(completedSale.subtotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>IVA</span>
                    <span>{formatCurrency(completedSale.tax)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-sm pt-1 border-t border-dashed">
                    <span>TOTAL</span>
                    <span>{formatCurrency(completedSale.total)}</span>
                  </div>
                </div>

                <div className="border-t border-dashed pt-2 text-xs space-y-1">
                  <div className="flex justify-between">
                    <span>Pago ({paymentMethodLabel[completedSale.paymentMethod]})</span>
                    <span>{formatCurrency(completedSale.amountPaid)}</span>
                  </div>
                  {completedSale.change > 0 && (
                    <div className="flex justify-between font-bold text-green-700">
                      <span>Cambio</span>
                      <span>{formatCurrency(completedSale.change)}</span>
                    </div>
                  )}
                </div>

                <div className="border-t border-dashed pt-2 text-center text-xs text-gray-500">
                  <p>¡Gracias por su compra!</p>
                </div>
              </div>

              {/* Email input row */}
              {showEmailInput && (
                <div className="flex gap-2 items-center">
                  <input
                    type="email"
                    autoFocus
                    placeholder="correo@ejemplo.com"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleSendEmail(); if (e.key === 'Escape') setShowEmailInput(false); }}
                    className="flex-1 h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  />
                  <Button size="sm" onClick={handleSendEmail}>
                    Enviar
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => { setShowEmailInput(false); setEmailInput(''); }}>
                    ✕
                  </Button>
                </div>
              )}

              <DialogFooter className="flex-col gap-2 sm:flex-col">
                <div className="flex gap-2 w-full">
                  <Button
                    variant="outline"
                    className="flex-1"
                    onClick={handleWhatsApp}
                    title="Enviar por WhatsApp"
                  >
                    <MessageCircle className="h-4 w-4 mr-2 text-green-600" />
                    WhatsApp
                  </Button>
                  <Button
                    variant="outline"
                    className="flex-1"
                    onClick={() => { setShowEmailInput(prev => !prev); setEmailInput(''); }}
                    title="Enviar por correo"
                  >
                    <Mail className="h-4 w-4 mr-2 text-blue-600" />
                    Correo
                  </Button>
                  <Button
                    variant="outline"
                    className="flex-1"
                    onClick={handlePrint}
                    title="Imprimir ticket"
                  >
                    <Printer className="h-4 w-4 mr-2" />
                    Imprimir
                  </Button>
                </div>
                <Button className="w-full" onClick={handleCloseReceipt}>
                  Nueva Venta
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
