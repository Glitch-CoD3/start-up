import { formatCurrency } from '../../../lib/formatters'

export default function OrderReview({ quote, deliveryPending = false }) {
  return (
    <div className="checkout-review">
      <div className="checkout-review__items">
        {(quote?.items ?? []).map((item) => (
          <div className="checkout-review__item" key={item.cart_id}>
            <span>{item.product_name}{item.variant_label && <small>{item.variant_label}</small>}<small>Qty {item.quantity}</small></span>
            <strong>{formatCurrency(item.line_total)}</strong>
          </div>
        ))}
      </div>
      <div className="checkout-review__total"><span>Subtotal</span><strong>{quote ? formatCurrency(quote.subtotal) : 'Calculating…'}</strong></div>
      {Number(quote?.discount_amount) > 0 && <div className="summary-row"><span>Product discounts</span><strong>−{formatCurrency(quote.discount_amount)}</strong></div>}
      <div className="summary-row"><span>Delivery</span><strong>{deliveryPending ? 'Calculated after address confirmation' : quote ? formatCurrency(quote.delivery_charge) : 'Calculating…'}</strong></div>
      <div className="checkout-review__total">
        <span>{deliveryPending ? 'Items total before delivery' : 'Total'}</span>
        <strong>{quote ? formatCurrency(deliveryPending ? quote.subtotal - quote.discount_amount : quote.total) : 'Calculating…'}</strong>
      </div>
      <p className="checkout-review__note">
        {deliveryPending
          ? 'Current catalog prices are shown. Delivery and the final total are verified after your address is saved.'
          : 'Prices, discounts, and delivery are calculated from current store settings.'}
      </p>
    </div>
  )
}