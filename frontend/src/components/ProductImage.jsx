export default function ProductImage({ src, alt, className, loading }) {
  const handleError = (event) => {
    event.currentTarget.onerror = null;
    event.currentTarget.src = '/images/product-placeholder.svg';
  };

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      loading={loading}
      onError={handleError}
    />
  );
}
