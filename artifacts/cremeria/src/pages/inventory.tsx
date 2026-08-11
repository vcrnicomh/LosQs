import React from 'react';
import { useGetInventoryMovements } from '@workspace/api-client-react';
import { Card, CardContent, CardHeader, CardTitle } from '@workspace/cremeria-ds/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@workspace/cremeria-ds/components/ui/table';
import { formatDate } from '@/lib/format';
import { ArrowDownRight, ArrowUpRight, ArrowRightLeft } from 'lucide-react';

export default function Inventory() {
  const { data: movements, isLoading } = useGetInventoryMovements();

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">Inventario</h1>
          <p className="text-muted-foreground mt-1">Bitácora de movimientos de stock.</p>
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fecha</TableHead>
                <TableHead>Producto</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead className="text-right">Cantidad</TableHead>
                <TableHead className="text-right">Stock Resultante</TableHead>
                <TableHead>Usuario</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {movements?.map((mov) => (
                <TableRow key={mov.id}>
                  <TableCell>{formatDate(mov.createdAt)}</TableCell>
                  <TableCell className="font-medium">{mov.productName}</TableCell>
                  <TableCell>
                    <div className="flex items-center capitalize">
                      {mov.quantity > 0 ? <ArrowUpRight className="mr-2 h-4 w-4 text-green-500"/> : <ArrowDownRight className="mr-2 h-4 w-4 text-red-500"/>}
                      {mov.type.replace('_', ' ')}
                    </div>
                  </TableCell>
                  <TableCell className={`text-right font-bold ${mov.quantity > 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {mov.quantity > 0 ? '+' : ''}{mov.quantity}
                  </TableCell>
                  <TableCell className="text-right">{mov.stockAfter}</TableCell>
                  <TableCell>{mov.userName}</TableCell>
                </TableRow>
              ))}
              {!isLoading && movements?.length === 0 && (
                <TableRow><TableCell colSpan={6} className="text-center py-6 text-muted-foreground">No hay movimientos registrados</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
