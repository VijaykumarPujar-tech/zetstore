import { Link } from 'react-router-dom';
import Brand from './Brand';

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-main">
          <div className="footer-about">
            <Brand />
            <p>
              Tools and essentials for curious makers, careful repairs, and the next great idea.
            </p>
          </div>
          <nav className="footer-links" aria-label="Shop">
            <h2>Explore</h2>
            <Link to="/">Products</Link>
            <a href="/#about">About ZetStore</a>
          </nav>
          <nav className="footer-links" aria-label="Your account">
            <h2>Your account</h2>
            <Link to="/account">My account</Link>
            <Link to="/login">Sign in</Link>
            <Link to="/cart">Shopping cart</Link>
          </nav>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} ZetStore</span>
          <span>Thoughtful tools for every build.</span>
        </div>
      </div>
    </footer>
  );
}
