const crypto = require('node:crypto');
const express = require('express');
const mongoose = require('mongoose');
const { rateLimit } = require('express-rate-limit');
const Vehicle = require('../models/Vehicle');
const VehicleEnquiry = require('../models/VehicleEnquiry');
const { queueAdminAlert } = require('../services/adminAlerts');

const router = express.Router();
const enquiryLimit = rateLimit({
	windowMs: 15 * 60 * 1000,
	limit: 5,
	standardHeaders: 'draft-7',
	legacyHeaders: false,
	message: { success: false, message: 'Too many enquiries from this connection. Please try again later.' }
});

function normalizeEnquiry(body) {
	if (!body || typeof body !== 'object' || Array.isArray(body)) {
		throw Object.assign(new Error('Enquiry details are required.'), { statusCode: 400 });
	}
	const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : '';
	const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
	const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
	const message = typeof body.message === 'string' ? body.message.trim() : '';
	const customization = typeof body.customization === 'string' ? body.customization.trim() : '';
	if (!customerName || customerName.length > 120) {
		throw Object.assign(new Error('Enter your name (up to 120 characters).'), { statusCode: 400 });
	}
	if (!/^\+?[\d\s().-]{7,24}$/.test(phone) || (phone.match(/\d/g) || []).length < 7 || (phone.match(/\d/g) || []).length > 15) {
		throw Object.assign(new Error('Enter a valid phone number.'), { statusCode: 400 });
	}
	if (email.length > 254 || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
		throw Object.assign(new Error('Enter a valid email address.'), { statusCode: 400 });
	}
	if (message.length > 1500) {
		throw Object.assign(new Error('Your message must be 1,500 characters or fewer.'), { statusCode: 400 });
	}
	if (customization.length > 1500) {
		throw Object.assign(new Error('Customization requests must be 1,500 characters or fewer.'), { statusCode: 400 });
	}
	if (body.consent !== true) {
		throw Object.assign(new Error('Please agree to be contacted about this enquiry.'), { statusCode: 400 });
	}
	if (body.vehicleId && !mongoose.isValidObjectId(body.vehicleId)) {
		throw Object.assign(new Error('This vehicle listing is no longer available.'), { statusCode: 400 });
	}
	return { customerName, phone, email, message, customization, vehicleId: body.vehicleId || null };
}

router.post('/', enquiryLimit, async (req, res) => {
	if (mongoose.connection.readyState !== 1) {
		return res.status(503).json({ success: false, message: 'Enquiry service is temporarily unavailable. Please try again later.' });
	}
	try {
		const enquiryData = normalizeEnquiry(req.body);
		let vehicleName = 'General MRC Auto enquiry';
		if (enquiryData.vehicleId) {
			const vehicle = await Vehicle.findOne({
				_id: enquiryData.vehicleId,
				publicationStatus: 'published',
				priceIsFixed: true,
				price: { $gt: 0 },
				pricingNotes: { $exists: true, $type: 'string', $ne: '' }
			}).select('make model trim').lean();
			if (!vehicle) {
				return res.status(404).json({ success: false, message: 'This vehicle listing is no longer available.' });
			}
			vehicleName = [vehicle.make, vehicle.model, vehicle.trim].filter(Boolean).join(' ');
		}

		const enquiry = await VehicleEnquiry.create({
			...enquiryData,
			reference: `MRC-E-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
			vehicleName,
			consentedAt: new Date()
		});
		await queueAdminAlert({
			type: 'vehicle_enquiry',
			reference: enquiry.reference,
			subject: `New vehicle enquiry — ${enquiry.reference}`,
			message: `A new vehicle enquiry was received for ${vehicleName}.\nReference: ${enquiry.reference}\nReview the customer details in the authenticated admin enquiry inbox.`
		});
		res.status(201).json({
			success: true,
			enquiry: { reference: enquiry.reference, vehicle: enquiry.vehicleName, createdAt: enquiry.createdAt }
		});
	} catch (error) {
		const status = error.statusCode || (error.name === 'ValidationError' ? 400 : error.code === 11000 ? 409 : 500);
		if (status === 500) console.error('Vehicle enquiry submission failed:', error.message);
		res.status(status).json({
			success: false,
			message: status === 500 ? 'Unable to send your enquiry. Please try again later.' : error.message
		});
	}
});

router.normalizeEnquiry = normalizeEnquiry;

module.exports = router;
