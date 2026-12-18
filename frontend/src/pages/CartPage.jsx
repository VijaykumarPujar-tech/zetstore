import { Link, useNavigate } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { formatCurrency } from '../utils/currency';
import ProductImage from '../components/ProductImage';

export default function CartPage() {
  const { cart, loading, updateQuantity, removeItem, showToast } = useCart();
  const navigate = useNavigate();

  const handleQtyChange = async (productId, nextQty) => {
    try {
      await updateQuantity(productId, nextQty);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  if (loading) return <div className="container page state-box">Loading cart...</div>;

  if (cart.items.length === 0) {
    return (
      <section className="container page state-box">
        <h2>Your cart is empty</h2>
        <p className="muted" style={{ margin: '0.5rem 0 1.25rem' }}>
          Explore our catalog to add precision tools and components.
        </p>
        <Link to="/" className="btn btn-primary">
          Browse Products
        </Link>
      </section>
    );
  }

  return (
    <section className="container page">
      <h1>Shopping Cart ({cart.totalItems} items)</h1>
      <div className="cart-layout">
        <div className="cart-items">
          {cart.items.map((item) => (
            <div key={item.productId} className="cart-item">
              <ProductImage src={item.image} alt={item.name} className="cart-item-img" loading="lazy" />
              <div className="cart-item-info">
                <Link to={`/products/${item.productId}`} className="cart-item-title">
                  {item.name}
                </Link>
                <p className="muted">{formatCurrency(item.price)} each</p>
                <button
                  className="btn-link danger"
                  onClick={() => removeItem(item.productId)}
                >
                  Remove
                </button>
              </div>
              <div className="qty-control">
                <button
                  onClick={() => handleQtyChange(item.productId, item.quantity - 1)}
                  aria-label="Decrease quantity"
                >
                  -
                </button>
                <span>{item.quantity}</span>
                <button
                  onClick={() => handleQtyChange(item.productId, item.quantity + 1)}
                  aria-label="Increase quantity"
                  disabled={item.quantity >= item.stock}
                >
                  +
                </button>
              </div>
              <div className="cart-item-total">{formatCurrency(item.lineTotal)}</div>
            </div>
          ))}
        </div>

        <aside className="summary-card">
          <h3>Order Summary</h3>
          <div className="summary-row">
            <span>Subtotal</span>
            <span>{formatCurrency(cart.subtotal)}</span>
          </div>
          <div className="summary-row">
            <span>Estimated Tax (18% GST)</span>
            <span>{formatCurrency(cart.tax)}</span>
          </div>
          <div className="summary-row">
            <span>Shipping</span>
            <span>{cart.shipping === 0 ? 'FREE' : formatCurrency(cart.shipping)}</span>
          </div>
          {cart.shipping > 0 && (
            <>
              <div
                className="shipping-progress"
                role="progressbar"
                aria-label="Progress towards free shipping"
                aria-valuemin="0"
                aria-valuemax={cart.freeShippingThreshold}
                aria-valuenow={Math.min(cart.subtotal, cart.freeShippingThreshold)}
              >
                <span
                  style={{
                    width: `${Math.min(
                      (cart.subtotal / cart.freeShippingThreshold) * 100,
                      100
                    )}%`,
                  }}
                />
              </div>
              <p className="shipping-hint">
                Add {formatCurrency(cart.freeShippingThreshold - cart.subtotal)} more for free shipping.
              </p>
            </>
          )}
          <div className="summary-divider" />
          <div className="summary-row total-row">
            <span>Total</span>
            <span>{formatCurrency(cart.total)}</span>
          </div>
          <button
            className="btn btn-primary btn-block"
            onClick={() => navigate('/checkout')}
          >
            Proceed to Checkout
          </button>
          <Link to="/" className="btn btn-secondary btn-block" style={{ marginTop: '0.6rem' }}>
            Continue Shopping
          </Link>
        </aside>
      </div>
    </section>
  );
}
