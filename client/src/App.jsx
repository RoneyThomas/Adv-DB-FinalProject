import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { CatalogPage } from './pages/CatalogPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { BasketPage } from './pages/BasketPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { LoginPage } from './pages/LoginPage';
import { AdminProductsPage } from './pages/AdminProductsPage';
import { ShippingPage } from './pages/ShippingPage';
import { OrderTrackingPage } from './pages/OrderTrackingPage';
import { ReportsPage } from './pages/ReportsPage';
import { InventoryPage } from './pages/InventoryPage';

export default function App() {
    return (
        <BrowserRouter>
            <AuthProvider>
                <Navbar />
                <main className="app-main">
                    <Routes>
                        <Route path="/" element={<CatalogPage />} />
                        <Route path="/products/:id" element={<ProductDetailPage />} />
                        <Route path="/basket" element={<BasketPage />} />
                        <Route path="/checkout" element={<CheckoutPage />} />
                        <Route path="/tracking" element={<OrderTrackingPage />} />
                        <Route path="/reports" element={<ReportsPage />} />
                        <Route path="/login" element={<LoginPage />} />
                        <Route path="/admin/products" element={<AdminProductsPage />} />
                        <Route path="/shipping" element={<ShippingPage />} />
                        <Route path="/inventory" element={<InventoryPage />} />
                        <Route path="*" element={<Navigate to="/" replace />} />
                    </Routes>
                </main>
            </AuthProvider>
        </BrowserRouter>
    );
}
