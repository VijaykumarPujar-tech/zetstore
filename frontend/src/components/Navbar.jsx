import { Link, useNavigate } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import Brand from './Brand';

export default function Navbar() {
  const { cart, refreshCart, showToast } = useCart();
  const { user, loading, signOut } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    let signOutError;
    try {
      await signOut();
    } catch (error) {
      signOutError = error;
    }
    await refreshCart();
    navigate('/');
    if (signOutError) {
      showToast('Signed out on this device, but the server session could not be revoked.', 'error');
    }
  };

  return (
    <header className="navbar">
      <div className="container nav-inner">
        <Brand />
        <nav className="nav-links">
          <Link to="/" className="nav-link">
            Products
          </Link>
          <a href="/#about" className="nav-link nav-about-link">
            About
          </a>
          {!loading && (user ? (
            <>
              <Link to="/account" className="nav-link">
                My Account
              </Link>
              <span className="nav-greeting">Hi, {user.fullName.split(' ')[0]}</span>
              <button type="button" className="nav-link nav-button" onClick={handleSignOut}>
                Sign out
              </button>
            </>
          ) : (
            <Link to="/login" className="nav-link">
              Sign in
            </Link>
          ))}
          <Link to="/cart" className="btn-cart">
            Cart
            <span className="cart-badge">{cart.totalItems}</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}
