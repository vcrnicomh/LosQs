import React, { useState } from 'react';
import { 
  useGetCurrentCaja, 
  useOpenCaja, 
  useCloseCaja, 
  useGetCajaMovements, 
  useCreateCajaMovement,
  getGetCurrentCajaQueryKey,
  getGetCajaMovementsQueryKey,
  CajaMovementInputType
} from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@workspace/cremeria-ds/components/ui/card';
import { Button } from '@workspace/cremeria-ds/components/ui/button';
import { Input } from '@workspace/cremeria-ds/components/ui/input';
import { Label } from '@workspace/cremeria-ds/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@workspace/cremeria-ds/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@workspace/cremeria-ds/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@workspace/cremeria-ds/components/ui/table';
import { formatCurrency, formatDate } from '@/lib/format';
import { Wallet, ArrowUpRight, ArrowDownRight, RefreshCw, LogIn, LogOut } from 'lucide-react';
import { useToast } from '@workspace/cremeria-ds/hooks/use-toast';

export default function Caja() {
  const { data: session, isLoading: sessionLoading } = useGetCurrentCaja({ query: { retry: false, queryKey: getGetCurrentCajaQueryKey() } });
  const { data: movements } = useGetCajaMovements({ query: { enabled: !!session, queryKey: getGetCajaMovementsQueryKey() } });
  
  const openCaja = useOpenCaja();
  const closeCaja = useCloseCaja();
  const createMovement = useCreateCajaMovement();
  
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [initialBalance, setInitialBalance] = useState('');
  const [countedBalance, setCountedBalance] = useState('');
  
  const [isMovModalOpen, setIsMovModalOpen] = useState(false);
  const [movType, setMovType] = useState<CajaMovementInputType>('ingreso');
  const [movAmount, setMovAmount] = useState('');
  const [movConcept, setMovConcept] = useState('');

  const handleOpenCaja = () => {
    openCaja.mutate({ data: { initialBalance: Number(initialBalance) } }, {
      onSuccess: () => {
        toast({ title: 'Caja abierta correctamente' });
        queryClient.invalidateQueries({ queryKey: getGetCurrentCajaQueryKey() });
      }
    });
  };

  const handleCloseCaja = () => {
    closeCaja.mutate({ data: { countedBalance: Number(countedBalance) } }, {
      onSuccess: () => {
        toast({ title: 'Caja cerrada correctamente' });
        queryClient.invalidateQueries({ queryKey: getGetCurrentCajaQueryKey() });
      }
    });
  };

  const handleCreateMovement = () => {
    createMovement.mutate({
      data: {
        type: movType,
        amount: Number(movAmount),
        concept: movConcept
      }
    }, {
      onSuccess: () => {
        toast({ title: 'Movimiento registrado' });
        setIsMovModalOpen(false);
        setMovAmount('');
        setMovConcept('');
        queryClient.invalidateQueries({ queryKey: getGetCajaMovementsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetCurrentCajaQueryKey() });
      }
    });
  };

  if (sessionLoading) return <div>Cargando...</div>;

  if (!session) {
    return (
      <div className="max-w-md mx-auto mt-20 animate-in fade-in zoom-in-95 duration-300">
        <Card className="shadow-lg">
          <CardHeader className="text-center pb-8">
            <div className="mx-auto w-16 h-16 bg-primary/10 flex items-center justify-center rounded-full mb-4">
              <Wallet className="w-8 h-8 text-primary" />
            </div>
            <CardTitle className="text-2xl">Apertura de Caja</CardTitle>
            <CardDescription>Ingresa el fondo inicial para comenzar a operar.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-2">
              <Label>Fondo Inicial (Efectivo)</Label>
              <Input 
                type="number" 
                className="text-center text-3xl h-16" 
                placeholder="0.00"
                value={initialBalance}
                onChange={(e) => setInitialBalance(e.target.value)}
              />
            </div>
            <Button 
              className="w-full h-12 text-lg" 
              onClick={handleOpenCaja}
              disabled={openCaja.isPending || !initialBalance}
            >
              <LogIn className="w-5 h-5 mr-2" />
              Abrir Caja
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const currentBalance = (session.initialBalance || 0) + (session.totalSales || 0); // Simplified calculation, relies on backend typically.

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Control de Caja</h1>
          <p className="text-muted-foreground mt-1">
            Sesión abierta por <span className="font-semibold">{session.userName}</span> el {formatDate(session.openedAt)}
          </p>
        </div>
        <div className="flex gap-2">
          <Dialog open={isMovModalOpen} onOpenChange={setIsMovModalOpen}>
            <DialogTrigger asChild>
              <Button variant="outline">
                <RefreshCw className="w-4 h-4 mr-2" />
                Ingreso / Retiro
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Registrar Movimiento</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label>Tipo de Movimiento</Label>
                  <Select value={movType} onValueChange={(v: any) => setMovType(v)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ingreso">Ingreso de Efectivo</SelectItem>
                      <SelectItem value="retiro">Retiro de Efectivo</SelectItem>
                      <SelectItem value="egreso">Pago de Gasto</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Monto</Label>
                  <Input type="number" value={movAmount} onChange={(e) => setMovAmount(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Concepto</Label>
                  <Input value={movConcept} onChange={(e) => setMovConcept(e.target.value)} placeholder="Ej. Pago a proveedor, cambio..." />
                </div>
                <Button className="w-full" onClick={handleCreateMovement} disabled={createMovement.isPending}>
                  Registrar
                </Button>
              </div>
            </DialogContent>
          </Dialog>

          <Dialog>
            <DialogTrigger asChild>
              <Button variant="destructive">
                <LogOut className="w-4 h-4 mr-2" />
                Corte de Caja
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Corte de Caja</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="p-4 bg-muted rounded-md flex justify-between items-center">
                  <span className="font-medium">Total Calculado en Sistema:</span>
                  <span className="text-xl font-bold">{formatCurrency(currentBalance)}</span>
                </div>
                <div className="space-y-2">
                  <Label>Efectivo contado en caja</Label>
                  <Input 
                    type="number" 
                    className="text-2xl h-12" 
                    value={countedBalance} 
                    onChange={(e) => setCountedBalance(e.target.value)} 
                  />
                </div>
                {countedBalance && (
                  <div className={`p-3 text-sm rounded border ${Number(countedBalance) === currentBalance ? 'bg-green-50 text-green-700 border-green-200' : 'bg-red-50 text-red-700 border-red-200'}`}>
                    Diferencia: {formatCurrency(Number(countedBalance) - currentBalance)}
                  </div>
                )}
                <Button 
                  variant="destructive" 
                  className="w-full" 
                  onClick={handleCloseCaja} 
                  disabled={closeCaja.isPending || !countedBalance}
                >
                  Confirmar Cierre
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Fondo Inicial</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(session.initialBalance)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Ventas Efectivo</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">+{formatCurrency(session.cashSales || 0)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Ventas Tarjeta/Transf</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600">{formatCurrency((session.cardSales || 0) + (session.transferSales || 0))}</div>
          </CardContent>
        </Card>
        <Card className="bg-primary text-primary-foreground">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-primary-foreground/80">Efectivo Esperado</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{formatCurrency(currentBalance)}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Movimientos de Sesión</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Hora</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Concepto</TableHead>
                <TableHead>Usuario</TableHead>
                <TableHead className="text-right">Monto</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {movements?.map((mov) => (
                <TableRow key={mov.id}>
                  <TableCell>{formatDate(mov.createdAt)}</TableCell>
                  <TableCell>
                    <div className="flex items-center">
                      {mov.type === 'ingreso' || mov.type === 'venta' ? (
                        <ArrowUpRight className="w-4 h-4 text-green-500 mr-2" />
                      ) : (
                        <ArrowDownRight className="w-4 h-4 text-red-500 mr-2" />
                      )}
                      <span className="capitalize">{mov.type}</span>
                    </div>
                  </TableCell>
                  <TableCell>{mov.concept}</TableCell>
                  <TableCell>{mov.userName}</TableCell>
                  <TableCell className={`text-right font-bold ${mov.type === 'ingreso' || mov.type === 'venta' ? 'text-green-600' : 'text-red-600'}`}>
                    {mov.type === 'ingreso' || mov.type === 'venta' ? '+' : '-'}{formatCurrency(mov.amount)}
                  </TableCell>
                </TableRow>
              ))}
              {movements?.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-6 text-muted-foreground">
                    No hay movimientos registrados
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
