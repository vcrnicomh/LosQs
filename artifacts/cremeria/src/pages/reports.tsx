import React, { useState } from 'react';
import { useGetReportSales, useGetReportFinance, useGetReportInventory, GetReportSalesGroupBy } from '@workspace/api-client-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { formatCurrency } from '@/lib/format';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { format, subDays } from 'date-fns';
import { FileText, DollarSign, Package, TrendingUp, Download } from 'lucide-react';

const COLORS = ['hsl(var(--primary))', 'hsl(var(--accent))', 'hsl(var(--destructive))', '#00C49F', '#FFBB28', '#FF8042'];

export default function Reports() {
  const [dateFrom, setDateFrom] = useState(format(subDays(new Date(), 30), 'yyyy-MM-dd'));
  const [dateTo, setDateTo] = useState(format(new Date(), 'yyyy-MM-dd'));
  
  const { data: salesReport, isLoading: isLoadingSales } = useGetReportSales({ 
    from: dateFrom, 
    to: dateTo,
    groupBy: 'day'
  });

  const { data: financeReport, isLoading: isLoadingFinance } = useGetReportFinance({
    from: dateFrom,
    to: dateTo
  });

  const { data: inventoryReport, isLoading: isLoadingInventory } = useGetReportInventory();

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Reportes</h1>
          <p className="text-muted-foreground mt-1">Análisis detallado de tu negocio.</p>
        </div>
        <Button variant="outline">
          <Download className="w-4 h-4 mr-2" />
          Exportar
        </Button>
      </div>

      <Card className="bg-muted/30 border-dashed">
        <CardContent className="p-4 flex flex-wrap gap-4 items-end">
          <div className="space-y-1">
            <Label>Desde</Label>
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Hasta</Label>
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="sales" className="space-y-4">
        <TabsList className="bg-muted p-1">
          <TabsTrigger value="sales" className="flex items-center"><DollarSign className="w-4 h-4 mr-2"/> Ventas</TabsTrigger>
          <TabsTrigger value="finance" className="flex items-center"><TrendingUp className="w-4 h-4 mr-2"/> Finanzas</TabsTrigger>
          <TabsTrigger value="inventory" className="flex items-center"><Package className="w-4 h-4 mr-2"/> Inventario Valorizado</TabsTrigger>
        </TabsList>

        <TabsContent value="sales" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-4">
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm">Total Ventas</CardTitle></CardHeader>
              <CardContent><div className="text-2xl font-bold">{salesReport?.totalSales || 0}</div></CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm">Ingresos Brutos</CardTitle></CardHeader>
              <CardContent><div className="text-2xl font-bold text-primary">{formatCurrency(salesReport?.totalRevenue || 0)}</div></CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm">Impuestos (IVA)</CardTitle></CardHeader>
              <CardContent><div className="text-2xl font-bold">{formatCurrency(salesReport?.totalTax || 0)}</div></CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm">Descuentos</CardTitle></CardHeader>
              <CardContent><div className="text-2xl font-bold text-destructive">{formatCurrency(salesReport?.totalDiscount || 0)}</div></CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader><CardTitle>Ventas por Día</CardTitle></CardHeader>
            <CardContent>
              <div className="h-[400px] w-full mt-4">
                {salesReport?.groupedData && (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={salesReport.groupedData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" tickFormatter={(val) => new Date(val).toLocaleDateString('es-MX', { day: '2-digit', month: 'short' })} />
                      <YAxis tickFormatter={(val) => `$${val}`} />
                      <RechartsTooltip formatter={(val: number) => formatCurrency(val)} />
                      <Bar dataKey="total" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="finance" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm">Ingresos Totales</CardTitle></CardHeader>
              <CardContent><div className="text-3xl font-bold text-green-600">{formatCurrency(financeReport?.totalRevenue || 0)}</div></CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm">Gastos y Compras</CardTitle></CardHeader>
              <CardContent><div className="text-3xl font-bold text-destructive">-{formatCurrency((financeReport?.totalExpenses || 0) + (financeReport?.totalPurchases || 0))}</div></CardContent>
            </Card>
            <Card className="bg-primary/10">
              <CardHeader className="pb-2"><CardTitle className="text-sm text-primary">Beneficio Neto</CardTitle></CardHeader>
              <CardContent><div className="text-3xl font-bold text-primary">{formatCurrency(financeReport?.netProfit || 0)}</div></CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="inventory" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm">Productos en Catálogo</CardTitle></CardHeader>
              <CardContent><div className="text-3xl font-bold">{inventoryReport?.totalProducts || 0}</div></CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm">Valor Total del Inventario</CardTitle></CardHeader>
              <CardContent><div className="text-3xl font-bold text-primary">{formatCurrency(inventoryReport?.totalValue || 0)}</div></CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
