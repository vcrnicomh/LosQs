import React, { useState } from 'react';
import { useGetCustomers, useCreateCustomer, useUpdateCustomer, useDeleteCustomer, getGetCustomersQueryKey } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { Card, CardContent } from '@workspace/cremeria-ds/components/ui/card';
import { Button } from '@workspace/cremeria-ds/components/ui/button';
import { Input } from '@workspace/cremeria-ds/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@workspace/cremeria-ds/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@workspace/cremeria-ds/components/ui/dialog';
import { Label } from '@workspace/cremeria-ds/components/ui/label';
import { Edit, Plus, Trash2, Search } from 'lucide-react';
import { useToast } from '@workspace/cremeria-ds/hooks/use-toast';
import { formatCurrency } from '@/lib/format';

export default function Customers() {
  const { data: customers, isLoading } = useGetCustomers();
  const createCustomer = useCreateCustomer();
  const updateCustomer = useUpdateCustomer();
  const deleteCustomer = useDeleteCustomer();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [isOpen, setIsOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({ name: '', phone: '', email: '', rfc: '' });
  const [search, setSearch] = useState('');

  const openNew = () => {
    setEditingId(null);
    setForm({ name: '', phone: '', email: '', rfc: '' });
    setIsOpen(true);
  };

  const openEdit = (c: any) => {
    setEditingId(c.id);
    setForm({ name: c.name, phone: c.phone || '', email: c.email || '', rfc: c.rfc || '' });
    setIsOpen(true);
  };

  const handleSave = () => {
    const action = editingId 
      ? updateCustomer.mutateAsync({ id: editingId, data: form })
      : createCustomer.mutateAsync({ data: form });
      
    action.then(() => {
      toast({ title: editingId ? 'Cliente actualizado' : 'Cliente registrado' });
      setIsOpen(false);
      queryClient.invalidateQueries({ queryKey: getGetCustomersQueryKey() });
    });
  };

  const handleDelete = (id: number) => {
    if (confirm('¿Eliminar cliente?')) {
      deleteCustomer.mutate({ id }, {
        onSuccess: () => {
          toast({ title: 'Cliente eliminado' });
          queryClient.invalidateQueries({ queryKey: getGetCustomersQueryKey() });
        }
      });
    }
  };

  const filtered = customers?.filter(c => c.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">Clientes</h1>
          <p className="text-muted-foreground mt-1">Directorio de clientes frecuentes.</p>
        </div>
        <Button onClick={openNew}><Plus className="mr-2 h-4 w-4" /> Nuevo Cliente</Button>
      </div>

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingId ? 'Editar Cliente' : 'Nuevo Cliente'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Nombre / Razón Social</Label>
              <Input value={form.name} onChange={(e) => setForm({...form, name: e.target.value})} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Teléfono</Label>
                <Input value={form.phone} onChange={(e) => setForm({...form, phone: e.target.value})} />
              </div>
              <div className="space-y-2">
                <Label>RFC</Label>
                <Input value={form.rfc} onChange={(e) => setForm({...form, rfc: e.target.value})} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Email</Label>
              <Input value={form.email} onChange={(e) => setForm({...form, email: e.target.value})} />
            </div>
            <Button className="w-full" onClick={handleSave} disabled={!form.name || createCustomer.isPending || updateCustomer.isPending}>
              Guardar
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Card>
        <div className="p-4 border-b">
          <div className="relative max-w-sm">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Buscar cliente..." className="pl-8" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Contacto</TableHead>
                <TableHead>RFC</TableHead>
                <TableHead className="text-right">Total Comprado</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered?.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">{c.name}</TableCell>
                  <TableCell>
                    <div className="text-sm">{c.phone}</div>
                    <div className="text-xs text-muted-foreground">{c.email}</div>
                  </TableCell>
                  <TableCell>{c.rfc}</TableCell>
                  <TableCell className="text-right font-medium text-primary">{formatCurrency(c.totalSpent || 0)}</TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="icon" onClick={() => openEdit(c)}>
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="text-destructive" onClick={() => handleDelete(c.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {!isLoading && filtered?.length === 0 && (
                <TableRow><TableCell colSpan={5} className="text-center py-6 text-muted-foreground">No hay clientes</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
