import { Route, Switch, Redirect } from 'wouter';
import { Layout } from '@/components/Layout';
import { AuthProvider } from '@/context/AuthContext';

import Login from '@/pages/login';
import Dashboard from '@/pages/dashboard';
import Products from '@/pages/products';
import ProductForm from '@/pages/products/form';
import Categories from '@/pages/categories';
import Inventory from '@/pages/inventory';
import Purchases from '@/pages/purchases';
import Sales from '@/pages/sales';
import POS from '@/pages/pos';
import Customers from '@/pages/customers';
import Suppliers from '@/pages/suppliers';
import Caja from '@/pages/caja';
import Expenses from '@/pages/expenses';
import Reports from '@/pages/reports';
import Users from '@/pages/users';
import NotFound from '@/pages/not-found';

export function AppRoutes() {
  return (
    <Switch>
      <Route path="/login" component={Login} />
      
      <Route path="/">
        <Redirect to="/dashboard" />
      </Route>

      <Route path="/:rest*">
        <Layout>
          <Switch>
            <Route path="/dashboard" component={Dashboard} />
            <Route path="/products" component={Products} />
            <Route path="/products/new" component={ProductForm} />
            <Route path="/products/:id/edit" component={ProductForm} />
            <Route path="/categories" component={Categories} />
            <Route path="/inventory" component={Inventory} />
            <Route path="/purchases" component={Purchases} />
            <Route path="/sales" component={Sales} />
            <Route path="/pos" component={POS} />
            <Route path="/customers" component={Customers} />
            <Route path="/suppliers" component={Suppliers} />
            <Route path="/caja" component={Caja} />
            <Route path="/expenses" component={Expenses} />
            <Route path="/reports" component={Reports} />
            <Route path="/users" component={Users} />
            <Route component={NotFound} />
          </Switch>
        </Layout>
      </Route>
    </Switch>
  );
}
