const mongoose = require('mongoose');

const vehicleEnquirySchema = new mongoose.Schema({
	reference: { type: String, required: true, unique: true, index: true },
	customerName: { type: String, required: true, trim: true, maxlength: 120 },
	phone: { type: String, required: true, trim: true, maxlength: 40 },
	email: { type: String, trim: true, lowercase: true, maxlength: 254, default: '' },
	message: { type: String, trim: true, maxlength: 1500, default: '' },
	customization: { type: String, trim: true, maxlength: 1500, default: '' },
	vehicleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle', default: null },
	vehicleName: { type: String, required: true, trim: true, maxlength: 300 },
	consentedAt: { type: Date, required: true },
	status: { type: String, enum: ['new', 'contacted', 'closed'], default: 'new', index: true },
	adminNote: { type: String, trim: true, maxlength: 2000, default: '' }
}, { timestamps: true });

vehicleEnquirySchema.index({ createdAt: -1 });

module.exports = mongoose.models.VehicleEnquiry || mongoose.model('VehicleEnquiry', vehicleEnquirySchema);
