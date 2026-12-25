import { useState } from 'react';

const PALETTES = [
  ['#e9effb', '#3856a6'], ['#fdf2dc', '#b07a12'], ['#e8f7ef', '#228957'],
  ['#fbeaf0', '#a23b63'], ['#efeafb', '#5b3fa6'], ['#e6f4f7', '#1f7a8c'],
];

// Picks the same colours for the same product name every time
function paletteFor(text = '') {
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return PALETTES[hash % PALETTES.length];
}

// Shows the product photo, or a tidy coloured tile with initials when there is none (or it fails to load)
export default function ProductImage({ product, className = '' }: { product: any; className?: string }) {
  const [failed, setFailed] = useState(false);

  if (product.imageUrl && !failed) {
    return <img className={`product-image ${className}`} src={product.imageUrl} alt={product.name} loading="lazy" onError={() => setFailed(true)} />;
  }

  const [background, color] = paletteFor(product.name);
  const initials = product.name.split(/\s+/).filter((w) => /^[A-Za-z0-9]/.test(w)).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
  return (
    <div className={`product-image placeholder ${className}`} style={{ background, color }} role="img" aria-label={product.name}>
      <span>{initials}</span>
      {product.category && <small>{product.category}</small>}
    </div>
  );
}
