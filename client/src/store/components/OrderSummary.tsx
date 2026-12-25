import { cents } from '../../format';

// Totals box used by Cart, Checkout and the order pages. Amounts come from the server, in cents.
export default function OrderSummary({ quote, showShipping = true, children }: { quote: any; showShipping?: boolean; children?: ReactNode }) {
  return (
    <div className="summary">
      <dl>
        <div><dt>Subtotal</dt><dd>{cents(quote.subtotal)}</dd></div>
        {showShipping && <div><dt>Delivery</dt><dd>{quote.shipping ? cents(quote.shipping) : 'Free (pickup)'}</dd></div>}
        <div><dt>{quote.taxLabel ?? 'HST (13%)'}</dt><dd>{cents(quote.tax)}</dd></div>
        <div className="summary-total"><dt>Total</dt><dd>{cents(quote.total)}</dd></div>
      </dl>
      {children}
    </div>
  );
}
import type { ReactNode } from 'react';
