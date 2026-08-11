import React, { useEffect, useRef } from 'react';
import { useLocation, useParams } from 'wouter';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { 
  useGetProduct, 
  useCreateProduct, 
  useUpdateProduct, 
  useGetCategories,
  getGetProductQueryKey,
  ProductInputUnit 
} from '@workspace/api-client-react';
import { Card, CardContent, CardHeader, CardTitle } from '@workspace/cremeria-ds/components/ui/card';
import { Input } from '@workspace/cremeria-ds/components/ui/input';
import { Button } from '@workspace/cremeria-ds/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@workspace/cremeria-ds/components/ui/form';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@workspace/cremeria-ds/components/ui/select';
import { useToast } from '@workspace/cremeria-ds/hooks/use-toast';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Link } from 'wouter';

const productSchema = z.object({
  sku: z.string().min(1, 'El SKU es requerido'),
  barcode: z.string().optional(),
  name: z.string().min(1, 'El nombre es requerido'),
  description: z.string().optional(),
  categoryId: z.coerce.number().min(1, 'La categoría es requerida'),
  brand: z.string().optional(),
  unit: z.nativeEnum(ProductInputUnit),
  purchasePrice: z.coerce.number().min(0, 'Debe ser mayor o igual a 0'),
  salePrice: z.coerce.number().min(0, 'Debe ser mayor o igual a 0'),
  stock: z.coerce.number(),
  minStock: z.coerce.number().min(0),
  maxStock: z.coerce.number().min(0),
  taxPct: z.coerce.number().min(0).max(100),
  active: z.boolean().default(true),
});

export default function ProductForm() {
  const params = useParams();
  const [_, setLocation] = useLocation();
  const { toast } = useToast();
  
  const isNew = !params.id || params.id === 'new';
  const productId = isNew ? null : parseInt(params.id!);
  
  const { data: product, isLoading: isProductLoading } = useGetProduct(
    productId!, 
    { query: { enabled: !!productId, queryKey: getGetProductQueryKey(productId ?? 0) } }
  );
  const { data: categories } = useGetCategories();
  
  const createMutation = useCreateProduct();
  const updateMutation = useUpdateProduct();

  const form = useForm<z.infer<typeof productSchema>>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      sku: '',
      barcode: '',
      name: '',
      description: '',
      categoryId: 0,
      brand: '',
      unit: 'pieza',
      purchasePrice: 0,
      salePrice: 0,
      stock: 0,
      minStock: 5,
      maxStock: 100,
      taxPct: 0,
      active: true,
    },
  });

  const initializedForId = useRef<number | null>(null);

  useEffect(() => {
    if (product && productId && initializedForId.current !== productId) {
      initializedForId.current = productId;
      form.reset({
        ...product,
        barcode: product.barcode || '',
        description: product.description || '',
        brand: product.brand || '',
      });
    }
  }, [product, productId, form]);

  const onSubmit = (values: z.infer<typeof productSchema>) => {
    if (isNew) {
      createMutation.mutate({ data: values }, {
        onSuccess: () => {
          toast({ title: 'Producto creado' });
          setLocation('/products');
        }
      });
    } else {
      updateMutation.mutate({ id: productId!, data: values }, {
        onSuccess: () => {
          toast({ title: 'Producto actualizado' });
          setLocation('/products');
        }
      });
    }
  };

  const isPending = createMutation.isPending || updateMutation.isPending;

  if (!isNew && isProductLoading) return <div>Cargando...</div>;

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex items-center gap-4">
        <Link href="/products">
          <Button variant="ghost" size="icon">
            <ArrowLeft className="h-5 w-5" />
          </Button>
        </Link>
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            {isNew ? 'Nuevo Producto' : 'Editar Producto'}
          </h1>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Detalles del Producto</CardTitle>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Nombre</FormLabel>
                      <FormControl>
                        <Input {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="sku"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>SKU</FormLabel>
                      <FormControl>
                        <Input {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={form.control}
                  name="categoryId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Categoría</FormLabel>
                      <Select 
                        onValueChange={field.onChange} 
                        defaultValue={field.value ? field.value.toString() : ""}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selecciona una categoría" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {categories?.map(cat => (
                            <SelectItem key={cat.id} value={cat.id.toString()}>{cat.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="unit"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Unidad de medida</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selecciona una unidad" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="pieza">Pieza</SelectItem>
                          <SelectItem value="kilogramo">Kilogramo</SelectItem>
                          <SelectItem value="litro">Litro</SelectItem>
                          <SelectItem value="caja">Caja</SelectItem>
                          <SelectItem value="paquete">Paquete</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="purchasePrice"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Precio de Compra</FormLabel>
                      <FormControl>
                        <Input type="number" step="0.01" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="salePrice"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Precio de Venta</FormLabel>
                      <FormControl>
                        <Input type="number" step="0.01" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="stock"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Stock Inicial</FormLabel>
                      <FormControl>
                        <Input type="number" step="any" {...field} disabled={!isNew} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="minStock"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Stock Mínimo</FormLabel>
                      <FormControl>
                        <Input type="number" step="any" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="flex justify-end gap-4 border-t pt-4">
                <Link href="/products">
                  <Button variant="outline" type="button">Cancelar</Button>
                </Link>
                <Button type="submit" disabled={isPending}>
                  {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Guardar Producto
                </Button>
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}
