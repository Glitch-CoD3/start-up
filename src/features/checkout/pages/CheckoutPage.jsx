import { ArrowLeft, ArrowRight, ShieldCheck } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth, useCart, useCatalog } from '../../../app/providers'
import { getUserAddresses, saveUserAddress } from '../../account/api'
import { formatCurrency, getVariantLabel } from '../../../lib/formatters'
import AddressSelect from '../components/AddressSelect'
import OrderReview from '../components/OrderReview'
import PaymentMethod from '../components/PaymentMethod'
import usePlaceOrder from '../hooks/usePlaceOrder'
import {
  beginGuestCheckout,
  getCheckoutQuote,
  updateGuestCheckoutProfile,
} from '../api'

const emptyGuestDetails = {
  full_name: '',
  phone_number: '',
  full_address: '',
  city: '',
  state: '',
  zip_code: '',
}

const normalizeAddressValue = (value) => String(value ?? '').trim().toLowerCase()

function isSameAddress(left, right) {
  return ['full_address', 'phone_number', 'city', 'state', 'zip_code'].every(
    (field) => normalizeAddressValue(left[field]) === normalizeAddressValue(right[field]),
  )
}

function getQuoteFingerprint(quote) {
  const items = (quote?.items ?? [])
    .map((item) => [item.cart_id, Number(item.quantity), Number(item.line_total)])
    .sort(([left], [right]) => String(left).localeCompare(String(right)))
  return JSON.stringify({
    items,
    subtotal: Number(quote?.subtotal),
    discount: Number(quote?.discount_amount),
    delivery: Number(quote?.delivery_charge),
    total: Number(quote?.total),
  })
}

function getGuestPricePreview(cartItems, products) {
  const items = []
  let subtotal = 0
  let discountAmount = 0

  for (const cartItem of cartItems) {
    const product = products.find((entry) => entry.id === cartItem.product_id)
    if (!product) continue
    const variant = product.variants.find((entry) => entry.id === cartItem.product_variant_id) ?? null
    if (cartItem.product_variant_id && !variant) continue

    const quantity = Number(cartItem.quantity)
    const price = Number(variant?.price ?? product.price)
    const basePrice = Number(variant?.base_price ?? product.base_price ?? price)
    if (!Number.isFinite(quantity) || !Number.isFinite(price) || !Number.isFinite(basePrice)) continue

    subtotal += basePrice * quantity
    discountAmount += Math.max(0, basePrice - price) * quantity
    items.push({
      cart_id: cartItem.id ?? `${product.id}:${variant?.id ?? ''}`,
      product_name: product.name,
      variant_label: variant ? getVariantLabel(variant) : '',
      quantity,
      line_total: price * quantity,
    })
  }

  if (!items.length) return null
  return { items, subtotal, discount_amount: discountAmount, total: subtotal - discountAmount }
}

export default function CheckoutPage() {
  const { user, profile, loading: authLoading, error: authError } = useAuth()
  const { items, loading: cartLoading, ready: cartReady, error: cartError, refreshCart } = useCart()
  const { products, refreshCatalog } = useCatalog()
  const authUserId = user?.id
  const isAnonymousUser = Boolean(user?.is_anonymous)
  const navigate = useNavigate()
  const [addresses, setAddresses] = useState([])
  const [addressOwnerId, setAddressOwnerId] = useState(null)
  const [addressError, setAddressError] = useState('')
  const [addressId, setAddressId] = useState('')
  const [guestDetails, setGuestDetails] = useState(() => ({
    ...emptyGuestDetails,
    full_name: profile?.full_name || user?.user_metadata?.full_name || '',
    phone_number: profile?.phone_number || user?.user_metadata?.phone_number || '',
  }))
  const [guestUserId, setGuestUserId] = useState('')
  const [savingGuestAddress, setSavingGuestAddress] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState('bkash')
  const [paymentAccountReference, setPaymentAccountReference] = useState('')
  const [transactionNumber, setTransactionNumber] = useState('')
  const [quote, setQuote] = useState(null)
  const [quoteError, setQuoteError] = useState('')
  const { submitOrder: placeOrder, placing, error: orderError } = usePlaceOrder()
  const isGuestCheckout = !user || Boolean(user.is_anonymous)
  const addressLoading = Boolean(authUserId && addressOwnerId !== authUserId)
  const currentAddresses = addressOwnerId === authUserId ? addresses : []
  const guestAddressIsSaved = Boolean(
    isGuestCheckout && user?.is_anonymous && guestUserId === user.id && addressId,
  )
  const cartSignature = items
    .map((item) => `${item.id ?? `${item.product_id}:${item.product_variant_id ?? ''}`}:${item.quantity}`)
    .sort()
    .join('|')
  const guestPricePreview = isGuestCheckout ? getGuestPricePreview(items, products) : null
  const quoteForDisplay = quote ?? guestPricePreview
  const deliveryPending = Boolean(!quote && guestPricePreview)
  const quoteRequestSequence = useRef(0)

  const refreshQuote = useCallback(async () => {
    if (!addressId || !authUserId || !cartReady || (guestUserId && guestUserId !== authUserId)) {
      return null
    }

    const requestId = ++quoteRequestSequence.current
    try {
      const data = await getCheckoutQuote(addressId)
      if (requestId !== quoteRequestSequence.current) return null
      setQuote(data)
      setQuoteError('')
      return data
    } catch (cause) {
      console.error('Could not calculate checkout totals.', cause)
      if (requestId === quoteRequestSequence.current) {
        setQuoteError(cause.message || 'Checkout totals could not be calculated.')
      }
      return null
    }
  }, [addressId, authUserId, cartReady, guestUserId])

  useEffect(() => {
    if (!authUserId) return undefined
    let active = true
    getUserAddresses(authUserId)
      .then((data) => {
        if (!active) return
        setAddresses(data)
        setAddressError('')
        if (!isAnonymousUser) {
          const selectedAddressId = data.find((address) => address.is_default)?.id ?? data[0]?.id ?? ''
          setAddressId(selectedAddressId)
        }
      })
      .catch((cause) => {
        console.error('Could not load checkout addresses.', cause)
        if (active) setAddressError(cause.message || 'Saved addresses or checkout totals could not be loaded.')
      })
      .finally(() => active && setAddressOwnerId(authUserId))
    return () => { active = false }
  }, [authUserId, isAnonymousUser])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => active && refreshQuote())
    return () => {
      active = false
      quoteRequestSequence.current += 1
    }
  }, [refreshQuote, cartSignature])

  useEffect(() => {
    const refreshWhenActive = () => {
      if (document.visibilityState === 'visible') refreshQuote()
    }
    window.addEventListener('focus', refreshWhenActive)
    document.addEventListener('visibilitychange', refreshWhenActive)
    return () => {
      window.removeEventListener('focus', refreshWhenActive)
      document.removeEventListener('visibilitychange', refreshWhenActive)
    }
  }, [refreshQuote])

  useEffect(() => {
    let active = true
    const refreshPricesWhenActive = () => {
      if (active && document.visibilityState === 'visible') refreshCatalog()
    }
    Promise.resolve().then(refreshPricesWhenActive)
    window.addEventListener('focus', refreshPricesWhenActive)
    document.addEventListener('visibilitychange', refreshPricesWhenActive)
    return () => {
      active = false
      window.removeEventListener('focus', refreshPricesWhenActive)
      document.removeEventListener('visibilitychange', refreshPricesWhenActive)
    }
  }, [refreshCatalog])

  const saveGuestAddress = async (event) => {
    event.preventDefault()
    setSavingGuestAddress(true)
    setAddressError('')
    setQuote(null)
    try {
      const details = {
        ...guestDetails,
        full_name: guestDetails.full_name.trim(),
        phone_number: guestDetails.phone_number.trim(),
        full_address: guestDetails.full_address.trim(),
        city: guestDetails.city.trim(),
        state: guestDetails.state.trim(),
        zip_code: guestDetails.zip_code.trim(),
      }
      const guestUser = user ?? await beginGuestCheckout({
        fullName: details.full_name,
        phoneNumber: details.phone_number,
      })
      if (!guestUser.is_anonymous) {
        throw new Error('Guest checkout could not be started. Please use your saved delivery addresses.')
      }

      setGuestUserId(guestUser.id)
      await updateGuestCheckoutProfile({
        fullName: details.full_name,
        phoneNumber: details.phone_number,
      })

      const existingAddress = currentAddresses.find((address) => isSameAddress(address, details))
      const address = existingAddress ?? await saveUserAddress(guestUser.id, {
        full_address: details.full_address,
        phone_number: details.phone_number,
        city: details.city,
        state: details.state,
        zip_code: details.zip_code,
        is_default: false,
      })
      setAddresses((current) => existingAddress ? current : [...current, address])
      setAddressId(address.id)
      setGuestDetails(details)
    } catch (cause) {
      console.error('Could not save guest checkout details.', cause)
      setAddressError(cause.message || 'Your delivery details could not be saved.')
    } finally {
      setSavingGuestAddress(false)
    }
  }

  const submitOrder = async (event) => {
    event.preventDefault()
    if (!addressId || !user) return
    const latestQuote = await refreshQuote()
    if (!latestQuote) return
    if (getQuoteFingerprint(quote) !== getQuoteFingerprint(latestQuote)) {
      setQuoteError('A product price or delivery charge changed. Review the updated total, then place your order again.')
      return
    }
    const order = await placeOrder({
      addressId,
      paymentMethod,
      paymentAccountReference,
      transactionNumber,
    })
    if (!order) return
    await refreshCart()
    navigate(`/order-success/${order.id}`, { state: { orderNumber: order.order_number } })
  }

  if (authLoading || addressLoading || cartLoading || (user && !cartReady && !cartError)) {
    return <div className="detail-loading" aria-label="Preparing checkout"><span /></div>
  }

  if (!items.length) {
    return (
      <section className="checkout-page">
        <div className="checkout-empty">
          <span className="eyebrow">Almost there</span>
          <h1>Your bag is empty.</h1>
          <Link className="button button--dark" to="/shop">Explore the collection <ArrowRight size={16} /></Link>
        </div>
      </section>
    )
  }

  return (
    <section className="checkout-page">
      <Link className="back-link checkout-back" to="/cart"><ArrowLeft size={15} /> Back to your bag</Link>
      <div className="checkout-heading"><span className="eyebrow">The final little details</span><h1>Place your order<span>.</span></h1><p>{isGuestCheckout ? 'Enter your delivery details and payment reference. No account registration is needed.' : 'Choose a delivery address and add your payment reference.'}</p></div>
      {(addressError || quoteError || orderError || cartError || authError) && <div className="notice notice--error" role="alert">{addressError || quoteError || orderError || cartError || authError}</div>}
      <div className="checkout-layout">
        <div className="checkout-main">
          <section className="checkout-card">
            <div className="checkout-card__heading"><span className="checkout-step">01</span><div><span className="eyebrow">Where should we send it?</span><h2>Delivery address</h2></div></div>
            {isGuestCheckout && guestAddressIsSaved ? (
              <>
                <div className="checkout-address checkout-address--selected">
                  <span className="checkout-address__body">
                    <span className="checkout-address__title"><strong>{guestDetails.full_name}</strong></span>
                    <span>{guestDetails.full_address}</span>
                    <span>{guestDetails.city}, {guestDetails.state} {guestDetails.zip_code}</span>
                    <span>{guestDetails.phone_number}</span>
                  </span>
                </div>
                <button className="text-link checkout-manage-address" type="button" onClick={() => { setAddressId(''); setQuote(null); setQuoteError('') }}>Edit delivery details</button>
              </>
            ) : isGuestCheckout ? (
              <form className="address-form checkout-guest-address" onSubmit={saveGuestAddress}>
                <label className="field">
                  <span>Full name</span>
                  <span className="field__input"><input required maxLength="120" autoComplete="name" value={guestDetails.full_name} onChange={(event) => setGuestDetails((current) => ({ ...current, full_name: event.target.value }))} placeholder="Your name" /></span>
                </label>
                <div className="address-form__row">
                  <label className="field"><span>Phone number</span><span className="field__input"><input required type="tel" maxLength="20" autoComplete="tel" value={guestDetails.phone_number} onChange={(event) => setGuestDetails((current) => ({ ...current, phone_number: event.target.value }))} placeholder="+880 1XXXXXXXXX" /></span></label>
                  <label className="field"><span>City</span><span className="field__input"><input required maxLength="120" autoComplete="address-level2" value={guestDetails.city} onChange={(event) => setGuestDetails((current) => ({ ...current, city: event.target.value }))} placeholder="Dhaka" /></span></label>
                </div>
                <label className="field">
                  <span>Full address</span>
                  <span className="field__input field__input--textarea"><textarea required maxLength="500" rows="3" autoComplete="street-address" value={guestDetails.full_address} onChange={(event) => setGuestDetails((current) => ({ ...current, full_address: event.target.value }))} placeholder="House, road, area — the details your delivery needs" /></span>
                </label>
                <div className="address-form__row">
                  <label className="field"><span>State / district</span><span className="field__input"><input required maxLength="120" autoComplete="address-level1" value={guestDetails.state} onChange={(event) => setGuestDetails((current) => ({ ...current, state: event.target.value }))} placeholder="District" /></span></label>
                  <label className="field"><span>Postal code <small>Optional</small></span><span className="field__input"><input maxLength="20" autoComplete="postal-code" value={guestDetails.zip_code} onChange={(event) => setGuestDetails((current) => ({ ...current, zip_code: event.target.value }))} placeholder="Postal code" /></span></label>
                </div>
                <button className="button button--outline" type="submit" disabled={savingGuestAddress}>
                  {savingGuestAddress ? 'Saving delivery details…' : 'Continue with this address'}
                </button>
              </form>
            ) : (
              <>
                <AddressSelect addresses={currentAddresses} value={addressId} onChange={(nextAddressId) => { setQuote(null); setQuoteError(''); setAddressId(nextAddressId) }} />
                <Link className="text-link checkout-manage-address" to="/account/addresses">Add or manage addresses <ArrowRight size={14} /></Link>
              </>
            )}
            {quote && <p className="checkout-delivery-charge">Delivery to this address <strong>{formatCurrency(quote.delivery_charge)}</strong>{quote.delivery_area === 'dhaka' ? ' · Dhaka' : quote.delivery_area === 'outside_dhaka' ? ' · Outside Dhaka' : ''}</p>}
          </section>
          <form id="checkout-payment-form" onSubmit={submitOrder}>
            <section className="checkout-card">
              <div className="checkout-card__heading"><span className="checkout-step">02</span><div><span className="eyebrow">Pay your way</span><h2>Payment details</h2></div></div>
              <PaymentMethod
                method={paymentMethod}
                onMethodChange={(method) => {
                  setPaymentMethod(method)
                  setPaymentAccountReference('')
                  setTransactionNumber('')
                }}
                paymentAccountReference={paymentAccountReference}
                onPaymentAccountReferenceChange={setPaymentAccountReference}
                transactionNumber={transactionNumber}
                onTransactionChange={setTransactionNumber}
              />
            </section>
          </form>
        </div>
        <aside className="checkout-summary">
          <span className="eyebrow">Just one last look</span>
          <h2>Your order</h2>
          <OrderReview quote={quoteForDisplay} deliveryPending={deliveryPending} />
          <button className="button button--dark button--full checkout-submit" type="submit" form="checkout-payment-form" disabled={placing || savingGuestAddress || !user || !addressId || !paymentAccountReference.trim() || !transactionNumber.trim() || !quote || !cartReady}>
            {placing ? 'Placing your order…' : 'Place my order'} {!placing && <ArrowRight size={16} />}
          </button>
          <p className="checkout-secure"><ShieldCheck size={15} /> Your payment reference is recorded securely with your order.</p>
          <p className="checkout-total-note">
            {quote
              ? `Order total · ${formatCurrency(quote.total)}`
              : guestPricePreview
                ? `Items total before delivery · ${formatCurrency(guestPricePreview.total)}`
                : 'Order total · Calculating…'}
          </p>
        </aside>
      </div>
    </section>
  )
}