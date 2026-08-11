import React, { useState } from 'react';
import { useGetPurchases, useCreatePurchase, useGetSuppliers, useGetProducts, getGetPurchasesQueryKey } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@workspace/cremeria-ds/components/ui/card';
import { Button } from '@workspace/cremeria-ds/components/ui/button';
import { Input } from '@workspace/cremeria-ds/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@workspace/cremeria-ds/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@workspace/cremeria-ds/components/ui/dialog';
import { Label } from '@workspace/cremeria-ds/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@workspace/cremeria-ds/components/ui/select';
import { Plus, Search, FileText } from 'lucide-react';
import { formatCurrency, formatDate } from '@/lib/format';
import { useToast } from '@workspace/cremeria-ds/hooks/use-toast';

export default function Purchases() {
  const [search, setSearch] = useState('');
  const { data: purchases, isLoading } = useGetPurchases();
  const { data: suppliers } = useGetSuppliers();
  const { data: products } = useGetProducts();
  const createPurchase = useCreatePurchase();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [isOpen, setIsOpen] = useState(false);
  const [supplierId, setSupplierId] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [items, setItems] = useState<{productId: number, quantity: number, unitCost: number}[]>([]);

  const filtered = purchases?.filter(p => p.supplierName?.toLowerCase().includes(search.toLowerCase()) || p.invoiceNumber?.includes(search));

  const handleAddItem = () => {
    if (!products?.length) return;
    setItems([...items, { productId: products[0].id, quantity: 1, unitCost: products[0].purchasePrice }]);
  };

  const handleUpdateItem = (index: number, field: string, value: number) => {
    const newItems = [...items];
    (newItems[index] as any)[field] = value;
    setItems(newItems);
  };

  const handleSave = () => {
    if (!supplierId || items.length === 0) {
      toast({ title: 'Completa los datos requeridos', variant: 'destructive' });
      return;
    }

    createPurchase.mutate({
      data: {
        supplierId: parseInt(supplierId),
        invoiceNumber,
        date: new Date(date).toISOString(),
        items
      }
    }, {
      onSuccess: () => {
        toast({ title: 'Compra registrada' });
        setIsOpen(false);
        setSupplierId('');
        setInvoiceNumber('');
        setItems([]);
        queryClient.invalidateQueries({ queryKey: getGetPurchasesQueryKey() });
      }
    });
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">Compras</h1>
          <p className="text-muted-foreground mt-1">Registro de abastecimiento de productos.</p>
        </div>
        <Button onClick={() => setIsOpen(true)}><Plus className="mr-2 h-4 w-4" /> Registrar Compra</Button>
      </div>

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Registrar Compra</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label>Proveedor</Label>
                <Select value={supplierId} onValueChange={setSupplierId}>
                  <SelectTrigger><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                  <SelectContent>
                    {suppliers?.map(s => <SelectItem key={s.id} value={s.id.toString()}>{s.company}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>No. Factura</Label>
                <Input value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Fecha</Label>
                <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
            </div>

            <div className="mt-4 border rounded-md p-4 bg-muted/20">
              <div className="flex justify-between items-center mb-4">
                <Label className="text-base">Productos</Label>
                <Button variant="outline" size="sm" onClick={handleAddItem}><Plus className="h-4 w-4 mr-1"/> Añadir</Button>
              </div>
              
              {items.map((item, i) => (
                <div key={i} className="flex gap-2 mb-2 items-center">
                  <div className="flex-1">
                    <Select value={item.productId.toString()} onValueChange={(v) => handleUpdateItem(i, 'productId', parseInt(v))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {products?.map(p => <SelectItem key={p.id} value={p.id.toString()}>{p.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="w-24">
                    <Input type="number" placeholder="Cant." value={item.quantity} onChange={(e) => handleUpdateItem(i, 'quantity', parseFloat(e.target.value))} />
                  </div>
                  <div className="w-32">
                    <Input type="number" step="0.01" placeholder="Costo" value={item.unitCost} onChange={(e) => handleUpdateItem(i, 'unitCost', parseFloat(e.target.value))} />
                  </div>
                  <div className="w-32 text-right font-medium px-4">
                    {formatCurrency(item.quantity * item.unitCost)}
                  </div>
                  <Button variant="ghost" size="icon" className="text-destructive shrink-0" onClick={() => setItems(items.filter((_, idx) => idx !== i))}>
                    &times;
                  </Button>
                </div>
              ))}
              {items.length === 0 && <p className="text-sm text-muted-foreground text-center">Agrega productos a la compra</p>}
            </div>

            <div className="text-right text-xl font-bold mt-2">
              Total: {formatCurrency(items.reduce((acc, item) => acc + (item.quantity * item.unitCost), 0))}
            </div>

            <Button className="w-full mt-4" onClick={handleSave} disabled={createPurchase.isPending}>
              Guardar Compra
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Card>
        <div className="p-4 border-b">
          <div className="relative max-w-sm">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Buscar por proveedor o factura..." className="pl-8" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fecha</TableHead>
                <TableHead>Proveedor</TableHead>
                <TableHead>Factura</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-center">Estado</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered?.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>{formatDate(p.date)}</TableCell>
                  <TableCell className="font-medium">{p.supplierName}</TableCell>
                  <TableCell>{p.invoiceNumber || '-'}</TableCell>
                  <TableCell className="text-right font-bold text-primary">{formatCurrency(p.total)}</TableCell>
                  <TableCell className="text-center capitalize">{p.status}</TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="icon">
                      <FileText className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {!isLoading && filtered?.length === 0 && (
                <TableRow><TableCell colSpan={6} className="text-center py-6 text-muted-foreground">No hay compras registradas</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
