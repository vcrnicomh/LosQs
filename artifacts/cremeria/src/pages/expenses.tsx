import React, { useState } from 'react';
import { useGetExpenses, useCreateExpense, useDeleteExpense, useGetExpenseCategories, getGetExpensesQueryKey, ExpenseInputPaymentMethod } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { Card, CardContent } from '@workspace/cremeria-ds/components/ui/card';
import { Button } from '@workspace/cremeria-ds/components/ui/button';
import { Input } from '@workspace/cremeria-ds/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@workspace/cremeria-ds/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@workspace/cremeria-ds/components/ui/dialog';
import { Label } from '@workspace/cremeria-ds/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@workspace/cremeria-ds/components/ui/select';
import { Plus, Trash2, Calendar, FileText } from 'lucide-react';
import { useToast } from '@workspace/cremeria-ds/hooks/use-toast';
import { formatCurrency, formatDate } from '@/lib/format';

export default function Expenses() {
  const { data: expenses, isLoading } = useGetExpenses();
  const { data: categories } = useGetExpenseCategories();
  const createExpense = useCreateExpense();
  const deleteExpense = useDeleteExpense();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [isOpen, setIsOpen] = useState(false);
  const [form, setForm] = useState({
    date: new Date().toISOString().split('T')[0],
    categoryId: '',
    description: '',
    amount: '',
    paymentMethod: 'efectivo' as ExpenseInputPaymentMethod
  });

  const handleSave = () => {
    if (!form.categoryId || !form.amount || !form.description) {
      toast({ title: 'Completa todos los campos', variant: 'destructive' });
      return;
    }
    createExpense.mutate({
      data: {
        date: new Date(form.date).toISOString(),
        categoryId: parseInt(form.categoryId),
        description: form.description,
        amount: parseFloat(form.amount),
        paymentMethod: form.paymentMethod
      }
    }, {
      onSuccess: () => {
        toast({ title: 'Gasto registrado' });
        setIsOpen(false);
        setForm({ ...form, description: '', amount: '', categoryId: '' });
        queryClient.invalidateQueries({ queryKey: getGetExpensesQueryKey() });
      }
    });
  };

  const handleDelete = (id: number) => {
    if (confirm('¿Eliminar gasto?')) {
      deleteExpense.mutate({ id }, {
        onSuccess: () => {
          toast({ title: 'Gasto eliminado' });
          queryClient.invalidateQueries({ queryKey: getGetExpensesQueryKey() });
        }
      });
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">Gastos Operativos</h1>
          <p className="text-muted-foreground mt-1">Control de pagos de servicios, nómina y otros.</p>
        </div>
        <Button onClick={() => setIsOpen(true)}><Plus className="mr-2 h-4 w-4" /> Registrar Gasto</Button>
      </div>

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Registrar Gasto</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Fecha</Label>
              <Input type="date" value={form.date} onChange={(e) => setForm({...form, date: e.target.value})} />
            </div>
            <div className="space-y-2">
              <Label>Categoría</Label>
              <Select value={form.categoryId} onValueChange={(v) => setForm({...form, categoryId: v})}>
                <SelectTrigger><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                <SelectContent>
                  {categories?.map(c => <SelectItem key={c.id} value={c.id.toString()}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Descripción</Label>
              <Input value={form.description} onChange={(e) => setForm({...form, description: e.target.value})} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Monto</Label>
                <Input type="number" step="0.01" value={form.amount} onChange={(e) => setForm({...form, amount: e.target.value})} />
              </div>
              <div className="space-y-2">
                <Label>Método de Pago</Label>
                <Select value={form.paymentMethod} onValueChange={(v: any) => setForm({...form, paymentMethod: v})}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="efectivo">Efectivo</SelectItem>
                    <SelectItem value="tarjeta">Tarjeta</SelectItem>
                    <SelectItem value="transferencia">Transferencia</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <Button className="w-full" onClick={handleSave} disabled={createExpense.isPending}>
              Guardar Gasto
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fecha</TableHead>
                <TableHead>Categoría</TableHead>
                <TableHead>Descripción</TableHead>
                <TableHead>Método</TableHead>
                <TableHead className="text-right">Monto</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {expenses?.map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="whitespace-nowrap">
                    <div className="flex items-center text-muted-foreground">
                      <Calendar className="w-4 h-4 mr-2" />
                      {formatDate(e.date)}
                    </div>
                  </TableCell>
                  <TableCell className="font-medium">{e.categoryName}</TableCell>
                  <TableCell>{e.description}</TableCell>
                  <TableCell className="capitalize text-muted-foreground">{e.paymentMethod}</TableCell>
                  <TableCell className="text-right font-bold text-destructive">{formatCurrency(e.amount)}</TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="icon" className="text-destructive hover:bg-destructive/10" onClick={() => handleDelete(e.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {!isLoading && expenses?.length === 0 && (
                <TableRow><TableCell colSpan={6} className="text-center py-6 text-muted-foreground">No hay gastos registrados</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
