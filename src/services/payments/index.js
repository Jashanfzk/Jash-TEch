// The rest of the app only talks to "the payment provider", never to a specific one.
// To add Stripe later, write stripe.provider.js with the same charge/refund methods
// and pick it here (e.g. from an environment variable).
module.exports = require('./mock.provider');
