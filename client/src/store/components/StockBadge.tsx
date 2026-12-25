export default function StockBadge({ product }: { product: any }) {
  const stock = product.stock ?? 0;
  if (stock <= 0) return <span className="stock-badge out">Sold out</span>;
  if (stock <= (product.lowStockThreshold ?? 5)) return <span className="stock-badge low">Only {stock} left</span>;
  return <span className="stock-badge in">In stock</span>;
}
