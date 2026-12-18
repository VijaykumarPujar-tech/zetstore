import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { formatCurrency } from '../utils/currency';

export default function OrderSummary() {
  const { orderId } = useParams();
  const location = useLocation();
  const [order, setOrder] = useState(location.state?.order || null);
  const [loading, setLoading] = useState(!order);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (order) return;
    api
      .getOrderById(orderId)
      .then((data) => setOrder(data))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [orderId, order]);

  if (loading) return <div className="container page state-box">Loading order summary...</div>;
  if (error || !order) {
    return (
      <div className="container page state-box error-box">
        <p>{error || 'Order not found.'}</p>
        <Link to="/" className="btn btn-primary" style={{ marginTop: '1rem' }}>
          Back to Store
        </Link>
      </div>
    );
  }

  return (
    <section className="container page narrow">
      <div className="order-confirm-card">
        <div className="check-circle">&#10003;</div>
        <h1>Order Confirmed!</h1>
        <p className="muted">
          Thank you, <strong>{order.customer.fullName}</strong>. Your order{' '}
          <strong>{order.orderId}</strong> has been placed successfully.
        </p>

        <div className="order-meta">
          <div>
            <span className="meta-label">Order ID</span>
            <span className="meta-value">{order.orderId}</span>
          </div>
          <div>
            <span className="meta-label">Status</span>
            <span className="status-pill">{order.status}</span>
          </div>
          <div>
            <span className="meta-label">Date</span>
            <span className="meta-value">
              {new Date(order.createdAt).toLocaleString()}
            </span>
          </div>
        </div>

        <div className="order-section">
          <h3>Shipping Address</h3>
          <p>{order.customer.fullName}</p>
          <p>{order.customer.address}</p>
          <p>
            {order.customer.city}, {order.customer.state} - {order.customer.postalCode}
          </p>
          <p className="muted">
            {order.customer.email} &bull; {order.customer.phone}
          </p>
        </div>

        <div className="order-section">
          <h3>Items Ordered</h3>
          {order.items.map((item) => (
            <div key={item.productId} className="summary-row">
              <span>
                {item.name} &times; {item.quantity}
              </span>
              <span>{formatCurrency(item.lineTotal)}</span>
            </div>
          ))}
          <div className="summary-divider" />
          <div className="summary-row">
            <span>Subtotal</span>
            <span>{formatCurrency(order.pricing.subtotal)}</span>
          </div>
          <div className="summary-row">
            <span>Tax (18% GST)</span>
            <span>{formatCurrency(order.pricing.tax)}</span>
          </div>
          <div className="summary-row">
            <span>Shipping</span>
            <span>
              {order.pricing.shipping === 0
                ? 'FREE'
                : formatCurrency(order.pricing.shipping)}
            </span>
          </div>
          <div className="summary-row total-row">
            <span>Total</span>
            <span>{formatCurrency(order.pricing.total)}</span>
          </div>
        </div>

        <Link to="/" className="btn btn-primary btn-block" style={{ marginTop: '1.5rem' }}>
          Continue Shopping
        </Link>
      </div>
    </section>
  );
}
