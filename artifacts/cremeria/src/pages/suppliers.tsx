import React, { useState } from 'react';
import { useGetSuppliers, useCreateSupplier, useUpdateSupplier, useDeleteSupplier, getGetSuppliersQueryKey } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { Card, CardContent } from '@workspace/cremeria-ds/components/ui/card';
import { Button } from '@workspace/cremeria-ds/components/ui/button';
import { Input } from '@workspace/cremeria-ds/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@workspace/cremeria-ds/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@workspace/cremeria-ds/components/ui/dialog';
import { Label } from '@workspace/cremeria-ds/components/ui/label';
import { Edit, Plus, Trash2, Search, Truck } from 'lucide-react';
import { useToast } from '@workspace/cremeria-ds/hooks/use-toast';

export default function Suppliers() {
  const { data: suppliers, isLoading } = useGetSuppliers();
  const createSupplier = useCreateSupplier();
  const updateSupplier = useUpdateSupplier();
  const deleteSupplier = useDeleteSupplier();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [isOpen, setIsOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({ company: '', contactName: '', phone: '', email: '' });
  const [search, setSearch] = useState('');

  const openNew = () => {
    setEditingId(null);
    setForm({ company: '', contactName: '', phone: '', email: '' });
    setIsOpen(true);
  };

  const openEdit = (s: any) => {
    setEditingId(s.id);
    setForm({ company: s.company, contactName: s.contactName || '', phone: s.phone || '', email: s.email || '' });
    setIsOpen(true);
  };

  const handleSave = () => {
    const action = editingId 
      ? updateSupplier.mutateAsync({ id: editingId, data: form })
      : createSupplier.mutateAsync({ data: form });
      
    action.then(() => {
      toast({ title: editingId ? 'Proveedor actualizado' : 'Proveedor registrado' });
      setIsOpen(false);
      queryClient.invalidateQueries({ queryKey: getGetSuppliersQueryKey() });
    });
  };

  const handleDelete = (id: number) => {
    if (confirm('¿Eliminar proveedor?')) {
      deleteSupplier.mutate({ id }, {
        onSuccess: () => {
          toast({ title: 'Proveedor eliminado' });
          queryClient.invalidateQueries({ queryKey: getGetSuppliersQueryKey() });
        }
      });
    }
  };

  const filtered = suppliers?.filter(s => s.company.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">Proveedores</h1>
          <p className="text-muted-foreground mt-1">Directorio de proveedores y marcas.</p>
        </div>
        <Button onClick={openNew}><Plus className="mr-2 h-4 w-4" /> Nuevo Proveedor</Button>
      </div>

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingId ? 'Editar Proveedor' : 'Nuevo Proveedor'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Empresa / Marca</Label>
              <Input value={form.company} onChange={(e) => setForm({...form, company: e.target.value})} />
            </div>
            <div className="space-y-2">
              <Label>Contacto</Label>
              <Input value={form.contactName} onChange={(e) => setForm({...form, contactName: e.target.value})} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Teléfono</Label>
                <Input value={form.phone} onChange={(e) => setForm({...form, phone: e.target.value})} />
              </div>
              <div className="space-y-2">
                <Label>Email</Label>
                <Input value={form.email} onChange={(e) => setForm({...form, email: e.target.value})} />
              </div>
            </div>
            <Button className="w-full" onClick={handleSave} disabled={!form.company || createSupplier.isPending || updateSupplier.isPending}>
              Guardar
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Card>
        <div className="p-4 border-b">
          <div className="relative max-w-sm">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Buscar proveedor..." className="pl-8" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Empresa</TableHead>
                <TableHead>Contacto</TableHead>
                <TableHead>Teléfono</TableHead>
                <TableHead>Email</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered?.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-medium flex items-center">
                    <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center mr-3">
                      <Truck className="h-4 w-4 text-muted-foreground" />
                    </div>
                    {s.company}
                  </TableCell>
                  <TableCell>{s.contactName}</TableCell>
                  <TableCell>{s.phone}</TableCell>
                  <TableCell>{s.email}</TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="icon" onClick={() => openEdit(s)}>
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="text-destructive" onClick={() => handleDelete(s.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {!isLoading && filtered?.length === 0 && (
                <TableRow><TableCell colSpan={5} className="text-center py-6 text-muted-foreground">No hay proveedores</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
