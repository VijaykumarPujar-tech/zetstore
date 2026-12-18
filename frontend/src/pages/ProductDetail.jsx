import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { useCart } from '../context/CartContext';
import { formatCurrency } from '../utils/currency';
import ProductImage from '../components/ProductImage';

export default function ProductDetail() {
  const { id } = useParams();
  const { addItem, showToast } = useCart();
  const [product, setProduct] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [adding, setAdding] = useState(false);
  const [activeTab, setActiveTab] = useState('description');

  useEffect(() => {
    setLoading(true);
    api
      .getProductById(id)
      .then((data) => {
        setProduct(data);
        setError(null);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  const handleAdd = async () => {
    setAdding(true);
    try {
      await addItem(product.id, quantity);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setAdding(false);
    }
  };

  if (loading) return <div className="container page state-box">Loading product...</div>;
  if (error || !product) {
    return (
      <div className="container page state-box error-box">
        <p>{error || 'Product not found.'}</p>
        <Link to="/" className="btn btn-secondary" style={{ marginTop: '1rem' }}>
          Back to Catalog
        </Link>
      </div>
    );
  }

  return (
    <section className="container page">
      <nav className="product-breadcrumb" aria-label="Breadcrumb">
        <Link to="/">Home</Link>
        <span aria-hidden="true">›</span>
        <Link to="/">{product.category}</Link>
        <span aria-hidden="true">›</span>
        <span>{product.name}</span>
      </nav>

      <div className="marketplace-product">
        <div className="marketplace-gallery">
          <div className="marketplace-image-frame">
            <ProductImage src={product.image} alt={product.name} className="marketplace-image" />
          </div>
          <div className="detail-image-caption">Product image</div>
        </div>

        <div className="marketplace-info">
          <span className="category-badge">{product.category}</span>
          <h1>{product.name}</h1>
          <div className="detail-stock-row">
            <span className={`stock-indicator ${product.stock > 0 ? 'available' : 'unavailable'}`}>
              {product.stock > 0 ? 'In stock' : 'Currently unavailable'}
            </span>
            {product.stock > 0 && <span>{product.stock} available</span>}
          </div>

          <div className="marketplace-price-card">
            <span className="detail-price">{formatCurrency(product.price)}</span>
            <span className="tax-note">18% GST calculated in your order total</span>
          </div>

          <div className="detail-delivery-card">
            <span className="delivery-icon" aria-hidden="true">↗</span>
            <div>
              <strong>Delivery &amp; shipping</strong>
              <p>Free shipping on orders over ₹2,500. Orders below that have a flat ₹99 shipping fee.</p>
            </div>
          </div>

          <div className="detail-highlights">
            <h2>Product highlights</h2>
            <ul>
              {Object.entries(product.specs).slice(0, 4).map(([key, value]) => (
                <li key={key}><strong>{key}:</strong> {value}</li>
              ))}
            </ul>
          </div>

          <div className="detail-actions marketplace-actions">
            <div className="qty-control" aria-label="Choose quantity">
              <button
                type="button"
                onClick={() => setQuantity((current) => Math.max(1, current - 1))}
                disabled={quantity <= 1}
                aria-label="Decrease quantity"
              >
                −
              </button>
              <span aria-live="polite">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((current) => Math.min(product.stock, current + 1))}
                disabled={quantity >= product.stock}
                aria-label="Increase quantity"
              >
                +
              </button>
            </div>
            <button
              className="btn btn-primary detail-add-button"
              onClick={handleAdd}
              disabled={adding || product.stock === 0}
            >
              {product.stock === 0
                ? 'Out of Stock'
                : adding
                  ? 'Adding to Cart...'
                  : `Add to Cart · ${formatCurrency(product.price * quantity)}`}
            </button>
          </div>
          <p className="seller-note">Sold by <strong>ZetStore</strong></p>
        </div>
      </div>

      <section className="product-information">
        <div className="product-information-heading">
          <h2>Product information</h2>
          <span>{product.name}</span>
        </div>
        <div className="product-tabs" role="tablist" aria-label="Product information">
          <button
            id="description-tab"
            className={activeTab === 'description' ? 'active' : ''}
            role="tab"
            aria-selected={activeTab === 'description'}
            aria-controls="description-panel"
            onClick={() => setActiveTab('description')}
          >
            Description
          </button>
          <button
            id="specifications-tab"
            className={activeTab === 'specifications' ? 'active' : ''}
            role="tab"
            aria-selected={activeTab === 'specifications'}
            aria-controls="specifications-panel"
            onClick={() => setActiveTab('specifications')}
          >
            Specifications
          </button>
        </div>
        {activeTab === 'description' ? (
          <div id="description-panel" className="product-tab-panel" role="tabpanel" aria-labelledby="description-tab">
            <h3>About this product</h3>
            <p>{product.description}</p>
          </div>
        ) : (
          <div id="specifications-panel" className="product-tab-panel" role="tabpanel" aria-labelledby="specifications-tab">
            <dl className="specs-grid">
              {Object.entries(product.specs).map(([key, value]) => (
                <div key={key} className="spec-row">
                  <dt>{key}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </section>
    </section>
  );
}
