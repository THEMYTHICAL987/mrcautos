const express = require('express');
const mongoose = require('mongoose');
const Vehicle = require('../models/Vehicle');

const router = express.Router();
const publicVehicleFields = [
	'make', 'model', 'year', 'trim', 'mileage', 'fuelType', 'transmission',
	'passengerCapacity', 'fuelConsumption', 'batteryRangeKm', 'motorPowerKw', 'steeringSide',
	'engineSize', 'bodyType', 'color', 'interiorColor', 'price', 'originalPrice',
	'priceIsFixed', 'pricingNotes', 'location', 'condition', 'availabilityStatus',
	'availabilityConfirmedAt', 'supplyType', 'inspectionReport', 'warranty',
	'images', 'image', 'image360', 'videoUrl', 'seller', 'description', 'features', 'popularity', 'distanceKm',
	'featured', 'vinVerified', 'ownershipVerified', 'inspectionVerified', 'createdAt'
].join(' ');
const sortFields = {
	newest: { createdAt: -1 },
	price_asc: { price: 1, createdAt: -1 },
	price_desc: { price: -1, createdAt: -1 },
	mileage: { mileage: 1, createdAt: -1 },
	popularity: { popularity: -1, createdAt: -1 },
	distance: { distanceKm: 1, createdAt: -1 }
};

const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const numberParam = (value, label, { min = 0, max = Number.MAX_SAFE_INTEGER, integer = false } = {}) => {
	if (value === undefined || value === '') return undefined;
	const number = Number(value);
	if (!Number.isFinite(number) || number < min || number > max || (integer && !Number.isInteger(number))) {
		throw new Error(`${label} must be a number between ${min} and ${max}`);
	}
	return number;
};
const textMatch = value => new RegExp(escapeRegex(String(value).trim()), 'i');
const requireDatabase = (_req, res, next) => {
	if (mongoose.connection.readyState !== 1) {
		return res.status(503).json({ success: false, message: 'Vehicle inventory is temporarily unavailable' });
	}
	next();
};

router.get('/suggestions', requireDatabase, async (req, res) => {
	try {
		const query = String(req.query.q || '').trim().slice(0, 80);
		if (!query) return res.json({ success: true, suggestions: [] });
		const match = textMatch(query);
		const vehicles = await Vehicle.find({
			publicationStatus: 'published',
			priceIsFixed: true,
			price: { $gt: 0 },
			pricingNotes: { $exists: true, $type: 'string', $ne: '' },
			$or: [{ make: match }, { model: match }, { trim: match }]
		}).select('make model trim').limit(8).lean();
		const suggestions = vehicles.map(vehicle => ({
			label: [vehicle.make, vehicle.model, vehicle.trim].filter(Boolean).join(' '),
			type: 'Vehicle'
		}));
		res.json({ success: true, suggestions });
	} catch (error) {
		console.error('Error fetching vehicle suggestions:', error);
		res.status(500).json({ success: false, message: 'Unable to load vehicle suggestions' });
	}
});

router.get('/', requireDatabase, async (req, res) => {
	try {
		const page = numberParam(req.query.page, 'page', { min: 1, integer: true }) || 1;
		const limit = numberParam(req.query.limit, 'limit', { min: 1, max: 50, integer: true }) || 12;
		const minPrice = numberParam(req.query.minPrice, 'minPrice');
		const maxPrice = numberParam(req.query.maxPrice, 'maxPrice');
		const minYear = numberParam(req.query.minYear, 'minYear', { min: 1886, integer: true });
		const maxYear = numberParam(req.query.maxYear, 'maxYear', { min: 1886, integer: true });
		const exactYear = numberParam(req.query.year, 'year', { min: 1886, integer: true });
		const minMileage = numberParam(req.query.minMileage, 'minMileage', { integer: true });
		const maxMileage = numberParam(req.query.maxMileage, 'maxMileage', { integer: true });
		const minPassengers = numberParam(req.query.minPassengers, 'minPassengers', { min: 1, integer: true });
		const maxPassengers = numberParam(req.query.maxPassengers, 'maxPassengers', { min: 1, integer: true });
		const minBatteryRangeKm = numberParam(req.query.minBatteryRangeKm, 'minBatteryRangeKm', { max: 3000, integer: true });
		const maxBatteryRangeKm = numberParam(req.query.maxBatteryRangeKm, 'maxBatteryRangeKm', { max: 3000, integer: true });
		const minMotorPowerKw = numberParam(req.query.minMotorPowerKw, 'minMotorPowerKw', { max: 2000 });
		const maxMotorPowerKw = numberParam(req.query.maxMotorPowerKw, 'maxMotorPowerKw', { max: 2000 });
		if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
			return res.status(400).json({ success: false, message: 'minPrice cannot exceed maxPrice' });
		}
		if (minYear !== undefined && maxYear !== undefined && minYear > maxYear) {
			return res.status(400).json({ success: false, message: 'minYear cannot exceed maxYear' });
		}
		if (minMileage !== undefined && maxMileage !== undefined && minMileage > maxMileage) {
			return res.status(400).json({ success: false, message: 'minMileage cannot exceed maxMileage' });
		}
		if (minPassengers !== undefined && maxPassengers !== undefined && minPassengers > maxPassengers) {
			return res.status(400).json({ success: false, message: 'minPassengers cannot exceed maxPassengers' });
		}
		if (minBatteryRangeKm !== undefined && maxBatteryRangeKm !== undefined && minBatteryRangeKm > maxBatteryRangeKm) {
			return res.status(400).json({ success: false, message: 'minBatteryRangeKm cannot exceed maxBatteryRangeKm' });
		}
		if (minMotorPowerKw !== undefined && maxMotorPowerKw !== undefined && minMotorPowerKw > maxMotorPowerKw) {
			return res.status(400).json({ success: false, message: 'minMotorPowerKw cannot exceed maxMotorPowerKw' });
		}
		const query = {
			publicationStatus: 'published',
			priceIsFixed: true,
			price: { $gt: 0 },
			pricingNotes: { $exists: true, $type: 'string', $ne: '' }
		};
		const textFields = ['make', 'model', 'trim', 'VIN', 'registrationNumber', 'fuelType', 'transmission', 'engineSize', 'bodyType', 'color', 'interiorColor', 'location', 'condition', 'seller', 'availabilityStatus'];
		for (const field of textFields) {
			if (req.query[field]) query[field] = textMatch(String(req.query[field]).slice(0, 100));
		}
		for (const [field, values] of Object.entries({
			steeringSide: ['RHD', 'LHD'],
			supplyType: ['factory_order', 'export_stock', 'local_stock']
		})) {
			if (req.query[field] === undefined || req.query[field] === '') continue;
			if (!values.includes(req.query[field])) {
				return res.status(400).json({ success: false, message: `${field} is not supported` });
			}
			query[field] = req.query[field];
		}
		const keyword = String(req.query.q || req.query.keyword || '').trim().slice(0, 100);
		if (keyword) {
			const match = textMatch(keyword);
			query.$or = ['make', 'model', 'trim', 'VIN', 'registrationNumber', 'description', 'seller'].map(field => ({ [field]: match }));
		}
		if (exactYear !== undefined) query.year = exactYear;
		else if (minYear !== undefined || maxYear !== undefined) {
			query.year = {};
			if (minYear !== undefined) query.year.$gte = minYear;
			if (maxYear !== undefined) query.year.$lte = maxYear;
		}
		if (minPrice !== undefined || maxPrice !== undefined) {
			query.price = { $gt: 0 };
			if (minPrice !== undefined) query.price.$gte = minPrice;
			if (maxPrice !== undefined) query.price.$lte = maxPrice;
		}
		if (minMileage !== undefined || maxMileage !== undefined) {
			query.mileage = {};
			if (minMileage !== undefined) query.mileage.$gte = minMileage;
			if (maxMileage !== undefined) query.mileage.$lte = maxMileage;
		}
		if (minPassengers !== undefined || maxPassengers !== undefined) {
			query.passengerCapacity = {};
			if (minPassengers !== undefined) query.passengerCapacity.$gte = minPassengers;
			if (maxPassengers !== undefined) query.passengerCapacity.$lte = maxPassengers;
		}
		if (minBatteryRangeKm !== undefined || maxBatteryRangeKm !== undefined) {
			query.batteryRangeKm = {};
			if (minBatteryRangeKm !== undefined) query.batteryRangeKm.$gte = minBatteryRangeKm;
			if (maxBatteryRangeKm !== undefined) query.batteryRangeKm.$lte = maxBatteryRangeKm;
		}
		if (minMotorPowerKw !== undefined || maxMotorPowerKw !== undefined) {
			query.motorPowerKw = {};
			if (minMotorPowerKw !== undefined) query.motorPowerKw.$gte = minMotorPowerKw;
			if (maxMotorPowerKw !== undefined) query.motorPowerKw.$lte = maxMotorPowerKw;
		}
		const sort = sortFields[req.query.sort] || sortFields.newest;
		const [vehicles, total] = await Promise.all([
			Vehicle.find(query).select(publicVehicleFields).sort(sort).skip((page - 1) * limit).limit(limit).lean(),
			Vehicle.countDocuments(query)
		]);
		res.json({ success: true, vehicles, total, page, pages: Math.ceil(total / limit) });
	} catch (error) {
		if (error instanceof Error && /must be a number/.test(error.message)) {
			return res.status(400).json({ success: false, message: error.message });
		}
		console.error('Error fetching vehicles:', error);
		res.status(500).json({ success: false, message: 'Unable to load vehicle inventory' });
	}
});

module.exports = router;
