import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useGetProducts, useCreateSale, SaleInputPaymentMethod, Product } from '@workspace/api-client-react';
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Search, ShoppingCart, Trash2, Plus, Minus, CreditCard, Banknote, Landmark, Receipt, PackageOpen } from 'lucide-react';
import { formatCurrency } from '@/lib/format';
import { useToast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

type CartItem = Product & {
  cartQuantity: number;
};

export default function POS() {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isPaymentOpen, setIsPaymentOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<SaleInputPaymentMethod>('efectivo');
  const [amountReceived, setAmountReceived] = useState<string>('');
  
  const searchInputRef = useRef<HTMLInputElement>(null);
  const amountInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const { data: products, isLoading } = useGetProducts(
    { search: debouncedSearch },
    { query: { enabled: debouncedSearch.length >= 2 || debouncedSearch === '' } }
  );

  const createSale = useCreateSale();

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Focus search on mount
  useEffect(() => {
    searchInputRef.current?.focus();
  }, []);

  // Focus amount input when payment opens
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
    setSearch(''); // clear search after adding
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
    
    // Auto-fill amount received for non-cash methods if empty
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

    createSale.mutate({
      data: {
        customerId: 1, // Default "Público en general" - assuming ID 1 exists, or backend handles it. In a real app we'd select this.
        paymentMethod,
        amountPaid: paymentMethod === 'efectivo' ? received : total,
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
        toast({
          title: "Venta completada",
          description: `Venta #${sale.id} registrada correctamente.`,
        });
        setCart([]);
        setIsPaymentOpen(false);
        setAmountReceived('');
        setSearch('');
        searchInputRef.current?.focus();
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
    </div>
  );
}
