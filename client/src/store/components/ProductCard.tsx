import { Link } from 'react-router-dom';
import { money } from '../../format';
import { useCart } from '../cart';
import { useToast } from '../../components/Toast';
import ProductImage from './ProductImage';
import StockBadge from './StockBadge';

export default function ProductCard({ product }: { product: any }) {
  const { add } = useCart();
  const toast = useToast();
  const soldOut = (product.stock ?? 0) <= 0;

  return (
    <article className="product-card">
      <Link to={`/shop/${product._id}`} className="product-card-link">
        <ProductImage product={product} />
        <div className="product-card-body">
          {product.category && <span className="product-category">{product.category}</span>}
          <h3>{product.name}</h3>
          <div className="product-card-meta">
            <strong className="price">{money(product.price)}</strong>
            <StockBadge product={product} />
          </div>
        </div>
      </Link>
      <button
        type="button"
        className="primary full"
        disabled={soldOut}
        onClick={() => { add(product); toast(`Added ${product.name} to your cart`); }}
      >
        {soldOut ? 'Sold out' : 'Add to cart'}
      </button>
    </article>
  );
}
