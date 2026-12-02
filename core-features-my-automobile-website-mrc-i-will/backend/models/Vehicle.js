const mongoose = require('mongoose');

const inspectionSchema = new mongoose.Schema({
	reportedAt: Date,
	inspector: { type: String, trim: true },
	summary: { type: String, trim: true },
	reportUrl: { type: String, trim: true }
}, { _id: false });

const warrantySchema = new mongoose.Schema({
	provider: { type: String, trim: true },
	description: { type: String, trim: true },
	expiresAt: Date,
	mileageLimit: { type: Number, min: 0 }
}, { _id: false });

const vehicleSchema = new mongoose.Schema({
	make: { type: String, required: true, trim: true, index: true },
	model: { type: String, required: true, trim: true, index: true },
	year: { type: Number, required: true, min: 1886, index: true },
	trim: { type: String, trim: true },
	VIN: { type: String, trim: true, uppercase: true, index: true },
	registrationNumber: { type: String, trim: true, uppercase: true, index: true },
	mileage: { type: Number, min: 0 },
	passengerCapacity: { type: Number, min: 1 },
	fuelType: { type: String, trim: true, index: true },
	fuelConsumption: { type: String, trim: true },
	batteryRangeKm: { type: Number, min: 0, max: 3000 },
	motorPowerKw: { type: Number, min: 0, max: 2000 },
	steeringSide: { type: String, enum: ['RHD', 'LHD'] },
	transmission: { type: String, trim: true, index: true },
	engineSize: { type: String, trim: true },
	bodyType: { type: String, trim: true, index: true },
	color: { type: String, trim: true },
	interiorColor: { type: String, trim: true },
	price: { type: Number, min: 0 },
	originalPrice: { type: Number, min: 0 },
	priceIsFixed: { type: Boolean, default: false, index: true },
	pricingNotes: { type: String, trim: true, maxlength: 1000, default: '' },
	location: { type: String, trim: true, index: true },
	condition: { type: String, enum: ['New', 'Used', 'Certified pre-owned'] },
	availabilityStatus: {
		type: String,
		enum: ['in_stock', 'reserved', 'available_by_request', 'sold'],
		default: 'available_by_request',
		index: true
	},
	availabilityConfirmedAt: { type: Date, default: null },
	supplyType: { type: String, enum: ['factory_order', 'export_stock', 'local_stock'], index: true },
	inspectionReport: { type: inspectionSchema, default: null },
	warranty: { type: warrantySchema, default: null },
	images: [{ url: { type: String, trim: true }, alt: { type: String, trim: true } }],
	image: { type: String, trim: true },
	videoUrl: { type: String, trim: true, maxlength: 2048 },
	image360: [{ type: String, trim: true }],
	seller: { type: String, trim: true, index: true },
	description: { type: String, trim: true, default: '' },
	features: [{ type: String, trim: true }],
	popularity: { type: Number, min: 0, default: 0 },
	featured: { type: Boolean, default: false, index: true },
	distanceKm: { type: Number, min: 0 },
	publicationStatus: {
		type: String,
		enum: ['draft', 'pending_review', 'published', 'rejected'],
		default: 'draft',
		index: true
	},
	vinVerified: { type: Boolean, default: false },
	ownershipVerified: { type: Boolean, default: false },
	inspectionVerified: { type: Boolean, default: false },
	dealerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', default: null }
}, { timestamps: true });

vehicleSchema.index({ publicationStatus: 1, make: 1, model: 1 });

module.exports = mongoose.models.Vehicle || mongoose.model('Vehicle', vehicleSchema);
