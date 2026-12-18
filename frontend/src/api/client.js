const API_BASE = import.meta.env.VITE_API_URL || '';
const AUTH_TOKEN_KEY = 'zetstore_auth_token';

function getSessionId() {
  let id = localStorage.getItem('zetstore_session_id');
  if (!id) {
    const uuid = window.crypto.randomUUID
      ? window.crypto.randomUUID()
      : Array.from(window.crypto.getRandomValues(new Uint8Array(16)), (byte) =>
          byte.toString(16).padStart(2, '0')
        ).join('');
    id = `sess_${uuid}`;
    localStorage.setItem('zetstore_session_id', id);
  }
  return id;
}

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'x-session-id': getSessionId(),
      ...(localStorage.getItem(AUTH_TOKEN_KEY)
        ? { Authorization: `Bearer ${localStorage.getItem(AUTH_TOKEN_KEY)}` }
        : {}),
      ...(options.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Something went wrong');
    err.details = data.details || null;
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  register: (payload) =>
    request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload) =>
    request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getCurrentUser: () => request('/api/auth/me'),
  logout: () =>
    request('/api/auth/logout', {
      method: 'POST',
    }),
  getProfile: () => request('/api/account/profile'),
  updateProfile: (payload) =>
    request('/api/account/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  getPurchaseHistory: (offset = 0) =>
    request(`/api/account/orders?${new URLSearchParams({ offset })}`),
  cancelPurchase: (orderId) =>
    request(`/api/account/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: 'POST',
    }),
  deletePurchase: (orderId) =>
    request(`/api/account/orders/${encodeURIComponent(orderId)}`, {
      method: 'DELETE',
    }),
  getProducts: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/products${qs ? `?${qs}` : ''}`);
  },
  getProductById: (id) => request(`/api/products/${id}`),
  getCart: () => request('/api/cart'),
  addToCart: (productId, quantity = 1) =>
    request('/api/cart/items', {
      method: 'POST',
      body: JSON.stringify({ productId, quantity }),
    }),
  updateCartItem: (productId, quantity) =>
    request(`/api/cart/items/${productId}`, {
      method: 'PATCH',
      body: JSON.stringify({ quantity }),
    }),
  removeCartItem: (productId) =>
    request(`/api/cart/items/${productId}`, { method: 'DELETE' }),
  placeOrder: (payload) =>
    request('/api/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getOrderById: (orderId) => request(`/api/orders/${orderId}`),
};

export function saveAuthToken(token) {
  localStorage.setItem(AUTH_TOKEN_KEY, token);
}

export function clearAuthToken() {
  localStorage.removeItem(AUTH_TOKEN_KEY);
}
