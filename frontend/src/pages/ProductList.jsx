import { useEffect, useState } from 'react';
import { api } from '../api/client';
import ProductCard from '../components/ProductCard';

export default function ProductList() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState(['All']);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('featured');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getProducts({ category: selectedCategory, search })
      .then((data) => {
        if (!active) return;
        setProducts(data.products);
        setCategories(data.categories);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedCategory, search]);

  const visibleProducts = products
    .filter((product) => !inStockOnly || product.stock > 0)
    .sort((a, b) => {
      if (sortBy === 'price-low') return a.price - b.price;
      if (sortBy === 'price-high') return b.price - a.price;
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      return a.id.localeCompare(b.id);
    });

  return (
    <section className="container page">
      <div className="catalog-hero">
        <div className="hero-copy">
          <span className="hero-eyebrow">BUILT FOR THE WORKSHOP</span>
          <h1>Tools for every good idea.</h1>
          <p>Precision instruments, electronics and essentials for your next build.</p>
          <a className="btn btn-hero" href="#catalog">Explore the collection <span aria-hidden="true">↓</span></a>
        </div>
        <div className="hero-highlights" aria-label="Store benefits">
          <div><strong>12+</strong><span>Workshop essentials</span></div>
          <div><strong>18%</strong><span>GST calculated at checkout</span></div>
          <div><strong>₹2,500</strong><span>Free shipping from</span></div>
        </div>
      </div>

      <div className="catalog-heading" id="catalog">
        <div>
          <h2>Shop the collection</h2>
          <p className="muted">Reliable essentials for your next build.</p>
        </div>
        <p className="catalog-count muted" aria-live="polite">
          {loading ? 'Finding products...' : `${visibleProducts.length} ${visibleProducts.length === 1 ? 'product' : 'products'}`}
        </p>
      </div>

      <div className="catalog-toolbar">
        <label className="search-wrap">
          <span className="sr-only">Search products</span>
          <input
            type="search"
            className="search-input"
            placeholder="Search products..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <label className="catalog-select">
          <span className="sr-only">Filter by category</span>
          <select value={selectedCategory} onChange={(event) => setSelectedCategory(event.target.value)}>
            {categories.map((category) => <option key={category} value={category}>{category === 'All' ? 'All categories' : category}</option>)}
          </select>
        </label>
        <label className="catalog-select">
          <span className="sr-only">Sort products</span>
          <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
            <option value="featured">Featured</option>
            <option value="price-low">Price: low to high</option>
            <option value="price-high">Price: high to low</option>
            <option value="name">Name</option>
          </select>
        </label>
        <label className="stock-filter">
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(event) => setInStockOnly(event.target.checked)}
          />
          <span>In stock</span>
        </label>
      </div>

      {loading && <div className="state-box">Loading products...</div>}
      {error && <div className="state-box error-box">{error}</div>}
      {!loading && !error && visibleProducts.length === 0 && (
        <div className="state-box">No products matched your search.</div>
      )}

      {!loading && !error && visibleProducts.length > 0 && (
        <div className="product-grid">
          {visibleProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}

      <section className="about-section" id="about" aria-labelledby="about-title">
        <div className="about-intro">
          <span className="about-eyebrow">ABOUT ZETSTORE</span>
          <h2 id="about-title">Good work starts with the right tools.</h2>
          <p>
            ZetStore brings together practical workshop tools, electronics, and everyday
            essentials to help turn your next idea into something real.
          </p>
        </div>
        <div className="about-values">
          <article className="about-value">
            <span className="about-value-number">01</span>
            <h3>Choose with confidence</h3>
            <p>Explore product details, specifications, and stock information before you buy.</p>
          </article>
          <article className="about-value">
            <span className="about-value-number">02</span>
            <h3>Find your next essential</h3>
            <p>Browse a considered collection made for building, fixing, and learning.</p>
          </article>
          <article className="about-value">
            <span className="about-value-number">03</span>
            <h3>Keep it all in one place</h3>
            <p>Save your details and revisit your orders through your customer account.</p>
          </article>
        </div>
      </section>
    </section>
  );
}
