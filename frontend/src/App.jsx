import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { CartProvider } from './context/CartContext';
import { AuthProvider } from './context/AuthContext';
import Navbar from './components/Navbar';
import Toast from './components/Toast';
import InteractiveBackground from './components/InteractiveBackground';
import ProductList from './pages/ProductList';
import ProductDetail from './pages/ProductDetail';
import CartPage from './pages/CartPage';
import CheckoutPage from './pages/CheckoutPage';
import OrderSummary from './pages/OrderSummary';
import AuthPage from './pages/AuthPage';
import AccountPage from './pages/AccountPage';
import SiteFooter from './components/SiteFooter';

export default function App() {
  return (
    <AuthProvider>
      <CartProvider>
        <BrowserRouter>
          <InteractiveBackground />
          <Navbar />
          <main>
            <Routes>
              <Route path="/" element={<ProductList />} />
              <Route path="/products/:id" element={<ProductDetail />} />
              <Route path="/cart" element={<CartPage />} />
              <Route path="/checkout" element={<CheckoutPage />} />
              <Route path="/login" element={<AuthPage />} />
              <Route path="/register" element={<AuthPage />} />
              <Route path="/account" element={<AccountPage />} />
              <Route path="/order-summary/:orderId" element={<OrderSummary />} />
            </Routes>
          </main>
          <SiteFooter />
          <Toast />
        </BrowserRouter>
      </CartProvider>
    </AuthProvider>
  );
}
