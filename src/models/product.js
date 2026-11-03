const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  description: { type: String, trim: true, maxlength: 1000 },
  price: { type: Number, required: true, min: 0 },
  category: { type: String, trim: true, maxlength: 50 },
  // Units on hand. Checkout decreases it; cancelling an order puts it back.
  stock: { type: Number, default: 0, min: 0, validate: { validator: Number.isInteger, message: 'Stock must be a whole number' } },
  // At or below this many units the product counts as "low stock"
  lowStockThreshold: { type: Number, default: 5, min: 0 },
  imageUrl: { type: String, trim: true, maxlength: 500 },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

// Support the default "newest first" listing and the category filter
productSchema.index({ createdAt: -1 });
productSchema.index({ category: 1 });

module.exports = mongoose.model('Product', productSchema);
