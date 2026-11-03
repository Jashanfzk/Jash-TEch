import { Route, Routes } from 'react-router-dom';
import { CartProvider } from './cart';
import StoreLayout from './components/StoreLayout';
import Home from './pages/Home';
import Shop from './pages/Shop';
import ProductPage from './pages/ProductPage';
import Services from './pages/Services';
import Cart from './pages/Cart';
import Checkout from './pages/Checkout';
import OrderConfirmation from './pages/OrderConfirmation';
import TrackOrder from './pages/TrackOrder';
import BookRepair from './pages/BookRepair';
import RepairConfirmation from './pages/RepairConfirmation';
import NotFound from './pages/NotFound';

// The customer-facing shop
export default function StoreApp() {
  return (
    <CartProvider>
      <Routes>
        <Route element={<StoreLayout />}>
          <Route index element={<Home />} />
          <Route path="shop" element={<Shop />} />
          <Route path="shop/:id" element={<ProductPage />} />
          <Route path="services" element={<Services />} />
          <Route path="repairs/book" element={<BookRepair />} />
          <Route path="repairs/:bookingNumber" element={<RepairConfirmation />} />
          <Route path="cart" element={<Cart />} />
          <Route path="checkout" element={<Checkout />} />
          <Route path="order/:orderNumber" element={<OrderConfirmation />} />
          <Route path="track" element={<TrackOrder />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </CartProvider>
  );
}
