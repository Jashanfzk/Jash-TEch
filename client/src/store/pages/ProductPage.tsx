import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { request } from '../../api';
import { money } from '../../format';
import { useToast } from '../../components/Toast';
import { useCart } from '../cart';
import { MAX_QUANTITY } from '../storeInfo';
import ProductImage from '../components/ProductImage';
import QuantityPicker from '../components/QuantityPicker';
import StockBadge from '../components/StockBadge';

export default function ProductPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { add, items } = useCart();
  const toast = useToast();
  const [product, setProduct] = useState(null);
  const [error, setError] = useState('');
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    request(`/store/products/${id}`).then(setProduct).catch((err) => setError(err.message));
  }, [id]);

  if (error) {
    return (
      <div className="store-container empty-state">
        <h1>Product not found</h1>
        <p>It may have been removed from the shop.</p>
        <Link to="/shop" className="primary">Back to the shop</Link>
      </div>
    );
  }
  if (!product) return <p className="store-container store-muted section">Loading…</p>;

  const inCart = items.find((i) => i.productId === product._id)?.quantity ?? 0;
  const maxCanAdd = Math.max(0, Math.min(product.stock, MAX_QUANTITY) - inCart);
  const soldOut = product.stock <= 0;
  const qty = Math.min(quantity, maxCanAdd);

  const addToCart = (goToCart) => {
    add(product, qty);
    if (goToCart) navigate('/cart');
    else toast(`Added ${qty} × ${product.name} to your cart`);
    setQuantity(1);
  };

  return (
    <div className="store-container section">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link to="/shop">Shop</Link>
        {product.category && <> / <Link to={`/shop?category=${encodeURIComponent(product.category)}`}>{product.category}</Link></>}
        {' / '}<span>{product.name}</span>
      </nav>

      <div className="product-detail">
        <ProductImage product={product} className="large" />
        <div className="product-info">
          {product.category && <span className="product-category">{product.category}</span>}
          <h1>{product.name}</h1>
          <p className="price big">{money(product.price)}</p>
          <StockBadge product={product} />
          {product.description && <p className="product-description">{product.description}</p>}

          {!soldOut && maxCanAdd > 0 && (
            <div className="buy-box">
              <QuantityPicker value={qty} max={maxCanAdd} onChange={setQuantity} />
              <button type="button" className="primary big" onClick={() => addToCart(false)}>Add to cart</button>
              <button type="button" className="secondary big" onClick={() => addToCart(true)}>Buy now</button>
            </div>
          )}
          {!soldOut && maxCanAdd === 0 && <p className="store-muted">You have the maximum available in your cart. <Link to="/cart">View cart</Link></p>}
          {soldOut && <p className="store-muted">This item is sold out. Check back soon or ask us in store.</p>}

          <ul className="product-perks">
            <li>Free in-store pickup, usually ready the same day</li>
            <li>Local delivery in Toronto for $9.99</li>
            <li>30-day returns on unopened items</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
