import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { formatCurrency } from '../utils/currency';

const INITIAL_FORM = {
  fullName: '',
  email: '',
  phone: '',
  address: '',
  city: '',
  state: '',
  postalCode: '',
  notes: '',
};

export default function CheckoutPage() {
  const { cart, refreshCart, showToast } = useCart();
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      setForm((current) => ({
        ...current,
        fullName: current.fullName || user.fullName,
        email: current.email || user.email,
        phone: current.phone || user.phone,
        address: current.address || user.address,
        city: current.city || user.city,
        state: current.state || user.state,
        postalCode: current.postalCode || user.postalCode,
      }));
    }
  }, [user]);

  if (authLoading) {
    return <div className="container page state-box">Checking your account...</div>;
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: { pathname: location.pathname } }} replace />;
  }

  if (cart.items.length === 0) {
    return (
      <section className="container page state-box">
        <h2>No items to checkout</h2>
        <Link to="/" className="btn btn-primary" style={{ marginTop: '1rem' }}>
          Browse Products
        </Link>
      </section>
    );
  }

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: null }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setErrors({});
    try {
      const order = await api.placeOrder(form);
      await refreshCart();
      navigate(`/order-summary/${order.orderId}`, { state: { order } });
    } catch (err) {
      if (err.details) {
        setErrors(err.details);
      }
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="container page">
      <Link to="/cart" className="back-link">
        &larr; Back to Cart
      </Link>
      <h1>Checkout</h1>
      <div className="cart-layout">
        <form className="checkout-form" onSubmit={handleSubmit} noValidate>
          <h3>Shipping Details</h3>
          <div className="form-grid">
            <div className="form-group full">
              <label htmlFor="fullName">Full Name *</label>
              <input
                id="fullName"
                name="fullName"
                value={form.fullName}
                onChange={handleChange}
                placeholder="e.g. Vijay Kumar"
              />
              {errors.fullName && <span className="field-error">{errors.fullName}</span>}
            </div>
            <div className="form-group">
              <label htmlFor="email">Email Address *</label>
              <input
                id="email"
                name="email"
                type="email"
                value={form.email}
                onChange={handleChange}
                placeholder="you@example.com"
              />
              {errors.email && <span className="field-error">{errors.email}</span>}
            </div>
            <div className="form-group">
              <label htmlFor="phone">Phone Number *</label>
              <input
                id="phone"
                name="phone"
                value={form.phone}
                onChange={handleChange}
                placeholder="+91 98765 43210"
              />
              {errors.phone && <span className="field-error">{errors.phone}</span>}
            </div>
            <div className="form-group full">
              <label htmlFor="address">Street Address *</label>
              <input
                id="address"
                name="address"
                value={form.address}
                onChange={handleChange}
                placeholder="123 Industrial Estate, Phase II"
              />
              {errors.address && <span className="field-error">{errors.address}</span>}
            </div>
            <div className="form-group">
              <label htmlFor="city">City *</label>
              <input id="city" name="city" value={form.city} onChange={handleChange} />
              {errors.city && <span className="field-error">{errors.city}</span>}
            </div>
            <div className="form-group">
              <label htmlFor="state">State *</label>
              <input id="state" name="state" value={form.state} onChange={handleChange} />
              {errors.state && <span className="field-error">{errors.state}</span>}
            </div>
            <div className="form-group">
              <label htmlFor="postalCode">Postal / ZIP Code *</label>
              <input
                id="postalCode"
                name="postalCode"
                value={form.postalCode}
                onChange={handleChange}
              />
              {errors.postalCode && <span className="field-error">{errors.postalCode}</span>}
            </div>
            <div className="form-group full">
              <label htmlFor="notes">Delivery Notes (Optional)</label>
              <textarea
                id="notes"
                name="notes"
                rows="3"
                value={form.notes}
                onChange={handleChange}
                placeholder="Gate instructions or preferred delivery window..."
              />
            </div>
          </div>

          <div className="notice-box">
            <strong>Note:</strong> Payment processing is out of scope for this demo. Clicking
            &ldquo;Place Order&rdquo; will confirm your order immediately.
          </div>

          <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
            {submitting ? 'Placing Order...' : `Place Order — ${formatCurrency(cart.total)}`}
          </button>
        </form>

        <aside className="summary-card">
          <h3>Your Order ({cart.totalItems} items)</h3>
          <div className="mini-items">
            {cart.items.map((item) => (
              <div key={item.productId} className="mini-item">
                <span>
                  {item.name} <strong>&times;{item.quantity}</strong>
                </span>
                <span>{formatCurrency(item.lineTotal)}</span>
              </div>
            ))}
          </div>
          <div className="summary-divider" />
          <div className="summary-row">
            <span>Subtotal</span>
            <span>{formatCurrency(cart.subtotal)}</span>
          </div>
          <div className="summary-row">
            <span>Tax (18% GST)</span>
            <span>{formatCurrency(cart.tax)}</span>
          </div>
          <div className="summary-row">
            <span>Shipping</span>
            <span>{cart.shipping === 0 ? 'FREE' : formatCurrency(cart.shipping)}</span>
          </div>
          <div className="summary-divider" />
          <div className="summary-row total-row">
            <span>Total</span>
            <span>{formatCurrency(cart.total)}</span>
          </div>
        </aside>
      </div>
    </section>
  );
}
