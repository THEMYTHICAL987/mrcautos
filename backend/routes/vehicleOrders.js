const crypto = require('node:crypto');
const express = require('express');
const mongoose = require('mongoose');
const { rateLimit } = require('express-rate-limit');
const VehicleOrder = require('../models/VehicleOrder');

const router = express.Router();
const trackingLimit = rateLimit({
	windowMs: 15 * 60 * 1000,
	limit: 8,
	standardHeaders: 'draft-7',
	legacyHeaders: false,
	message: { success: false, message: 'Too many tracking attempts. Please try again later.' }
});
const statusLabels = {
	order_received: 'Order received / processed',
	delivered_to_port: 'Delivered to port',
	on_the_way: 'On the way to you',
	delivered: 'Delivered',
	cancelled: 'Cancelled'
};

function hashTrackingCode(code) {
	return crypto.createHash('sha256').update(code).digest('hex');
}

function safeTrackingView(order) {
	const status = VehicleOrder.normalizeTrackingStatus(order.status);
	const timeline = (order.timeline || []).map(item => ({
		status: VehicleOrder.normalizeTrackingStatus(item.status),
		statusLabel: statusLabels[VehicleOrder.normalizeTrackingStatus(item.status)] || 'Order update',
		message: item.message,
		createdAt: item.createdAt
	}));
	return {
		reference: order.reference,
		vehicle: order.vehicle,
		status,
		statusLabel: statusLabels[status] || 'Order update',
		customerUpdate: order.customerUpdate,
		estimatedDelivery: order.estimatedDelivery,
		updatedAt: order.updatedAt,
		timeline
	};
}

router.post('/track', trackingLimit, async (req, res) => {
	if (mongoose.connection.readyState !== 1) {
		return res.status(503).json({ success: false, message: 'Order tracking is temporarily unavailable.' });
	}

	const reference = String(req.body?.reference || '').trim().toUpperCase();
	const trackingCode = String(req.body?.trackingCode || '').trim();
	if (!reference || reference.length > 40 || !trackingCode || trackingCode.length > 128) {
		return res.status(400).json({ success: false, message: 'Enter the order reference and access code.' });
	}

	try {
		const order = await VehicleOrder.findOne({ reference }).select('+trackingTokenHash').lean();
		const suppliedHash = Buffer.from(hashTrackingCode(trackingCode), 'hex');
		const storedHash = Buffer.from(order?.trackingTokenHash || '0'.repeat(64), 'hex');
		const matches = crypto.timingSafeEqual(suppliedHash, storedHash);
		if (!order || !matches) {
			return res.status(404).json({ success: false, message: 'We could not find an order with those details.' });
		}
		res.json({ success: true, order: safeTrackingView(order) });
	} catch (error) {
		console.error('Vehicle order tracking lookup error:', error);
		res.status(500).json({ success: false, message: 'Unable to load order progress.' });
	}
});

router.hashTrackingCode = hashTrackingCode;
router.safeTrackingView = safeTrackingView;
router.statusLabels = statusLabels;

module.exports = router;
