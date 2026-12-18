import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { formatCurrency } from '../utils/currency';
import ProductImage from './ProductImage';

export default function ProductCard({ product }) {
  const { addItem, showToast } = useCart();
  const [adding, setAdding] = useState(false);

  const handleAdd = async (e) => {
    e.preventDefault();
    setAdding(true);
    try {
      await addItem(product.id, 1);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setAdding(false);
    }
  };

  return (
    <article className="product-card">
      <Link to={`/products/${product.id}`} className="product-img-wrap">
        <ProductImage src={product.image} alt={product.name} className="product-img" loading="lazy" />
        <span className="category-pill">{product.category}</span>
      </Link>
      <div className="product-body">
        <Link to={`/products/${product.id}`} className="product-title">
          {product.name}
        </Link>
        <p className="product-desc">{product.description}</p>
        <div className="product-footer">
          <div>
            <span className="product-price">{formatCurrency(product.price)}</span>
            {product.stock > 0 && product.stock <= 10 && (
              <span className="stock-note">Only {product.stock} left</span>
            )}
          </div>
          <button
            className="btn btn-primary btn-sm"
            onClick={handleAdd}
            disabled={adding || product.stock === 0}
          >
            {product.stock === 0 ? 'Out of Stock' : adding ? 'Adding...' : 'Add to Cart'}
          </button>
        </div>
      </div>
    </article>
  );
}
