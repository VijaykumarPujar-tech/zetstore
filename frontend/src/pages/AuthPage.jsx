import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';

export default function AuthPage() {
  const location = useLocation();
  const isRegister = location.pathname === '/register';
  const navigate = useNavigate();
  const { user, loading, signIn, register } = useAuth();
  const { refreshCart } = useCart();
  const [form, setForm] = useState({ fullName: '', email: '', password: '', confirmPassword: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) navigate(location.state?.from?.pathname || '/', { replace: true });
  }, [location.state, navigate, user]);

  if (loading) {
    return <div className="container page state-box">Checking your account...</div>;
  }

  if (user) return null;

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: null }));
    setError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrors({});
    setError('');
    if (isRegister && form.password !== form.confirmPassword) {
      setErrors({ confirmPassword: 'Passwords do not match.' });
      return;
    }

    setSubmitting(true);
    try {
      if (isRegister) {
        await register({
          fullName: form.fullName,
          email: form.email,
          password: form.password,
        });
      } else {
        await signIn({ email: form.email, password: form.password });
      }
      await refreshCart();
      navigate(location.state?.from?.pathname || '/', { replace: true });
    } catch (requestError) {
      setError(requestError.message);
      setErrors(requestError.details || {});
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="container page auth-page">
      <div className="auth-card">
        <div className="auth-intro">
          <span className="hero-eyebrow">YOUR WORKSHOP, YOUR ACCOUNT</span>
          <h1>{isRegister ? 'Create your account' : 'Welcome back'}</h1>
          <p>
            {isRegister
              ? 'Save your cart and make checkout simple.'
              : 'Sign in to pick up where you left off.'}
          </p>
          <div className="auth-benefit">
            <span aria-hidden="true">✓</span>
            Your guest cart will be saved to your account when you sign in.
          </div>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          <h2>{isRegister ? 'Sign up' : 'Sign in'}</h2>
          {error && <div className="auth-error" role="alert">{error}</div>}

          {isRegister && (
            <div className="form-group">
              <label htmlFor="fullName">Full name</label>
              <input
                autoComplete="name"
                id="fullName"
                name="fullName"
                value={form.fullName}
                onChange={handleChange}
                required
                maxLength={100}
              />
              {errors.fullName && <span className="field-error">{errors.fullName}</span>}
            </div>
          )}

          <div className="form-group">
            <label htmlFor="email">Email address</label>
            <input
              autoComplete="email"
              id="email"
              name="email"
              type="email"
              value={form.email}
              onChange={handleChange}
              required
            />
            {errors.email && <span className="field-error">{errors.email}</span>}
          </div>

          <div className="form-group">
            <label htmlFor="password">Password</label>
            <input
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              id="password"
              name="password"
              type="password"
              value={form.password}
              onChange={handleChange}
              required
              minLength={8}
              maxLength={128}
            />
            {isRegister && <span className="field-hint">Use at least 8 characters.</span>}
            {errors.password && <span className="field-error">{errors.password}</span>}
          </div>

          {isRegister && (
            <div className="form-group">
              <label htmlFor="confirmPassword">Confirm password</label>
              <input
                autoComplete="new-password"
                id="confirmPassword"
                name="confirmPassword"
                type="password"
                value={form.confirmPassword}
                onChange={handleChange}
                required
                minLength={8}
                maxLength={128}
              />
              {errors.confirmPassword && (
                <span className="field-error">{errors.confirmPassword}</span>
              )}
            </div>
          )}

          <button className="btn btn-primary btn-block auth-submit" disabled={submitting}>
            {submitting
              ? 'Please wait...'
              : isRegister
                ? 'Create account'
                : 'Sign in'}
          </button>
          <p className="auth-switch">
            {isRegister ? 'Already have an account?' : 'New to ZetStore?'}{' '}
            <Link
              to={isRegister ? '/login' : '/register'}
              state={location.state}
            >
              {isRegister ? 'Sign in' : 'Create an account'}
            </Link>
          </p>
        </form>
      </div>
    </section>
  );
}
