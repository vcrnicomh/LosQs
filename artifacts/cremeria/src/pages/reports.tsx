import React, { useState } from 'react';
import { useGetReportSales, useGetReportFinance, useGetReportInventory, useGetReportSalesDetail, getGetReportSalesDetailQueryKey } from '@workspace/api-client-react';
import { useAuth } from '@/context/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { formatCurrency } from '@/lib/format';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer } from 'recharts';
import { format, subDays } from 'date-fns';
import { DollarSign, Package, TrendingUp, FileDown, FileText, Printer, List } from 'lucide-react';

export default function Reports() {
  const { user } = useAuth();
  const canViewDetail = user?.role === 'admin' || user?.role === 'encargado';

  const [dateFrom, setDateFrom] = useState(format(subDays(new Date(), 30), 'yyyy-MM-dd'));
  const [dateTo, setDateTo] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [activeTab, setActiveTab] = useState('sales');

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

  const { data: salesDetail, isLoading: isLoadingDetail } = useGetReportSalesDetail(
    { from: dateFrom, to: dateTo },
    { query: { enabled: canViewDetail, queryKey: getGetReportSalesDetailQueryKey({ from: dateFrom, to: dateTo }) } }
  );

  // ── CSV helpers ──────────────────────────────────────────────────────────────

  const downloadCSV = (filename: string, rows: string[][]) => {
    const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportSalesCSV = () => {
    if (!salesReport) return;
    const header = ['Fecha', 'Ventas', 'Total (MXN)'];
    const rows = (salesReport.groupedData ?? []).map((r: any) => [
      r.label,
      String(r.count ?? ''),
      String(r.total ?? ''),
    ]);
    const summary = [
      ['', '', ''],
      ['Resumen', '', ''],
      ['Total Ventas', String(salesReport.totalSales), ''],
      ['Ingresos Brutos', '', String(salesReport.totalRevenue)],
      ['IVA', '', String(salesReport.totalTax)],
      ['Descuentos', '', String(salesReport.totalDiscount)],
    ];
    downloadCSV(`ventas_${dateFrom}_${dateTo}.csv`, [header, ...rows, ...summary]);
  };

  const exportDetailCSV = () => {
    if (!salesDetail) return;
    const header = [
      'ID Venta', 'Fecha', 'Cliente', 'Método de Pago',
      'Producto', 'Unidad', 'Cantidad', 'Precio Unitario',
      'Descuento (%)', 'IVA', 'Subtotal', 'Total Venta',
    ];
    const rows = (salesDetail.rows ?? []).map((r: any) => [
      String(r.saleId),
      r.date,
      r.customerName ?? '',
      r.paymentMethod,
      r.productName ?? '',
      r.unit ?? '',
      String(r.quantity),
      String(r.unitPrice),
      String(r.discount),
      String(r.tax),
      String(r.subtotal),
      String(r.saleTotal),
    ]);
    downloadCSV(`detalle_ventas_${dateFrom}_${dateTo}.csv`, [header, ...rows]);
  };

  const exportFinanceCSV = () => {
    if (!financeReport) return;
    const rows = [
      ['Concepto', 'Monto (MXN)'],
      ['Ingresos Totales', String(financeReport.totalRevenue)],
      ['Gastos', String(financeReport.totalExpenses)],
      ['Compras', String(financeReport.totalPurchases)],
      ['Beneficio Bruto', String(financeReport.grossProfit)],
      ['Beneficio Neto', String(financeReport.netProfit)],
    ];
    downloadCSV(`finanzas_${dateFrom}_${dateTo}.csv`, rows);
  };

  const exportInventoryCSV = () => {
    if (!inventoryReport) return;
    const header = ['Producto', 'Stock', 'Unidad', 'Precio Compra', 'Precio Venta', 'Valor en Inventario'];
    const rows = (inventoryReport.items ?? []).map((r: any) => [
      r.name,
      String(r.stock),
      r.unit,
      String(r.purchasePrice),
      String(r.salePrice),
      String(r.stockValue),
    ]);
    downloadCSV(`inventario.csv`, [header, ...rows]);
  };

  // ── PDF (print-to-PDF) ───────────────────────────────────────────────────────

  const exportPDF = () => {
    window.print();
  };

  // ── Render ───────────────────────────────────────────────────────────────────

  const csvHandler: Record<string, () => void> = {
    sales: exportSalesCSV,
    ...(canViewDetail ? { detail: exportDetailCSV } : {}),
    finance: exportFinanceCSV,
    inventory: exportInventoryCSV,
  };

  const paymentMethodLabel: Record<string, string> = {
    efectivo: 'Efectivo',
    tarjeta: 'Tarjeta',
    transferencia: 'Transferencia',
    mixto: 'Mixto',
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Reportes</h1>
          <p className="text-muted-foreground mt-1">Análisis detallado de tu negocio.</p>
        </div>

        <div className="flex gap-2 flex-wrap no-print">
          <Button variant="outline" onClick={csvHandler[activeTab]}>
            <FileDown className="w-4 h-4 mr-2" />
            Exportar CSV
          </Button>
          <Button variant="outline" onClick={exportPDF}>
            <Printer className="w-4 h-4 mr-2" />
            Exportar PDF
          </Button>
        </div>
      </div>

      {/* ── Date filter ── */}
      <Card className="bg-muted/30 border-dashed no-print">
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

      {/* ── Tabs ── */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="bg-muted p-1 no-print">
          <TabsTrigger value="sales" className="flex items-center"><DollarSign className="w-4 h-4 mr-2" /> Ventas</TabsTrigger>
          {canViewDetail && (
            <TabsTrigger value="detail" className="flex items-center"><List className="w-4 h-4 mr-2" /> Detalle de ventas</TabsTrigger>
          )}
          <TabsTrigger value="finance" className="flex items-center"><TrendingUp className="w-4 h-4 mr-2" /> Finanzas</TabsTrigger>
          <TabsTrigger value="inventory" className="flex items-center"><Package className="w-4 h-4 mr-2" /> Inventario Valorizado</TabsTrigger>
        </TabsList>

        {/* ── Sales tab ── */}
        <TabsContent value="sales" className="space-y-4">
          {/* Print-only header */}
          <div className="hidden print:block print-header mb-4">
            <h2 className="text-xl font-bold">Reporte de Ventas</h2>
            <p className="text-sm text-gray-500">Período: {dateFrom} al {dateTo}</p>
          </div>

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

              {/* Print-only table for sales data */}
              {salesReport?.groupedData && salesReport.groupedData.length > 0 && (
                <table className="hidden print:table w-full text-sm mt-4 border-collapse">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-1 pr-4">Fecha</th>
                      <th className="text-right py-1 pr-4">Ventas</th>
                      <th className="text-right py-1">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {salesReport.groupedData.map((r: any) => (
                      <tr key={r.label} className="border-b border-gray-100">
                        <td className="py-1 pr-4">{r.label}</td>
                        <td className="text-right py-1 pr-4">{r.count}</td>
                        <td className="text-right py-1">{formatCurrency(r.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── Sales detail tab (admin/encargado only) ── */}
        {canViewDetail && <TabsContent value="detail" className="space-y-4">
          <div className="hidden print:block print-header mb-4">
            <h2 className="text-xl font-bold">Detalle de Ventas</h2>
            <p className="text-sm text-gray-500">Período: {dateFrom} al {dateTo}</p>
          </div>

          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              {isLoadingDetail
                ? 'Cargando…'
                : `${salesDetail?.totalRows ?? 0} líneas de venta en el período`}
            </p>
          </div>

          <Card>
            <CardContent className="p-0 overflow-x-auto">
              {isLoadingDetail ? (
                <div className="p-8 text-center text-muted-foreground text-sm">Cargando datos…</div>
              ) : !salesDetail?.rows?.length ? (
                <div className="p-8 text-center text-muted-foreground text-sm">Sin ventas en el período seleccionado.</div>
              ) : (
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b bg-muted/40">
                      <th className="text-left py-2 px-3 font-medium whitespace-nowrap">ID</th>
                      <th className="text-left py-2 px-3 font-medium whitespace-nowrap">Fecha</th>
                      <th className="text-left py-2 px-3 font-medium whitespace-nowrap">Cliente</th>
                      <th className="text-left py-2 px-3 font-medium whitespace-nowrap">Pago</th>
                      <th className="text-left py-2 px-3 font-medium whitespace-nowrap">Producto</th>
                      <th className="text-right py-2 px-3 font-medium whitespace-nowrap">Cant.</th>
                      <th className="text-right py-2 px-3 font-medium whitespace-nowrap">Precio Unit.</th>
                      <th className="text-right py-2 px-3 font-medium whitespace-nowrap">Desc. (%)</th>
                      <th className="text-right py-2 px-3 font-medium whitespace-nowrap">IVA</th>
                      <th className="text-right py-2 px-3 font-medium whitespace-nowrap">Subtotal</th>
                      <th className="text-right py-2 px-3 font-medium whitespace-nowrap">Total Venta</th>
                    </tr>
                  </thead>
                  <tbody>
                    {salesDetail.rows.map((row: any, idx: number) => (
                      <tr key={`${row.saleId}-${idx}`} className="border-b border-gray-100 hover:bg-muted/20">
                        <td className="py-2 px-3 text-muted-foreground">{row.saleId}</td>
                        <td className="py-2 px-3 whitespace-nowrap">{row.date}</td>
                        <td className="py-2 px-3 whitespace-nowrap">{row.customerName || <span className="text-muted-foreground">—</span>}</td>
                        <td className="py-2 px-3 whitespace-nowrap">{paymentMethodLabel[row.paymentMethod] ?? row.paymentMethod}</td>
                        <td className="py-2 px-3">
                          {row.productName || <span className="text-muted-foreground">—</span>}
                          {row.unit && <span className="text-xs text-muted-foreground ml-1">({row.unit})</span>}
                        </td>
                        <td className="py-2 px-3 text-right">{row.quantity}</td>
                        <td className="py-2 px-3 text-right">{formatCurrency(row.unitPrice)}</td>
                        <td className="py-2 px-3 text-right">{row.discount}%</td>
                        <td className="py-2 px-3 text-right">{formatCurrency(row.tax)}</td>
                        <td className="py-2 px-3 text-right font-medium">{formatCurrency(row.subtotal)}</td>
                        <td className="py-2 px-3 text-right font-semibold text-primary">{formatCurrency(row.saleTotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </TabsContent>}

        {/* ── Finance tab ── */}
        <TabsContent value="finance" className="space-y-4">
          <div className="hidden print:block print-header mb-4">
            <h2 className="text-xl font-bold">Reporte Financiero</h2>
            <p className="text-sm text-gray-500">Período: {dateFrom} al {dateTo}</p>
          </div>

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

          {/* Print-only finance table */}
          <table className="hidden print:table w-full text-sm mt-4 border-collapse">
            <tbody>
              {[
                ['Ingresos Totales', formatCurrency(financeReport?.totalRevenue || 0)],
                ['Gastos', formatCurrency(financeReport?.totalExpenses || 0)],
                ['Compras', formatCurrency(financeReport?.totalPurchases || 0)],
                ['Beneficio Bruto', formatCurrency(financeReport?.grossProfit || 0)],
                ['Beneficio Neto', formatCurrency(financeReport?.netProfit || 0)],
              ].map(([label, val]) => (
                <tr key={label} className="border-b border-gray-200">
                  <td className="py-2 pr-4 font-medium">{label}</td>
                  <td className="text-right py-2">{val}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TabsContent>

        {/* ── Inventory tab ── */}
        <TabsContent value="inventory" className="space-y-4">
          <div className="hidden print:block print-header mb-4">
            <h2 className="text-xl font-bold">Inventario Valorizado</h2>
            <p className="text-sm text-gray-500">Generado: {format(new Date(), 'yyyy-MM-dd')}</p>
          </div>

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

          {/* Inventory table (visible on screen AND in print) */}
          {inventoryReport?.items && inventoryReport.items.length > 0 && (
            <Card>
              <CardHeader><CardTitle className="text-sm">Detalle por Producto</CardTitle></CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-2 pr-3">Producto</th>
                      <th className="text-right py-2 pr-3">Stock</th>
                      <th className="text-right py-2 pr-3 hidden sm:table-cell">Precio Compra</th>
                      <th className="text-right py-2 pr-3 hidden sm:table-cell">Precio Venta</th>
                      <th className="text-right py-2">Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inventoryReport.items.map((item: any) => (
                      <tr key={item.productId} className="border-b border-gray-100 hover:bg-muted/30">
                        <td className="py-2 pr-3">{item.name} <span className="text-xs text-muted-foreground">({item.unit})</span></td>
                        <td className="text-right py-2 pr-3">{item.stock}</td>
                        <td className="text-right py-2 pr-3 hidden sm:table-cell">{formatCurrency(item.purchasePrice)}</td>
                        <td className="text-right py-2 pr-3 hidden sm:table-cell">{formatCurrency(item.salePrice)}</td>
                        <td className="text-right py-2 font-medium">{formatCurrency(item.stockValue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
