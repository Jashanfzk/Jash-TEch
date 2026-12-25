const { z } = require('zod');
const { listQuery } = require('./common');
const { stockFilter } = require('./catalog.schemas');
const { MAX_QUANTITY_PER_ITEM } = require('../config/store');

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid product id');

const cartItems = z.array(z.object({
  productId: objectId,
  quantity: z.number().int().min(1).max(MAX_QUANTITY_PER_ITEM, `You can buy at most ${MAX_QUANTITY_PER_ITEM} of one item`),
})).min(1, 'Your cart is empty').max(50);

const fulfillmentMethod = z.enum(['pickup', 'delivery']);

const fulfillment = z.discriminatedUnion('method', [
  z.object({ method: z.literal('pickup') }),
  z.object({
    method: z.literal('delivery'),
    address: z.object({
      line1: z.string().trim().min(3, 'Street address is required').max(120),
      city: z.string().trim().min(2, 'City is required').max(60),
      postalCode: z.string().trim().toUpperCase()
        .regex(/^[A-Z]\d[A-Z][ -]?\d[A-Z]\d$/, 'Enter a valid postal code (e.g. M5V 2T6)'),
    }),
  }),
], { error: 'Choose pickup or delivery' });

module.exports = {
  productList: listQuery(['createdAt', 'name', 'price'], {
    category: z.string().trim().max(50).optional(),
    stock: stockFilter,
    limit: z.coerce.number().int().min(1).max(48).default(12),
  }),
  quote: z.object({ items: cartItems, fulfillmentMethod: fulfillmentMethod.default('pickup') }),
  checkout: z.object({
    items: cartItems,
    customer: z.object({
      name: z.string().trim().min(1, 'Name is required').max(80),
      email: z.string().trim().toLowerCase().email('Enter a valid email address'),
      phone: z.union([z.literal(''), z.string().trim().regex(/^[\d\s()+-]{7,20}$/, 'Enter a valid phone number')]).optional(),
    }),
    fulfillment,
    payment: z.object({
      token: z.string().max(64),
      brand: z.enum(['visa', 'mastercard', 'amex', 'discover', 'card']).default('card'),
      last4: z.string().regex(/^\d{4}$/),
    }),
    idempotencyKey: z.string().min(8).max(100),
  }),
  orderLookup: {
    params: z.object({ orderNumber: z.string().trim().toUpperCase().max(30) }),
    query: z.object({ email: z.string().trim().toLowerCase().email('Enter the email used for the order') }),
  },
};
