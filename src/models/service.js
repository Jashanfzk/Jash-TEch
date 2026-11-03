const mongoose = require('mongoose');

const serviceSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 100 },
  details: { type: String, trim: true, maxlength: 1000 },
  duration: { type: Number, min: 0 },
  price: { type: Number, required: true, min: 0 },
  active: { type: Boolean, default: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

serviceSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Service', serviceSchema);
