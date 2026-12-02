const mongoose = require('mongoose');

const adminAlertSchema = new mongoose.Schema({
	type: {
		type: String,
		enum: ['test', 'shop_order', 'vehicle_enquiry', 'vehicle_tracking_created', 'vehicle_tracking_updated', 'shop_order_status'],
		required: true,
		index: true
	},
	reference: { type: String, required: true, trim: true, maxlength: 100 },
	subject: { type: String, required: true, trim: true, maxlength: 200 },
	message: { type: String, required: true, trim: true, maxlength: 2000 },
	status: { type: String, enum: ['pending', 'sending', 'delivered', 'failed'], default: 'pending', index: true },
	attempts: { type: Number, min: 0, default: 0 },
	lastError: { type: String, trim: true, maxlength: 500, default: '' },
	nextAttemptAt: { type: Date, default: Date.now, index: true },
	deliveredAt: { type: Date, default: null }
}, { timestamps: true });

adminAlertSchema.index({ status: 1, nextAttemptAt: 1, createdAt: 1 });

module.exports = mongoose.models.AdminAlert || mongoose.model('AdminAlert', adminAlertSchema);
