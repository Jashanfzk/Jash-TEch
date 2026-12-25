import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { MAX_QUANTITY } from './storeInfo';

const STORAGE_KEY = 'jashtech.cart';
const CartContext = createContext(null);

function loadCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

// The cart lives in the browser (localStorage), so it survives refreshes without an account.
// It only keeps product ids and quantities plus display info; prices are always re-checked
// by the server (POST /api/store/quote) before showing totals or charging.
export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState(loadCart);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Private browsing or storage full: the cart still works for this visit
    }
  }, [items]);

  const limitFor = (product) => Math.min(MAX_QUANTITY, Math.max(product.stock ?? MAX_QUANTITY, 0));

  const add = useCallback((product, quantity = 1) => {
    setItems((current) => {
      const existing = current.find((i) => i.productId === product._id);
      const nextQuantity = Math.min((existing?.quantity ?? 0) + quantity, limitFor(product));
      const entry = { productId: product._id, name: product.name, price: product.price, imageUrl: product.imageUrl, category: product.category, quantity: nextQuantity };
      return existing ? current.map((i) => (i.productId === product._id ? entry : i)) : [...current, entry];
    });
  }, []);

  const setQuantity = useCallback((productId, quantity) => {
    setItems((current) => current.map((i) => (i.productId === productId ? { ...i, quantity: Math.max(1, Math.min(quantity, MAX_QUANTITY)) } : i)));
  }, []);

  const remove = useCallback((productId) => setItems((current) => current.filter((i) => i.productId !== productId)), []);
  const clear = useCallback(() => setItems([]), []);

  const value = useMemo(() => ({
    items,
    count: items.reduce((sum, i) => sum + i.quantity, 0),
    add,
    setQuantity,
    remove,
    clear,
    // What gets sent to the server: ids and quantities only
    payload: items.map(({ productId, quantity }) => ({ productId, quantity })),
  }), [items, add, setQuantity, remove, clear]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export const useCart = () => useContext(CartContext);
