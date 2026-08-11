import React, { useState } from 'react';
import { useGetUsers, useCreateUser, useUpdateUser, useDeleteUser, getGetUsersQueryKey, UserInputRole } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { Card, CardContent } from '@workspace/cremeria-ds/components/ui/card';
import { Button } from '@workspace/cremeria-ds/components/ui/button';
import { Input } from '@workspace/cremeria-ds/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@workspace/cremeria-ds/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@workspace/cremeria-ds/components/ui/dialog';
import { Label } from '@workspace/cremeria-ds/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@workspace/cremeria-ds/components/ui/select';
import { Plus, Trash2, Edit, UserCog, User as UserIcon } from 'lucide-react';
import { useToast } from '@workspace/cremeria-ds/hooks/use-toast';
import { Badge } from '@workspace/cremeria-ds/components/ui/badge';

export default function Users() {
  const { data: users, isLoading } = useGetUsers();
  const createUser = useCreateUser();
  const updateUser = useUpdateUser();
  const deleteUser = useDeleteUser();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [isOpen, setIsOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({ username: '', name: '', password: '', role: 'cajero' as UserInputRole, active: true });

  const openNew = () => {
    setEditingId(null);
    setForm({ username: '', name: '', password: '', role: 'cajero', active: true });
    setIsOpen(true);
  };

  const openEdit = (u: any) => {
    setEditingId(u.id);
    setForm({ username: u.username, name: u.name, password: '', role: u.role, active: u.active });
    setIsOpen(true);
  };

  const handleSave = () => {
    if (!form.username || !form.name || (!editingId && !form.password)) {
      toast({ title: 'Revisa los campos requeridos', variant: 'destructive' });
      return;
    }
    
    const action = editingId 
      ? updateUser.mutateAsync({ id: editingId, data: { name: form.name, role: form.role, active: form.active, password: form.password || undefined } })
      : createUser.mutateAsync({ data: form });
      
    action.then(() => {
      toast({ title: editingId ? 'Usuario actualizado' : 'Usuario creado' });
      setIsOpen(false);
      queryClient.invalidateQueries({ queryKey: getGetUsersQueryKey() });
    });
  };

  const handleDelete = (id: number) => {
    if (confirm('¿Eliminar usuario? Esta acción no se puede deshacer.')) {
      deleteUser.mutate({ id }, {
        onSuccess: () => {
          toast({ title: 'Usuario eliminado' });
          queryClient.invalidateQueries({ queryKey: getGetUsersQueryKey() });
        }
      });
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">Usuarios del Sistema</h1>
          <p className="text-muted-foreground mt-1">Gestión de accesos y roles.</p>
        </div>
        <Button onClick={openNew}><Plus className="mr-2 h-4 w-4" /> Nuevo Usuario</Button>
      </div>

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingId ? 'Editar Usuario' : 'Nuevo Usuario'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Nombre Completo</Label>
              <Input value={form.name} onChange={(e) => setForm({...form, name: e.target.value})} />
            </div>
            <div className="space-y-2">
              <Label>Nombre de Usuario</Label>
              <Input value={form.username} onChange={(e) => setForm({...form, username: e.target.value})} disabled={!!editingId} />
            </div>
            <div className="space-y-2">
              <Label>Contraseña {editingId && '(Dejar en blanco para mantener actual)'}</Label>
              <Input type="password" value={form.password} onChange={(e) => setForm({...form, password: e.target.value})} />
            </div>
            <div className="space-y-2">
              <Label>Rol</Label>
              <Select value={form.role} onValueChange={(v: any) => setForm({...form, role: v})}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">Administrador</SelectItem>
                  <SelectItem value="encargado">Encargado</SelectItem>
                  <SelectItem value="cajero">Cajero</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {editingId && (
              <div className="space-y-2 border p-3 rounded-md bg-muted/30">
                <Label className="flex items-center space-x-2">
                  <input type="checkbox" checked={form.active} onChange={(e) => setForm({...form, active: e.target.checked})} className="rounded border-input" />
                  <span>Usuario Activo</span>
                </Label>
              </div>
            )}
            <Button className="w-full" onClick={handleSave} disabled={createUser.isPending || updateUser.isPending}>
              Guardar Usuario
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Usuario</TableHead>
                <TableHead>Nombre</TableHead>
                <TableHead>Rol</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users?.map((u) => (
                <TableRow key={u.id}>
                  <TableCell className="font-medium flex items-center">
                    <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center mr-3">
                      <UserIcon className="h-4 w-4 text-primary" />
                    </div>
                    {u.username}
                  </TableCell>
                  <TableCell>{u.name}</TableCell>
                  <TableCell className="capitalize">
                    <Badge variant="outline" className={u.role === 'admin' ? 'border-primary text-primary' : ''}>
                      {u.role === 'admin' ? <UserCog className="w-3 h-3 mr-1"/> : null}
                      {u.role}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={u.active ? 'default' : 'secondary'} className={u.active ? 'bg-green-100 text-green-800 hover:bg-green-200' : ''}>
                      {u.active ? 'Activo' : 'Inactivo'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="icon" onClick={() => openEdit(u)}>
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="text-destructive" onClick={() => handleDelete(u.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {!isLoading && users?.length === 0 && (
                <TableRow><TableCell colSpan={5} className="text-center py-6 text-muted-foreground">No hay usuarios</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
