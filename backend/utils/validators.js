function validateCheckoutPayload(body) {
  const errors = {};
  const { fullName, email, phone, address, city, state, postalCode } = body || {};

  if (!fullName || fullName.trim().length < 2) {
    errors.fullName = 'Full name must be at least 2 characters.';
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!email || !emailRegex.test(email.trim())) {
    errors.email = 'Please enter a valid email address.';
  }
  const phoneRegex = /^[+]?[\d\s\-()]{8,15}$/;
  if (!phone || !phoneRegex.test(phone.trim())) {
    errors.phone = 'Please enter a valid phone number.';
  }
  if (!address || address.trim().length < 5) {
    errors.address = 'Street address must be at least 5 characters.';
  }
  if (!city || city.trim().length < 2) {
    errors.city = 'City is required.';
  }
  if (!state || state.trim().length < 2) {
    errors.state = 'State is required.';
  }
  if (!postalCode || !/^[A-Za-z0-9\s-]{4,10}$/.test(postalCode.trim())) {
    errors.postalCode = 'Please enter a valid postal/ZIP code.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

function validateProfilePayload(body) {
  const errors = {};
  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const address = typeof body.address === 'string' ? body.address.trim() : '';
  const city = typeof body.city === 'string' ? body.city.trim() : '';
  const state = typeof body.state === 'string' ? body.state.trim() : '';
  const postalCode = typeof body.postalCode === 'string' ? body.postalCode.trim() : '';

  if (fullName.length < 2 || fullName.length > 100) {
    errors.fullName = 'Enter a name between 2 and 100 characters.';
  }
  if (phone && !/^[+]?[\d\s\-()]{8,15}$/.test(phone)) {
    errors.phone = 'Enter a valid phone number.';
  }
  if (address && (address.length < 5 || address.length > 250)) {
    errors.address = 'Address must be between 5 and 250 characters.';
  }
  if (city && (city.length < 2 || city.length > 100)) {
    errors.city = 'City must be between 2 and 100 characters.';
  }
  if (state && (state.length < 2 || state.length > 100)) {
    errors.state = 'State must be between 2 and 100 characters.';
  }
  if (postalCode && !/^[A-Za-z0-9\s-]{4,10}$/.test(postalCode)) {
    errors.postalCode = 'Enter a valid postal code.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    profile: { fullName, phone, address, city, state, postalCode },
  };
}

module.exports = { validateCheckoutPayload, validateProfilePayload };
