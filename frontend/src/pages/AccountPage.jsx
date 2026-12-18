import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { formatCurrency } from '../utils/currency';

const EMPTY_PROFILE = {
  fullName: '',
  phone: '',
  address: '',
  city: '',
  state: '',
  postalCode: '',
};

function getProfileForm(user) {
  return {
    fullName: user.fullName || '',
    phone: user.phone || '',
    address: user.address || '',
    city: user.city || '',
    state: user.state || '',
    postalCode: user.postalCode || '',
  };
}

function formatDate(value) {
  return new Date(value).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function AccountPage() {
  const { user, loading: authLoading, updateProfile } = useAuth();
  const { showToast } = useCart();
  const [form, setForm] = useState(user ? getProfileForm(user) : EMPTY_PROFILE);
  const [errors, setErrors] = useState({});
  const [profileLoading, setProfileLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [orders, setOrders] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [currentTime, setCurrentTime] = useState(Date.now());
  const [historyError, setHistoryError] = useState('');
  const [hasMore, setHasMore] = useState(false);

  useEffect(() => {
    let active = true;
    api.getProfile()
      .then(({ user: profile }) => {
        if (active) setForm(getProfileForm(profile));
      })
      .catch((error) => {
        if (active) setProfileError(error.message);
      })
      .finally(() => {
        if (active) setProfileLoading(false);
      });

    api.getPurchaseHistory()
      .then((result) => {
        if (!active) return;
        setOrders(result.orders);
        setHasMore(result.hasMore);
      })
      .catch((error) => {
        if (active) setHistoryError(error.message);
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setCurrentTime(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  if (authLoading) {
    return <div className="container page state-box">Loading your account...</div>;
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: { pathname: '/account' } }} replace />;
  }

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: null }));
  };

  const handleProfileSave = async (event) => {
    event.preventDefault();
    setSavingProfile(true);
    setErrors({});
    setProfileError('');
    try {
      const savedUser = await updateProfile(form);
      setForm(getProfileForm(savedUser));
      showToast('Profile saved successfully.');
    } catch (error) {
      setProfileError(error.message);
      setErrors(error.details || {});
    } finally {
      setSavingProfile(false);
    }
  };

  const loadMoreOrders = async () => {
    setLoadingMore(true);
    setHistoryError('');
    try {
      const result = await api.getPurchaseHistory(orders.length);
      setOrders((current) => [...current, ...result.orders]);
      setHasMore(result.hasMore);
    } catch (error) {
      setHistoryError(error.message);
    } finally {
      setLoadingMore(false);
    }
  };

  const retryHistory = async () => {
    setHistoryLoading(true);
    setHistoryError('');
    try {
      const result = await api.getPurchaseHistory();
      setOrders(result.orders);
      setHasMore(result.hasMore);
    } catch (error) {
      setHistoryError(error.message);
    } finally {
      setHistoryLoading(false);
    }
  };

  const deleteOrder = async (order) => {
    const confirmed = window.confirm(
      `Delete order ${order.orderId} and its receipt from your purchase history? This cannot be undone.`
    );
    if (!confirmed) return;

    setUpdatingOrderId(order.orderId);
    try {
      await api.deletePurchase(order.orderId);
      setOrders((current) => current.filter((item) => item.orderId !== order.orderId));
      showToast('Order deleted from purchase history.');
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const cancelOrder = async (order) => {
    const confirmed = window.confirm(
      `Cancel order ${order.orderId}? Its items will be returned to stock.`
    );
    if (!confirmed) return;

    setUpdatingOrderId(order.orderId);
    try {
      const result = await api.cancelPurchase(order.orderId);
      setOrders((current) => current.map((item) => (
        item.orderId === order.orderId
          ? { ...item, status: result.orderStatus, cancellableUntil: null }
          : item
      )));
      showToast(result.message);
    } catch (error) {
      setCurrentTime(Date.now());
      if (error.status === 409) await retryHistory();
      showToast(error.message, 'error');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  return (
    <section className="container page account-page">
      <header className="account-heading">
        <div>
          <span className="hero-eyebrow">CUSTOMER ACCOUNT</span>
          <h1>My account</h1>
          <p className="muted">Manage your details and keep track of your ZetStore purchases.</p>
        </div>
        <span className="account-avatar" aria-hidden="true">
          {user.fullName.charAt(0).toUpperCase()}
        </span>
      </header>

      <div className="account-grid">
        <section className="account-card">
          <div className="account-section-heading">
            <div>
              <h2>Personal details</h2>
              <p className="muted">Your saved contact and delivery information.</p>
            </div>
          </div>

          {profileLoading ? (
            <div className="account-loading">Loading profile...</div>
          ) : (
            <form className="account-form" onSubmit={handleProfileSave}>
              {profileError && <p className="auth-error" role="alert">{profileError}</p>}
              <div className="form-group">
                <label htmlFor="account-fullName">Full name</label>
                <input
                  id="account-fullName"
                  name="fullName"
                  value={form.fullName}
                  onChange={handleChange}
                  autoComplete="name"
                  maxLength={100}
                  required
                />
                {errors.fullName && <span className="field-error">{errors.fullName}</span>}
              </div>

              <div className="form-group">
                <label htmlFor="account-email">Sign-in email</label>
                <input id="account-email" value={user.email} readOnly disabled />
                <span className="field-hint">Your sign-in email cannot be changed here.</span>
              </div>

              <div className="form-group">
                <label htmlFor="account-phone">Phone number</label>
                <input
                  id="account-phone"
                  name="phone"
                  type="tel"
                  value={form.phone}
                  onChange={handleChange}
                  autoComplete="tel"
                  placeholder="+91 98765 43210"
                />
                {errors.phone && <span className="field-error">{errors.phone}</span>}
              </div>

              <div className="form-group">
                <label htmlFor="account-address">Street address</label>
                <textarea
                  id="account-address"
                  name="address"
                  value={form.address}
                  onChange={handleChange}
                  autoComplete="street-address"
                  rows="2"
                  maxLength={250}
                  placeholder="House number, street, area"
                />
                {errors.address && <span className="field-error">{errors.address}</span>}
              </div>

              <div className="account-address-grid">
                <div className="form-group">
                  <label htmlFor="account-city">City</label>
                  <input
                    id="account-city"
                    name="city"
                    value={form.city}
                    onChange={handleChange}
                    autoComplete="address-level2"
                  />
                  {errors.city && <span className="field-error">{errors.city}</span>}
                </div>
                <div className="form-group">
                  <label htmlFor="account-state">State</label>
                  <input
                    id="account-state"
                    name="state"
                    value={form.state}
                    onChange={handleChange}
                    autoComplete="address-level1"
                  />
                  {errors.state && <span className="field-error">{errors.state}</span>}
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="account-postalCode">Postal code</label>
                <input
                  id="account-postalCode"
                  name="postalCode"
                  value={form.postalCode}
                  onChange={handleChange}
                  autoComplete="postal-code"
                  maxLength={10}
                />
                {errors.postalCode && <span className="field-error">{errors.postalCode}</span>}
              </div>

              <button className="btn btn-primary btn-block" disabled={savingProfile}>
                {savingProfile ? 'Saving...' : 'Save profile'}
              </button>
            </form>
          )}

          {user.createdAt && (
            <p className="account-since">Customer since {formatDate(user.createdAt)}</p>
          )}
        </section>

        <section className="account-card purchase-history">
          <div className="account-section-heading">
            <div>
              <h2>Purchase history</h2>
              <p className="muted">Orders placed while signed in to this account.</p>
            </div>
            {!historyLoading && (
              <span className="order-count">{orders.length} shown</span>
            )}
          </div>

          {historyLoading && <div className="account-loading">Loading your purchases...</div>}
          {!historyLoading && historyError && orders.length === 0 && (
            <div className="state-box error-box account-history-error" role="alert">
              <p>{historyError}</p>
              <button className="btn btn-secondary btn-sm" onClick={retryHistory}>
                Try again
              </button>
            </div>
          )}
          {!historyLoading && !historyError && orders.length === 0 && (
            <div className="account-empty-state">
              <span className="empty-order-icon" aria-hidden="true">▤</span>
              <h3>No purchases yet</h3>
              <p>Your orders will appear here after you complete checkout.</p>
              <Link to="/" className="btn btn-primary btn-sm">Explore products</Link>
            </div>
          )}

          {!historyLoading && orders.length > 0 && (
            <div className="purchase-list">
              {orders.map((order) => (
                <article className="purchase-card" key={order.orderId}>
                  <div className="purchase-card-top">
                    <div>
                      <span className="meta-label">ORDER PLACED</span>
                      <span className="purchase-date">{formatDate(order.createdAt)}</span>
                    </div>
                    <div>
                      <span className="meta-label">ORDER TOTAL</span>
                      <strong>{formatCurrency(order.pricing.total)}</strong>
                    </div>
                    <div className="purchase-order-id">
                      <span className="meta-label">ORDER ID</span>
                      <strong>{order.orderId}</strong>
                    </div>
                  </div>

                  <div className="purchase-card-body">
                    <div className="purchase-status-line">
                      <span className={`status-pill ${order.status === 'CANCELLED' ? 'status-pill-cancelled' : ''}`}>
                        {order.status}
                      </span>
                      <span className="muted">
                        {order.items.length} {order.items.length === 1 ? 'item' : 'items'}
                      </span>
                      <Link to={`/order-summary/${order.orderId}`}>View receipt</Link>
                      {order.cancellableUntil && currentTime < Date.parse(order.cancellableUntil) && (
                        <button
                          type="button"
                          className="btn btn-cancel btn-sm"
                          onClick={() => cancelOrder(order)}
                          disabled={updatingOrderId !== null}
                          aria-label={`Cancel order ${order.orderId}`}
                          title="Available within one hour of placement"
                        >
                          {updatingOrderId === order.orderId ? 'Cancelling...' : 'Cancel order'}
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => deleteOrder(order)}
                        disabled={updatingOrderId !== null}
                        aria-label={`Delete order ${order.orderId}`}
                      >
                        {updatingOrderId === order.orderId ? 'Updating...' : 'Delete'}
                      </button>
                    </div>
                    <ul className="purchase-items">
                      {order.items.map((item, index) => (
                        <li key={`${order.orderId}-${item.productId}-${index}`}>
                          <span>{item.name} <strong>× {item.quantity}</strong></span>
                          <span>{formatCurrency(item.lineTotal)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </article>
              ))}

              {historyError && (
                <div className="history-load-error" role="alert">
                  <p>{historyError}</p>
                  <button className="btn btn-secondary btn-sm" onClick={loadMoreOrders}>
                    Try loading again
                  </button>
                </div>
              )}
              {hasMore && (
                <button
                  className="btn btn-secondary btn-block load-more-orders"
                  onClick={loadMoreOrders}
                  disabled={loadingMore}
                >
                  {loadingMore ? 'Loading...' : 'Load older purchases'}
                </button>
              )}
            </div>
          )}
        </section>
      </div>
    </section>
  );
}
