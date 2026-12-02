const mongoose = require('mongoose');

const trackingStatusAliases = {
	supplier_confirmed: 'order_received',
	preparing: 'order_received',
	in_transit: 'on_the_way',
	arrived: 'delivered_to_port',
	ready_for_delivery: 'on_the_way',
	delayed: 'on_the_way'
};

const normalizeTrackingStatus = status => trackingStatusAliases[status] || status;
const trackingStatuses = [
	'order_received',
	'delivered_to_port',
	'on_the_way',
	'delivered',
	'cancelled'
];

const updateSchema = new mongoose.Schema({
	status: { type: String, enum: trackingStatuses, required: true },
	message: { type: String, trim: true, maxlength: 1000, default: '' },
	createdAt: { type: Date, default: Date.now }
}, { _id: false });

const vehicleOrderSchema = new mongoose.Schema({
	reference: { type: String, required: true, unique: true, index: true },
	trackingTokenHash: { type: String, required: true, select: false },
	customerName: { type: String, required: true, trim: true, maxlength: 200 },
	customerContact: { type: String, trim: true, maxlength: 200, default: '' },
	vehicle: { type: String, required: true, trim: true, maxlength: 300 },
	supplier: { type: String, trim: true, maxlength: 200, default: '' },
	supplyType: { type: String, enum: ['factory_order', 'export_stock', 'local_stock'] },
	fixedPrice: { type: Number, min: 0, default: null },
	customerRequirements: { type: String, trim: true, maxlength: 1500, default: '' },
	customization: { type: String, trim: true, maxlength: 1500, default: '' },
	status: { type: String, enum: trackingStatuses, default: 'order_received', index: true },
	customerUpdate: { type: String, trim: true, maxlength: 1000, default: '' },
	internalNote: { type: String, trim: true, maxlength: 2000, default: '' },
	estimatedDelivery: { type: Date, default: null },
	timeline: { type: [updateSchema], default: [] }
}, { timestamps: true });

vehicleOrderSchema.pre('validate', function normalizeLegacyStatuses() {
	this.status = normalizeTrackingStatus(this.status);
	this.timeline.forEach(item => {
		item.status = normalizeTrackingStatus(item.status);
	});
});

vehicleOrderSchema.index({ createdAt: -1 });

module.exports = mongoose.models.VehicleOrder || mongoose.model('VehicleOrder', vehicleOrderSchema);
module.exports.trackingStatuses = trackingStatuses;
module.exports.normalizeTrackingStatus = normalizeTrackingStatus;
