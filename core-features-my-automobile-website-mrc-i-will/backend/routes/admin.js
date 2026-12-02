const express = require('express');
const mongoose = require('mongoose');
const crypto = require('node:crypto');
const { rateLimit } = require('express-rate-limit');
const Product = require('../models/Product');
const Order = require('../models/Order');
const Vehicle = require('../models/Vehicle');
const VehicleOrder = require('../models/VehicleOrder');
const VehicleEnquiry = require('../models/VehicleEnquiry');
const AdminAlert = require('../models/AdminAlert');
const {
  getEmailConfiguration,
  maskEmail,
  queueAdminAlert,
  retryAdminAlert
} = require('../services/adminAlerts');
const { adminAuth } = require('../middleware/auth');

const router = express.Router();
const imageSearchLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Image search limit reached. Try again in a minute.' }
});

const PRODUCT_FIELDS = [
  'sku', 'name', 'title', 'brand', 'category', 'size', 'description',
  'price', 'originalPrice', 'priceBDT', 'stock', 'inStock', 'image',
  'imageUrl', 'images', 'featured', 'campaignType', 'campaignValue',
  'updatedAt'
].join(' ');

const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isDatabaseReady = () => mongoose.connection.readyState === 1;
const availabilityStatuses = ['in_stock', 'reserved', 'available_by_request', 'sold'];
const publicationStatuses = ['draft', 'pending_review', 'published', 'rejected'];

function validationError(message) {
  return Object.assign(new Error(message), { statusCode: 400 });
}

function normalizeVehicleUpdate(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('A vehicle update object is required.');
  }

  const update = {};
  const textFields = {
    make: 200,
    model: 200,
    trim: 200,
    fuelType: 80,
    transmission: 80,
    bodyType: 80,
    condition: 40,
    seller: 200,
    location: 200,
    pricingNotes: 1000,
    description: 5000
  };
  for (const [field, maxLength] of Object.entries(textFields)) {
    if (body[field] === undefined) continue;
    if (typeof body[field] !== 'string' || body[field].trim().length > maxLength) {
      throw validationError(`${field} must be text within the allowed length.`);
    }
    const value = body[field].trim();
    update[field] = field === 'condition' && !value ? null : value;
  }

  if (body.year !== undefined) {
    const year = Number(body.year);
    if (!Number.isInteger(year) || year < 1886 || year > new Date().getFullYear() + 2) {
      throw validationError('Year must be a whole number between 1886 and two years from now.');
    }
    update.year = year;
  }

  for (const [field, max] of Object.entries({
    price: 100000000,
    originalPrice: 100000000,
    mileage: 10000000,
    passengerCapacity: 100,
    batteryRangeKm: 3000,
    motorPowerKw: 2000
  })) {
    if (body[field] === undefined) continue;
    if (body[field] === '' || body[field] === null) {
      update[field] = null;
      continue;
    }
    const value = Number(body[field]);
    if (!Number.isFinite(value) || value < 0 || value > max
      || (['mileage', 'passengerCapacity', 'batteryRangeKm'].includes(field) && !Number.isInteger(value))) {
      throw validationError(`${field} must be a valid non-negative number.`);
    }
    update[field] = value;
  }

  for (const [field, allowed] of Object.entries({
    steeringSide: ['RHD', 'LHD'],
    supplyType: ['factory_order', 'export_stock', 'local_stock']
  })) {
    if (body[field] === undefined) continue;
    if (body[field] === '') {
      update[field] = undefined;
      continue;
    }
    if (!allowed.includes(body[field])) throw validationError(`${field} is not supported.`);
    update[field] = body[field];
  }

  for (const field of ['availabilityStatus', 'publicationStatus']) {
    if (body[field] === undefined) continue;
    const allowed = field === 'availabilityStatus' ? availabilityStatuses : publicationStatuses;
    if (!allowed.includes(body[field])) throw validationError(`${field} is not supported.`);
    update[field] = body[field];
  }

  if (body.featured !== undefined) {
    if (typeof body.featured !== 'boolean') throw validationError('Featured must be true or false.');
    update.featured = body.featured;
  }

  if (body.priceIsFixed !== undefined) {
    if (typeof body.priceIsFixed !== 'boolean') throw validationError('Fixed price must be true or false.');
    update.priceIsFixed = body.priceIsFixed;
    if (body.priceIsFixed && (
      update.price === undefined || update.price <= 0 ||
      typeof update.pricingNotes !== 'string' || !update.pricingNotes
    )) {
      throw validationError('A fixed price requires a positive total and notes describing what the total includes or excludes.');
    }
  }

  if (body.imageUrl !== undefined) {
    if (typeof body.imageUrl !== 'string') throw validationError('Image URL must be text.');
    const value = body.imageUrl.trim();
    if (!value) {
      update.image = null;
      update.images = [];
    } else {
      let imageUrl;
      try {
        imageUrl = new URL(value);
      } catch {
        throw validationError('Image URL must be a valid HTTPS URL.');
      }
      if (imageUrl.protocol !== 'https:' || imageUrl.href.length > 2048) {
        throw validationError('Image URL must use HTTPS and be no longer than 2,048 characters.');
      }
      update.image = imageUrl.href;
      update.images = [{ url: imageUrl.href }];
    }
  }

  if (body.imageUrls !== undefined) {
    const values = Array.isArray(body.imageUrls)
      ? body.imageUrls
      : typeof body.imageUrls === 'string' ? body.imageUrls.split(/\r?\n/) : null;
    if (!values || values.length > 12 || values.some(value => typeof value !== 'string')) {
      throw validationError('Provide up to 12 vehicle photo URLs, one per line.');
    }
    const images = values.map(value => value.trim()).filter(Boolean).map(value => {
      let imageUrl;
      try {
        imageUrl = new URL(value);
      } catch {
        throw validationError('Every vehicle photo must use a valid HTTPS URL.');
      }
      if (imageUrl.protocol !== 'https:' || imageUrl.href.length > 2048) {
        throw validationError('Every vehicle photo must use HTTPS and be no longer than 2,048 characters.');
      }
      return { url: imageUrl.href };
    });
    update.images = images;
    update.image = images[0]?.url || null;
  }

  if (body.videoUrl !== undefined) {
    if (typeof body.videoUrl !== 'string') throw validationError('Video URL must be text.');
    const value = body.videoUrl.trim();
    if (!value) {
      update.videoUrl = null;
    } else {
      let videoUrl;
      try {
        videoUrl = new URL(value);
      } catch {
        throw validationError('Video URL must be a valid HTTPS URL.');
      }
      if (videoUrl.protocol !== 'https:' || videoUrl.href.length > 2048) {
        throw validationError('Video URL must use HTTPS and be no longer than 2,048 characters.');
      }
      update.videoUrl = videoUrl.href;
    }
  }

  if (body.features !== undefined) {
    const features = Array.isArray(body.features) ? body.features : String(body.features).split(/\r?\n/);
    if (features.length > 50 || features.some(value => typeof value !== 'string' || value.trim().length > 150)) {
      throw validationError('Features must contain up to 50 text items of at most 150 characters.');
    }
    update.features = features.map(value => value.trim()).filter(Boolean);
  }
  return update;
}

function normalizeVehicleOrderUpdate(body, { creating = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('A vehicle order update object is required.');
  }

  const update = {};
  const fields = {
    customerName: 200,
    customerContact: 200,
    vehicle: 300,
    supplier: 200,
    customerUpdate: 1000,
    customerRequirements: 1500,
    customization: 1500,
    internalNote: 2000
  };
  for (const [field, maxLength] of Object.entries(fields)) {
    if (body[field] === undefined) continue;
    if (typeof body[field] !== 'string' || body[field].trim().length > maxLength) {
      throw validationError(`${field} must be text within the allowed length.`);
    }
    update[field] = body[field].trim();
  }

  if (body.supplyType !== undefined) {
    if (body.supplyType === '') update.supplyType = undefined;
    else if (!['factory_order', 'export_stock', 'local_stock'].includes(body.supplyType)) {
      throw validationError('Supplier channel is not supported.');
    } else update.supplyType = body.supplyType;
  }
  if (body.fixedPrice !== undefined) {
    if (body.fixedPrice === '' || body.fixedPrice === null) update.fixedPrice = null;
    else {
      const fixedPrice = Number(body.fixedPrice);
      if (!Number.isFinite(fixedPrice) || fixedPrice <= 0 || fixedPrice > 100000000) {
        throw validationError('Agreed fixed price must be a positive amount.');
      }
      update.fixedPrice = fixedPrice;
    }
  }

  if (body.status !== undefined) {
    if (!VehicleOrder.trackingStatuses.includes(body.status)) throw validationError('Order status is not supported.');
    update.status = body.status;
  }
  if (body.estimatedDelivery !== undefined) {
    if (!body.estimatedDelivery) update.estimatedDelivery = null;
    else {
      const date = new Date(body.estimatedDelivery);
      if (Number.isNaN(date.getTime())) throw validationError('Estimated delivery must be a valid date.');
      update.estimatedDelivery = date;
    }
  }
  if (creating && (
    !update.customerName || !update.vehicle || !update.supplier ||
    !update.supplyType || !update.fixedPrice
  )) {
    throw validationError('Customer, vehicle, assigned supplier/channel, and agreed fixed total are required.');
  }
  return update;
}

function normalizeVehicleEnquiryUpdate(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('An enquiry update object is required.');
  }
  const update = {};
  if (body.status !== undefined) {
    if (!['new', 'contacted', 'closed'].includes(body.status)) {
      throw validationError('Enquiry status must be new, contacted, or closed.');
    }
    update.status = body.status;
  }
  if (body.adminNote !== undefined) {
    if (typeof body.adminNote !== 'string' || body.adminNote.trim().length > 2000) {
      throw validationError('Private note must be text within 2,000 characters.');
    }
    update.adminNote = body.adminNote.trim();
  }
  if (!Object.keys(update).length) throw validationError('Provide an enquiry status or private note.');
  return update;
}

function normalizeProductUpdate(body, product) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw Object.assign(new Error('A product update object is required.'), { statusCode: 400 });
  }

  const update = {};
  for (const field of ['name', 'title', 'brand', 'category', 'size', 'description']) {
    if (body[field] === undefined) continue;
    if (typeof body[field] !== 'string' || body[field].trim().length > (field === 'description' ? 5000 : 200)) {
      throw Object.assign(new Error(`${field} must be text within the allowed length.`), { statusCode: 400 });
    }
    update[field] = body[field].trim();
  }

  if (update.name && body.title === undefined) update.title = update.name;
  if (body.stock !== undefined) {
    const stock = Number(body.stock);
    if (!Number.isInteger(stock) || stock < 0 || stock > 1000000) {
      throw Object.assign(new Error('Stock must be a whole number from 0 to 1,000,000.'), { statusCode: 400 });
    }
    update.stock = stock;
    update.inStock = stock > 0;
  }

  const currentBasePrice = Number(product.originalPrice ?? product.priceBDT ?? product.price);
  const basePrice = body.price === undefined ? currentBasePrice : Number(body.price);
  if (!Number.isFinite(basePrice) || basePrice < 0 || basePrice > 100000000) {
    throw Object.assign(new Error('Price must be a valid non-negative amount.'), { statusCode: 400 });
  }

  const campaignType = body.campaignType === undefined
    ? (product.campaignType || 'none')
    : body.campaignType;
  const campaignValue = body.campaignValue === undefined
    ? (Number(product.campaignValue) || 0)
    : Number(body.campaignValue);

  if (!['none', 'percentage'].includes(campaignType)) {
    throw Object.assign(new Error('Only no-discount and percentage campaigns are supported in checkout.'), { statusCode: 400 });
  }
  if (campaignType === 'percentage' && (!Number.isFinite(campaignValue) || campaignValue < 1 || campaignValue > 80)) {
    throw Object.assign(new Error('Percentage campaigns must be between 1% and 80%.'), { statusCode: 400 });
  }

  update.originalPrice = basePrice;
  update.priceBDT = basePrice;
  update.price = campaignType === 'percentage'
    ? Math.round(basePrice * (1 - campaignValue / 100))
    : basePrice;
  update.campaignType = campaignType;
  update.campaignValue = campaignType === 'percentage' ? campaignValue : 0;

  if (body.featured !== undefined) {
    if (typeof body.featured !== 'boolean') {
      throw Object.assign(new Error('Featured must be true or false.'), { statusCode: 400 });
    }
    update.featured = body.featured;
  }

  if (body.imageUrl !== undefined) {
    if (body.imageUrl === null || body.imageUrl === '') {
      update.imageUrl = null;
      update.image = null;
      update.images = [];
    } else {
      let imageUrl;
      try {
        imageUrl = new URL(body.imageUrl);
      } catch {
        throw Object.assign(new Error('Image URL must be a valid HTTPS URL.'), { statusCode: 400 });
      }
      if (imageUrl.protocol !== 'https:' || imageUrl.href.length > 2048) {
        throw Object.assign(new Error('Image URL must use HTTPS and be no longer than 2,048 characters.'), { statusCode: 400 });
      }
      update.imageUrl = imageUrl.href;
      update.image = imageUrl.href;
      update.images = [{ url: imageUrl.href }];
    }
  }

  return update;
}

function normalizeStockRows(rows) {
  if (!Array.isArray(rows) || rows.length === 0 || rows.length > 1000) {
    throw Object.assign(new Error('Provide 1 to 1,000 stock rows.'), { statusCode: 400 });
  }

  const seen = new Set();
  return rows.map((row, index) => {
    const sku = String(row?.sku || '').trim().toUpperCase();
    const stock = Number(row?.stock);
    if (!sku || sku.length > 80 || !Number.isInteger(stock) || stock < 0 || stock > 1000000) {
      throw Object.assign(new Error(`Stock row ${index + 1} needs a SKU and a whole-number stock value from 0 to 1,000,000.`), { statusCode: 400 });
    }
    if (seen.has(sku)) {
      throw Object.assign(new Error(`Duplicate SKU in stock upload: ${sku}.`), { statusCode: 400 });
    }
    seen.add(sku);
    return { sku, stock };
  });
}

router.use(adminAuth);

router.get('/alerts/status', (_req, res) => {
  const configured = getEmailConfiguration();
  res.json({
    success: true,
    email: {
      configured,
      recipient: configured ? maskEmail(process.env.ADMIN_ALERT_EMAIL_TO) : null,
      provider: 'SMTP email'
    }
  });
});

router.get('/alerts', async (_req, res) => {
  if (!isDatabaseReady()) return res.status(503).json({ success: false, message: 'Database is unavailable.' });
  try {
    const alerts = await AdminAlert.find().select(
      'type reference subject message status attempts lastError createdAt deliveredAt nextAttemptAt'
    ).sort({ createdAt: -1 }).limit(100).lean();
    res.json({ success: true, alerts });
  } catch (error) {
    console.error('Admin alert list error:', error);
    res.status(500).json({ success: false, message: 'Unable to load admin alerts.' });
  }
});

router.post('/alerts/test', async (_req, res) => {
  if (!getEmailConfiguration()) {
    return res.status(503).json({
      success: false,
      message: 'Email alerts are not configured. Set the SMTP and admin alert environment variables, then try again.'
    });
  }
  if (!isDatabaseReady()) return res.status(503).json({ success: false, message: 'Database is unavailable.' });
  try {
    const reference = `TEST-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const alert = await AdminAlert.create({
      type: 'test',
      reference,
      subject: 'MRC Auto admin alert test',
      message: `This is a test alert from the MRC Auto backend.\nReference: ${reference}\nEmail notifications are connected.`
    });
    const delivered = await retryAdminAlert(alert._id);
    if (!delivered || delivered.status !== 'delivered') {
      return res.status(502).json({
        success: false,
        message: delivered?.lastError || 'The test alert could not be delivered.',
        alert: delivered
      });
    }
    res.json({ success: true, message: 'Test alert delivered.', alert: delivered });
  } catch (error) {
    console.error('Admin alert test failed:', error);
    res.status(500).json({ success: false, message: 'Unable to send a test alert.' });
  }
});

router.post('/alerts/:id/retry', async (req, res) => {
  if (!isDatabaseReady()) return res.status(503).json({ success: false, message: 'Database is unavailable.' });
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid alert identifier.' });
  try {
    const alert = await retryAdminAlert(req.params.id);
    if (!alert) return res.status(404).json({ success: false, message: 'Alert not found.' });
    res.status(alert.status === 'delivered' ? 200 : 502).json({
      success: alert.status === 'delivered',
      message: alert.status === 'delivered' ? 'Alert delivered.' : alert.lastError || 'Alert delivery failed.',
      alert
    });
  } catch (error) {
    console.error('Admin alert retry failed:', error);
    res.status(500).json({ success: false, message: 'Unable to retry the alert.' });
  }
});

router.get('/vehicles', async (req, res) => {
  if (!isDatabaseReady()) return res.status(503).json({ success: false, message: 'Database is unavailable.' });
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
    const filter = {};
    const search = String(req.query.search || '').trim().slice(0, 100);
    if (search) {
      const pattern = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ make: pattern }, { model: pattern }, { seller: pattern }];
    }
    if (typeof req.query.publicationStatus === 'string' && req.query.publicationStatus !== 'all') {
      if (!publicationStatuses.includes(req.query.publicationStatus)) {
        return res.status(400).json({ success: false, message: 'Publication status is not supported.' });
      }
      filter.publicationStatus = req.query.publicationStatus;
    }
    const [total, vehicles] = await Promise.all([
      Vehicle.countDocuments(filter),
      Vehicle.find(filter).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit).lean()
    ]);
    res.json({ success: true, page, limit, total, vehicles });
  } catch (error) {
    console.error('Admin vehicle list error:', error);
    res.status(500).json({ success: false, message: 'Unable to load vehicles.' });
  }
});

router.post('/vehicles', async (req, res) => {
  if (!isDatabaseReady()) return res.status(503).json({ success: false, message: 'Database is unavailable.' });
  try {
    const update = normalizeVehicleUpdate(req.body);
    if (update.availabilityStatus) update.availabilityConfirmedAt = new Date();
    const vehicle = new Vehicle(update);
    await vehicle.save();
    res.status(201).json({ success: true, vehicle });
  } catch (error) {
    const status = error.statusCode || (error.name === 'ValidationError' ? 400 : error.code === 11000 ? 409 : 500);
    if (status === 500) console.error('Admin vehicle create error:', error);
    res.status(status).json({ success: false, message: status === 500 ? 'Unable to create vehicle.' : error.message });
  }
});

router.patch('/vehicles/:id', async (req, res) => {
  if (!isDatabaseReady()) return res.status(503).json({ success: false, message: 'Database is unavailable.' });
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid vehicle identifier.' });
  try {
    const vehicle = await Vehicle.findById(req.params.id);
    if (!vehicle) return res.status(404).json({ success: false, message: 'Vehicle not found.' });
    const update = normalizeVehicleUpdate(req.body);
    if (req.body.confirmAvailability !== undefined && typeof req.body.confirmAvailability !== 'boolean') {
      throw validationError('Availability confirmation must be true or false.');
    }
    if (update.availabilityStatus && (
      update.availabilityStatus !== vehicle.availabilityStatus || req.body.confirmAvailability === true
    )) {
      update.availabilityConfirmedAt = new Date();
    }
    vehicle.set(update);
    await vehicle.save();
    res.json({ success: true, vehicle });
  } catch (error) {
    const status = error.statusCode || (error.name === 'ValidationError' ? 400 : 500);
    if (status === 500) console.error('Admin vehicle update error:', error);
    res.status(status).json({ success: false, message: status === 500 ? 'Unable to update vehicle.' : error.message });
  }
});

router.get('/vehicle-orders', async (req, res) => {
  if (!isDatabaseReady()) return res.status(503).json({ success: false, message: 'Database is unavailable.' });
  try {
    const filter = {};
    const search = String(req.query.search || '').trim().slice(0, 100);
    if (search) {
      const pattern = new RegExp(escapeRegex(search), 'i');
      filter.$or = [
        { reference: pattern }, { customerName: pattern },
        { customerContact: pattern }, { vehicle: pattern }, { supplier: pattern },
        { customerRequirements: pattern }, { customization: pattern }
      ];
    }
    const [orders, total] = await Promise.all([
      VehicleOrder.find(filter).sort({ updatedAt: -1 }).limit(100).lean(),
      VehicleOrder.countDocuments(filter)
    ]);
    const normalizedOrders = orders.map(order => ({
      ...order,
      status: VehicleOrder.normalizeTrackingStatus(order.status),
      timeline: (order.timeline || []).map(item => ({
        ...item,
        status: VehicleOrder.normalizeTrackingStatus(item.status)
      }))
    }));
    res.json({ success: true, orders: normalizedOrders, total });
  } catch (error) {
    console.error('Admin vehicle order list error:', error);
    res.status(500).json({ success: false, message: 'Unable to load vehicle orders.' });
  }
});

router.post('/vehicle-orders', async (req, res) => {
  if (!isDatabaseReady()) return res.status(503).json({ success: false, message: 'Database is unavailable.' });
  try {
    const trackingCode = crypto.randomBytes(32).toString('base64url');
    const orderData = normalizeVehicleOrderUpdate(req.body, { creating: true });
    const order = new VehicleOrder({
      ...orderData,
      reference: `MRC-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
      trackingTokenHash: crypto.createHash('sha256').update(trackingCode).digest('hex'),
      timeline: [{
        status: orderData.status || 'order_received',
        message: orderData.customerUpdate || '',
        createdAt: new Date()
      }]
    });
    await order.save();
    await queueAdminAlert({
      type: 'vehicle_tracking_created',
      reference: order.reference,
      subject: `Vehicle tracking record created — ${order.reference}`,
      message: `A manual vehicle order tracking record was created for ${order.vehicle}.\nReference: ${order.reference}\nThis is an operations tracking record, not an online vehicle purchase.`
    });
    const safeOrder = order.toObject();
    delete safeOrder.trackingTokenHash;
    res.status(201).json({ success: true, order: safeOrder, trackingCode });
  } catch (error) {
    const status = error.statusCode || (error.name === 'ValidationError' ? 400 : error.code === 11000 ? 409 : 500);
    if (status === 500) console.error('Admin vehicle order create error:', error);
    res.status(status).json({ success: false, message: status === 500 ? 'Unable to create vehicle tracking record.' : error.message });
  }
});

router.patch('/vehicle-orders/:id', async (req, res) => {
  if (!isDatabaseReady()) return res.status(503).json({ success: false, message: 'Database is unavailable.' });
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid vehicle order identifier.' });
  try {
    const order = await VehicleOrder.findById(req.params.id);
    if (!order) return res.status(404).json({ success: false, message: 'Vehicle order not found.' });
    const update = normalizeVehicleOrderUpdate(req.body);
    const previousStatus = order.status;
    const previousMessage = order.customerUpdate;
    const nextStatus = update.status || order.status;
    const nextMessage = update.customerUpdate === undefined ? order.customerUpdate : update.customerUpdate;
    order.set(update);
    if (nextStatus !== previousStatus || nextMessage !== previousMessage) {
      order.timeline.push({ status: nextStatus, message: nextMessage, createdAt: new Date() });
      if (order.timeline.length > 100) order.timeline = order.timeline.slice(-100);
    }
    await order.save();
    if (nextStatus !== previousStatus || nextMessage !== previousMessage) {
      await queueAdminAlert({
        type: 'vehicle_tracking_updated',
        reference: order.reference,
        subject: `Vehicle order progress updated — ${order.reference}`,
        message: `Manual vehicle order ${order.reference} was updated.\nVehicle: ${order.vehicle}\nStatus: ${nextStatus.replace(/_/g, ' ')}`
      });
    }
    res.json({ success: true, order });
  } catch (error) {
    const status = error.statusCode || (error.name === 'ValidationError' ? 400 : 500);
    if (status === 500) console.error('Admin vehicle order update error:', error);
    res.status(status).json({ success: false, message: status === 500 ? 'Unable to update vehicle order.' : error.message });
  }
});

router.get('/enquiries', async (req, res) => {
  if (!isDatabaseReady()) return res.status(503).json({ success: false, message: 'Database is unavailable.' });
  try {
    const filter = {};
    const status = String(req.query.status || 'all');
    if (status !== 'all') {
      if (!['new', 'contacted', 'closed'].includes(status)) {
        return res.status(400).json({ success: false, message: 'Enquiry status is not supported.' });
      }
      filter.status = status;
    }
    const search = String(req.query.search || '').trim().slice(0, 100);
    if (search) {
      const pattern = new RegExp(escapeRegex(search), 'i');
      filter.$or = [
        { reference: pattern }, { customerName: pattern },
        { phone: pattern }, { email: pattern }, { vehicleName: pattern },
        { customization: pattern }
      ];
    }
    const [enquiries, total] = await Promise.all([
      VehicleEnquiry.find(filter).sort({ createdAt: -1 }).limit(100).lean(),
      VehicleEnquiry.countDocuments(filter)
    ]);
    res.json({ success: true, enquiries, total });
  } catch (error) {
    console.error('Admin vehicle enquiry list error:', error);
    res.status(500).json({ success: false, message: 'Unable to load vehicle enquiries.' });
  }
});

router.patch('/enquiries/:id', async (req, res) => {
  if (!isDatabaseReady()) return res.status(503).json({ success: false, message: 'Database is unavailable.' });
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid enquiry identifier.' });
  try {
    const enquiry = await VehicleEnquiry.findById(req.params.id);
    if (!enquiry) return res.status(404).json({ success: false, message: 'Vehicle enquiry not found.' });
    enquiry.set(normalizeVehicleEnquiryUpdate(req.body));
    await enquiry.save();
    res.json({ success: true, enquiry });
  } catch (error) {
    const status = error.statusCode || (error.name === 'ValidationError' ? 400 : 500);
    if (status === 500) console.error('Admin vehicle enquiry update error:', error);
    res.status(status).json({ success: false, message: status === 500 ? 'Unable to update vehicle enquiry.' : error.message });
  }
});

router.get('/dashboard', async (_req, res) => {
  if (!isDatabaseReady()) return res.status(503).json({ success: false, message: 'Database is unavailable.' });
  try {
    const [products, outOfStock, missingImages, activeCampaigns, orderStatuses, recentOrders, newVehicleEnquiries, failedAdminAlerts] = await Promise.all([
      Product.countDocuments(),
      Product.countDocuments({ stock: 0 }),
      Product.countDocuments({ $or: [{ imageUrl: null }, { imageUrl: '' }, { imageUrl: { $exists: false } }] }),
      Product.countDocuments({ campaignType: 'percentage', campaignValue: { $gt: 0 } }),
      Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      Order.find().sort({ createdAt: -1 }).limit(8).select('customer total status createdAt paymentMethod').lean(),
      VehicleEnquiry.countDocuments({ status: 'new' }),
      AdminAlert.countDocuments({ status: 'failed' })
    ]);
    res.json({
      success: true,
      metrics: {
        products,
        outOfStock,
        missingImages,
        activeCampaigns,
        newVehicleEnquiries,
        failedAdminAlerts,
        orders: orderStatuses.reduce((result, row) => ({ ...result, [row._id]: row.count }), {})
      },
      recentOrders
    });
  } catch (error) {
    console.error('Admin dashboard error:', error);
    res.status(500).json({ success: false, message: 'Unable to load operations dashboard.' });
  }
});

router.get('/products', async (req, res) => {
  if (!isDatabaseReady()) return res.status(503).json({ success: false, message: 'Database is unavailable.' });
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
    const filter = {};
    const search = String(req.query.search || '').trim().slice(0, 100);
    if (search) {
      const pattern = new RegExp(escapeRegex(search), 'i');
      filter.$or = [
        { sku: pattern }, { name: pattern }, { title: pattern },
        { brand: pattern }, { category: pattern }
      ];
    }
    if (req.query.missingImage === 'true') {
      filter.$and = [
        ...(filter.$and || []),
        { $or: [{ imageUrl: null }, { imageUrl: '' }, { imageUrl: { $exists: false } }] }
      ];
    }
    if (req.query.stock === 'out') filter.stock = 0;
    if (req.query.stock === 'available') filter.stock = { $gt: 0 };

    const [total, products] = await Promise.all([
      Product.countDocuments(filter),
      Product.find(filter).select(PRODUCT_FIELDS).sort({ category: 1, brand: 1, title: 1 })
        .skip((page - 1) * limit).limit(limit).lean()
    ]);
    res.json({ success: true, page, limit, total, products });
  } catch (error) {
    console.error('Admin product list error:', error);
    res.status(500).json({ success: false, message: 'Unable to load products.' });
  }
});

router.patch('/products/:id', async (req, res) => {
  if (!isDatabaseReady()) return res.status(503).json({ success: false, message: 'Database is unavailable.' });
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid product identifier.' });
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ success: false, message: 'Product not found.' });
    product.set(normalizeProductUpdate(req.body, product));
    await product.save();
    res.json({ success: true, product });
  } catch (error) {
    const status = error.statusCode || (error.name === 'ValidationError' ? 400 : 500);
    if (status === 500) console.error('Admin product update error:', error);
    res.status(status).json({ success: false, message: status === 500 ? 'Unable to update product.' : error.message });
  }
});

router.post('/inventory/import', async (req, res) => {
  if (!isDatabaseReady()) return res.status(503).json({ success: false, message: 'Database is unavailable.' });
  try {
    const rows = normalizeStockRows(req.body?.rows);
    const existing = await Product.find({ sku: { $in: rows.map(row => row.sku) } }).select('sku').lean();
    const existingSkus = new Set(existing.map(product => product.sku));
    const applicableRows = rows.filter(row => existingSkus.has(row.sku));
    if (applicableRows.length) {
      await Product.bulkWrite(applicableRows.map(({ sku, stock }) => ({
        updateOne: {
          filter: { sku },
          update: { $set: { stock, inStock: stock > 0 } }
        }
      })));
    }
    res.json({
      success: true,
      updated: applicableRows.length,
      unknownSkus: rows.filter(row => !existingSkus.has(row.sku)).map(row => row.sku)
    });
  } catch (error) {
    const status = error.statusCode || 500;
    if (status === 500) console.error('Admin stock import error:', error);
    res.status(status).json({ success: false, message: status === 500 ? 'Unable to import stock.' : error.message });
  }
});

router.post('/products/:id/image-search', imageSearchLimit, async (req, res) => {
  if (!isDatabaseReady()) return res.status(503).json({ success: false, message: 'Database is unavailable.' });
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid product identifier.' });
  const apiKey = process.env.GOOGLE_CSE_API_KEY;
  const engineId = process.env.GOOGLE_CSE_ID;
  if (!apiKey || !engineId) {
    return res.status(503).json({
      success: false,
      message: 'Image search is not configured. Add GOOGLE_CSE_API_KEY and GOOGLE_CSE_ID to the backend environment.'
    });
  }

  try {
    const product = await Product.findById(req.params.id).select('sku brand name title').lean();
    if (!product) return res.status(404).json({ success: false, message: 'Product not found.' });
    const url = new URL('https://www.googleapis.com/customsearch/v1');
    url.search = new URLSearchParams({
      key: apiKey,
      cx: engineId,
      q: `${product.brand || ''} ${product.title || product.name} official product`.trim(),
      searchType: 'image',
      imgSize: 'large',
      safe: 'active',
      num: '8',
      fields: 'items(link,title,image(thumbnailLink,width,height))'
    }).toString();
    const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!response.ok) {
      console.error(`Google image search failed with HTTP ${response.status}.`);
      return res.status(502).json({ success: false, message: 'Image search provider returned an error.' });
    }
    const data = await response.json();
    const candidates = (data.items || []).flatMap(item => {
      try {
        const imageUrl = new URL(item.link);
        const width = Number(item.image?.width) || 0;
        const height = Number(item.image?.height) || 0;
        if (imageUrl.protocol !== 'https:' || imageUrl.href.length > 2048 || width < 500 || height < 500) return [];
        return [{
          url: imageUrl.href,
          title: String(item.title || '').slice(0, 240),
          thumbnail: item.image?.thumbnailLink || null,
          width,
          height
        }];
      } catch {
        return [];
      }
    });
    res.json({ success: true, sku: product.sku, candidates });
  } catch (error) {
    console.error('Admin image search error:', error);
    res.status(500).json({ success: false, message: 'Unable to search for product images.' });
  }
});

router.get('/orders', async (req, res) => {
  if (!isDatabaseReady()) return res.status(503).json({ success: false, message: 'Database is unavailable.' });
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 30));
    const filter = {};
    if (typeof req.query.status === 'string' && req.query.status !== 'all') filter.status = req.query.status;
    const [total, orders] = await Promise.all([
      Order.countDocuments(filter),
      Order.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit)
        .select('customer items total status paymentMethod shippingAddress createdAt')
        .populate('items.productId', 'name title sku').lean()
    ]);
    res.json({ success: true, page, limit, total, orders });
  } catch (error) {
    console.error('Admin order list error:', error);
    res.status(500).json({ success: false, message: 'Unable to load orders.' });
  }
});

router.patch('/orders/:id/status', async (req, res) => {
  if (!isDatabaseReady()) return res.status(503).json({ success: false, message: 'Database is unavailable.' });
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid order identifier.' });
  const allowedTransitions = {
    pending: 'confirmed',
    confirmed: 'shipped',
    shipped: 'delivered'
  };
  let session;
  let updatedOrder;
  try {
    session = await mongoose.startSession();
    await session.withTransaction(async () => {
      const order = await Order.findById(req.params.id).session(session);
      if (!order) throw Object.assign(new Error('Order not found.'), { statusCode: 404 });
      if (allowedTransitions[order.status] !== req.body?.status) {
        throw Object.assign(new Error('Only pending → confirmed → shipped → delivered transitions are allowed here.'), { statusCode: 409 });
      }

      if (req.body.status === 'confirmed') {
        await reserveBackorderedInventory(order, session);
      }

      order.status = req.body.status;
      await order.save({ session });
      updatedOrder = order;
    });
    await queueAdminAlert({
      type: 'shop_order_status',
      reference: updatedOrder._id.toString(),
      subject: `Shop order ${updatedOrder.status} — ${updatedOrder._id.toString().slice(-8)}`,
      message: `Shop order status changed to ${updatedOrder.status}.\nOrder reference: ${updatedOrder._id}\nReview order details in the authenticated admin dashboard.`
    });
    await updatedOrder.populate('items.productId', 'name title sku');
    res.json({ success: true, order: updatedOrder });
  } catch (error) {
    const status = error.statusCode || 500;
    if (status === 500) console.error('Admin order status update error:', error);
    res.status(status).json({
      success: false,
      message: status === 500 ? 'Unable to update order status.' : error.message
    });
  } finally {
    if (session) await session.endSession();
  }
});

async function reserveBackorderedInventory(order, session, productModel = Product) {
  const backorderedItems = order.items.filter(item => item.backorder || item.inventoryReserved === false);
  const reservedItems = [];

  for (const item of backorderedItems) {
    const product = await productModel.findOneAndUpdate(
      {
        _id: item.productId,
        isPublished: { $ne: false },
        productType: { $ne: 'digital' },
        stock: { $gte: item.quantity }
      },
      { $inc: { stock: -item.quantity } },
      { new: true, session }
    );
    if (!product) {
      throw Object.assign(
        new Error('Backordered items must be published and have sufficient on-hand stock before confirmation.'),
        { statusCode: 409 }
      );
    }
    if (Number(product.stock || 0) === 0) {
      await productModel.updateOne(
        { _id: product._id, stock: 0 },
        { $set: { inStock: false } },
        { session }
      );
    }
    reservedItems.push(item);
  }

  for (const item of reservedItems) {
    item.backorder = false;
    item.inventoryReserved = true;
  }
  order.inventoryReserved = order.items.some(item => item.inventoryReserved !== false);
}

router.normalizeProductUpdate = normalizeProductUpdate;
router.normalizeStockRows = normalizeStockRows;
router.reserveBackorderedInventory = reserveBackorderedInventory;
router.normalizeVehicleUpdate = normalizeVehicleUpdate;
router.normalizeVehicleOrderUpdate = normalizeVehicleOrderUpdate;
router.normalizeVehicleEnquiryUpdate = normalizeVehicleEnquiryUpdate;

module.exports = router;
