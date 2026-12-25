const crypto = require('crypto');
const AppError = require('../../utils/AppError');

// A stand-in for a real payment processor such as Stripe. It never sees a card number:
// the browser turns a test card into a token (like Stripe.js does) and only sends that.
const TOKENS = {
  tok_mock_success: true,
  tok_mock_decline: false,
};

const reference = (prefix) => `${prefix}_${crypto.randomBytes(10).toString('hex')}`;

module.exports = {
  name: 'mock',

  // Same shape a real provider would have: charge an amount (cents) using a token
  async charge({ token }) {
    if (!(token in TOKENS)) throw new AppError(400, 'Invalid payment details', 'INVALID_PAYMENT');
    if (!TOKENS[token]) {
      throw new AppError(402, 'Your card was declined. Please try a different card.', 'PAYMENT_DECLINED');
    }
    return { reference: reference('mock_ch') };
  },

  async refund() {
    return { reference: reference('mock_re') };
  },
};
