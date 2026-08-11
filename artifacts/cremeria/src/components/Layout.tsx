import React from 'react';
import { Link, useLocation } from 'wouter';
import { useAuth } from '@/context/AuthContext';
import { useLogout, getGetMeQueryKey } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Store,
  LayoutDashboard,
  ShoppingCart,
  Package,
  Tags,
  ArrowRightLeft,
  Users,
  Truck,
  DollarSign,
  Wallet,
  FileText,
  UserCog,
  LogOut,
  Loader2,
  Menu,
} from 'lucide-react';
import { Button } from '@workspace/cremeria-ds/components/ui/button';
import { cn } from '@workspace/cremeria-ds/lib/utils';

const navItems = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/pos', label: 'Punto de Venta', icon: ShoppingCart },
  { href: '/products', label: 'Productos', icon: Package },
  { href: '/categories', label: 'Categorías', icon: Tags },
  { href: '/inventory', label: 'Inventario', icon: ArrowRightLeft },
  { href: '/purchases', label: 'Compras', icon: ShoppingCart },
  { href: '/sales', label: 'Ventas', icon: DollarSign },
  { href: '/customers', label: 'Clientes', icon: Users },
  { href: '/suppliers', label: 'Proveedores', icon: Truck },
  { href: '/caja', label: 'Caja', icon: Wallet },
  { href: '/expenses', label: 'Gastos', icon: FileText },
  { href: '/reports', label: 'Reportes', icon: FileText },
  { href: '/users', label: 'Usuarios', icon: UserCog, adminOnly: true },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  const [location, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const logout = useLogout();

  const handleLogout = () => {
    logout.mutate(undefined, {
      onSuccess: () => {
        queryClient.setQueryData(getGetMeQueryKey(), null);
        queryClient.clear();
        setLocation('/login');
      },
    });
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return null; // Will redirect via AuthContext
  }

  return (
    <div className="min-h-screen flex bg-muted/30">
      {/* Sidebar */}
      <aside className="w-64 bg-sidebar border-r border-sidebar-border hidden md:flex flex-col sticky top-0 h-screen">
        <div className="h-16 flex items-center px-6 border-b border-sidebar-border bg-sidebar-primary text-sidebar-primary-foreground">
          <Store className="h-6 w-6 mr-3" />
          <span className="font-bold text-lg tracking-tight">Cremería</span>
        </div>
        <div className="flex-1 overflow-y-auto py-4">
          <nav className="space-y-1 px-3">
            {navItems.map((item) => {
              if (item.adminOnly && user.role !== 'admin') return null;
              const isActive = location.startsWith(item.href) && (item.href !== '/' || location === '/');
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center px-3 py-2.5 text-sm font-medium rounded-md transition-colors",
                    isActive
                      ? "bg-sidebar-accent text-sidebar-accent-foreground"
                      : "text-sidebar-foreground hover:bg-sidebar-accent/50 hover:text-sidebar-accent-foreground"
                  )}
                >
                  <item.icon className="h-5 w-5 mr-3 opacity-80" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
        <div className="p-4 border-t border-sidebar-border">
          <div className="flex items-center mb-4 px-2">
            <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold mr-3">
              {user.name.charAt(0).toUpperCase()}
            </div>
            <div className="flex-1 overflow-hidden">
              <p className="text-sm font-medium truncate">{user.name}</p>
              <p className="text-xs text-muted-foreground capitalize">{user.role}</p>
            </div>
          </div>
          <Button variant="outline" className="w-full justify-start" onClick={handleLogout} disabled={logout.isPending}>
            <LogOut className="h-4 w-4 mr-2" />
            Salir
          </Button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 flex flex-col min-w-0">
        <header className="h-16 border-b bg-background flex items-center justify-between px-4 sm:px-6 sticky top-0 z-10">
          <div className="flex items-center md:hidden">
            <Store className="h-6 w-6 text-primary mr-2" />
            <span className="font-bold text-lg">Cremería</span>
          </div>
          <div className="hidden md:block">
            {/* Breadcrumb or title could go here */}
          </div>
          <div className="flex items-center md:hidden">
            <Button variant="ghost" size="icon" onClick={handleLogout}>
              <LogOut className="h-5 w-5" />
            </Button>
          </div>
        </header>
        <div className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full">
          {children}
        </div>
      </main>
    </div>
  );
}
