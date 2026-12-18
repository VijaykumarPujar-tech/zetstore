import { Link } from 'react-router-dom';

export default function Brand() {
  return (
    <Link to="/" className="brand">
      <svg className="brand-mark" viewBox="0 0 40 40" aria-hidden="true">
        <rect x="2" y="2" width="36" height="36" rx="12" fill="#38b89a" />
        <path d="M11 12h18l-2.2 4.2h-9.7l7.2 6.1-1.8 5.7H11l1.8-4.2h8.1l-7.5-6.1z" fill="#fff" />
        <circle cx="29" cy="10" r="2" fill="#f3b35b" />
      </svg>
      <span>ZetStore</span>
    </Link>
  );
}
