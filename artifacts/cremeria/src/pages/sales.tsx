import React, { useState } from 'react';
import { useGetSales } from '@workspace/api-client-react';
import { Card, CardContent, CardHeader, CardTitle } from '@workspace/cremeria-ds/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@workspace/cremeria-ds/components/ui/table';
import { Input } from '@workspace/cremeria-ds/components/ui/input';
import { formatCurrency, formatDate } from '@/lib/format';
import { Badge } from '@workspace/cremeria-ds/components/ui/badge';
import { Search, FileText } from 'lucide-react';
import { Button } from '@workspace/cremeria-ds/components/ui/button';

export default function Sales() {
  const [search, setSearch] = useState('');
  const { data: sales, isLoading } = useGetSales();

  // Basic client-side filtering for demonstration, usually handled by backend params
  const filteredSales = sales?.filter(sale => 
    sale.id.toString().includes(search) || 
    (sale.customerName && sale.customerName.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Historial de Ventas</h1>
          <p className="text-muted-foreground mt-1">Consulta los tickets y facturas emitidas.</p>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="relative max-w-sm">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por folio o cliente..."
              className="pl-8"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="text-center py-10 text-muted-foreground">Cargando ventas...</div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Folio</TableHead>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Método</TableHead>
                  <TableHead>Artículos</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-center">Estado</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredSales?.map((sale) => (
                  <TableRow key={sale.id}>
                    <TableCell className="font-medium text-muted-foreground">#{sale.id.toString().padStart(6, '0')}</TableCell>
                    <TableCell>{formatDate(sale.date)}</TableCell>
                    <TableCell>{sale.customerName || 'Público General'}</TableCell>
                    <TableCell className="capitalize">{sale.paymentMethod}</TableCell>
                    <TableCell>{sale.items?.reduce((acc, item) => acc + item.quantity, 0) || 0} items</TableCell>
                    <TableCell className="text-right font-bold text-primary">{formatCurrency(sale.total)}</TableCell>
                    <TableCell className="text-center">
                      <Badge variant={sale.status === 'completed' ? 'default' : 'secondary'} className={sale.status === 'completed' ? 'bg-green-100 text-green-800 hover:bg-green-200 dark:bg-green-900/30 dark:text-green-400' : ''}>
                        {sale.status === 'completed' ? 'Completada' : sale.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon" title="Ver ticket">
                        <FileText className="h-4 w-4 text-muted-foreground" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {filteredSales?.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-6 text-muted-foreground">
                      No se encontraron ventas
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
