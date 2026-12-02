const assert = require('node:assert/strict');
const test = require('node:test');
const Vehicle = require('../models/Vehicle');
const VehicleOrder = require('../models/VehicleOrder');
const VehicleEnquiry = require('../models/VehicleEnquiry');
const adminRoutes = require('../routes/admin');
const vehicleEnquiryRoutes = require('../routes/vehicleEnquiries');
const vehicleOrderRoutes = require('../routes/vehicleOrders');

test('normalizes vehicle listing fields and accepts only known status values', () => {
  const update = adminRoutes.normalizeVehicleUpdate({
    make: ' XPeng ',
    model: ' G6 ',
    year: '2025',
    price: '4200000',
    availabilityStatus: 'in_stock',
    publicationStatus: 'published',
    imageUrl: 'https://example.com/car.jpg',
    features: 'Panoramic roof\n360 camera'
  });

  assert.deepEqual(update, {
    make: 'XPeng',
    model: 'G6',
    year: 2025,
    price: 4200000,
    availabilityStatus: 'in_stock',
    publicationStatus: 'published',
    image: 'https://example.com/car.jpg',
    images: [{ url: 'https://example.com/car.jpg' }],
    features: ['Panoramic roof', '360 camera']
  });
  assert.throws(
    () => adminRoutes.normalizeVehicleUpdate({ publicationStatus: 'live' }),
    /publicationStatus is not supported/
  );
  assert.throws(
    () => adminRoutes.normalizeVehicleUpdate({ imageUrl: 'http://example.com/car.jpg' }),
    /HTTPS/
  );
});

test('validates fixed prices, vehicle sourcing specs, and scope before marking a listing fixed', () => {
  const update = adminRoutes.normalizeVehicleUpdate({
    price: '4200000',
    priceIsFixed: true,
    pricingNotes: 'Includes vehicle and shipping; excludes local registration.',
    batteryRangeKm: '510',
    motorPowerKw: '150.5',
    steeringSide: 'RHD',
    supplyType: 'export_stock'
  });

  assert.equal(update.priceIsFixed, true);
  assert.equal(update.batteryRangeKm, 510);
  assert.equal(update.motorPowerKw, 150.5);
  assert.equal(update.steeringSide, 'RHD');
  assert.equal(update.supplyType, 'export_stock');
  assert.throws(
    () => adminRoutes.normalizeVehicleUpdate({ price: '1000', priceIsFixed: true }),
    /fixed price requires/
  );
  assert.throws(
    () => adminRoutes.normalizeVehicleUpdate({ steeringSide: 'sideways' }),
    /steeringSide is not supported/
  );
  assert.throws(
    () => adminRoutes.normalizeVehicleUpdate({ batteryRangeKm: '5.5' }),
    /batteryRangeKm must be/
  );
});

test('normalizes vehicle photo galleries and accepts only secure hosted video URLs', () => {
  const media = adminRoutes.normalizeVehicleUpdate({
    imageUrls: ' https://example.com/front.jpg \nhttps://example.com/interior.jpg ',
    videoUrl: 'https://cdn.example.com/walkaround.mp4'
  });

  assert.deepEqual(media, {
    images: [
      { url: 'https://example.com/front.jpg' },
      { url: 'https://example.com/interior.jpg' }
    ],
    image: 'https://example.com/front.jpg',
    videoUrl: 'https://cdn.example.com/walkaround.mp4'
  });
  assert.throws(
    () => adminRoutes.normalizeVehicleUpdate({ videoUrl: 'http://example.com/walkaround.mp4' }),
    /HTTPS/
  );
  assert.throws(
    () => adminRoutes.normalizeVehicleUpdate({ imageUrls: ['https://example.com/photo.jpg', 'http://example.com/unsafe.jpg'] }),
    /HTTPS/
  );
  assert.equal(Vehicle.schema.path('videoUrl').instance, 'String');
});

test('requires a customer and vehicle for a manual tracking record', () => {
  assert.deepEqual(
    adminRoutes.normalizeVehicleOrderUpdate({
      customerName: '  Sam Lee ',
      vehicle: 'XPeng G6',
      supplier: 'Factory A',
      supplyType: 'factory_order',
      fixedPrice: '4500000',
      status: 'order_received',
      customerUpdate: 'Supplier confirmed the order.'
    }, { creating: true }),
    {
      customerName: 'Sam Lee',
      vehicle: 'XPeng G6',
      supplier: 'Factory A',
      supplyType: 'factory_order',
      fixedPrice: 4500000,
      status: 'order_received',
      customerUpdate: 'Supplier confirmed the order.'
    }
  );
  assert.throws(
    () => adminRoutes.normalizeVehicleOrderUpdate({ customerName: 'Sam' }, { creating: true }),
    /Customer, vehicle, assigned supplier\/channel, and agreed fixed total are required/
  );
  assert.deepEqual(
    adminRoutes.normalizeVehicleOrderUpdate({
      supplier: 'Factory A',
      supplyType: 'factory_order',
      fixedPrice: '4500000',
      customerRequirements: 'RHD, EV, at least 500 km range',
      customization: 'Black interior'
    }),
    {
      supplier: 'Factory A',
      supplyType: 'factory_order',
      fixedPrice: 4500000,
      customerRequirements: 'RHD, EV, at least 500 km range',
      customization: 'Black interior'
    }
  );
  assert.throws(
    () => adminRoutes.normalizeVehicleOrderUpdate({ supplyType: 'unknown' }),
    /Supplier channel is not supported/
  );
  assert.throws(
    () => adminRoutes.normalizeVehicleOrderUpdate({ status: 'payment_received' }),
    /Order status is not supported/
  );
});

test('tracking access codes are hashed and public tracking omits customer and supplier data', () => {
  const trackingCode = 'private-customer-code';
  const storedHash = vehicleOrderRoutes.hashTrackingCode(trackingCode);
  const view = vehicleOrderRoutes.safeTrackingView({
    reference: 'MRC-123456789ABC',
    trackingTokenHash: storedHash,
    customerName: 'Sam Lee',
    customerContact: 'sam@example.com',
    supplier: 'Private supplier',
    internalNote: 'Do not expose',
    vehicle: 'XPeng G6',
    status: 'in_transit',
    customerUpdate: 'Vehicle is on the way.',
    estimatedDelivery: null,
    updatedAt: new Date('2026-01-02T00:00:00Z'),
    timeline: [{
      status: 'in_transit',
      message: 'Vehicle is on the way.',
      createdAt: new Date('2026-01-02T00:00:00Z')
    }]
  });

  assert.equal(storedHash.length, 64);
  assert.equal(storedHash, vehicleOrderRoutes.hashTrackingCode(trackingCode));
  assert.notEqual(storedHash, trackingCode);
  assert.equal(view.status, 'on_the_way');
  assert.equal(view.statusLabel, 'On the way to you');
  assert.equal(view.timeline[0].status, 'on_the_way');
  assert.equal(view.timeline[0].statusLabel, 'On the way to you');
  assert.equal('customerName' in view, false);
  assert.equal('customerContact' in view, false);
  assert.equal('supplier' in view, false);
  assert.equal('internalNote' in view, false);
  assert.equal('trackingTokenHash' in view, false);
});

test('validates customer enquiry details and consent before storage', () => {
  const enquiry = vehicleEnquiryRoutes.normalizeEnquiry({
    customerName: '  Sam Lee ',
    phone: '+880 1712-345678',
    email: 'SAM@example.com',
    message: 'Is this car available?',
    vehicleId: '507f1f77bcf86cd799439011',
    consent: true
  });

  assert.deepEqual(enquiry, {
    customerName: 'Sam Lee',
    phone: '+880 1712-345678',
    email: 'sam@example.com',
    message: 'Is this car available?',
    customization: '',
    vehicleId: '507f1f77bcf86cd799439011'
  });
  const customizedEnquiry = vehicleEnquiryRoutes.normalizeEnquiry({
    customerName: 'Sam',
    phone: '1234567890',
    customization: 'Request a different wheel set',
    consent: true
  });
  assert.equal(customizedEnquiry.customization, 'Request a different wheel set');
  assert.throws(
    () => vehicleEnquiryRoutes.normalizeEnquiry({ customerName: 'Sam', phone: '1234567890' }),
    /agree to be contacted/
  );
  assert.throws(
    () => vehicleEnquiryRoutes.normalizeEnquiry({ customerName: 'Sam', phone: 'not-a-phone', consent: true }),
    /valid phone number/
  );
  assert.throws(
    () => vehicleEnquiryRoutes.normalizeEnquiry({
      customerName: 'Sam', phone: '1234567890', email: 'not-an-email', consent: true
    }),
    /valid email address/
  );
  assert.throws(
    () => vehicleEnquiryRoutes.normalizeEnquiry({
      customerName: 'Sam', phone: '1234567890', message: 'x'.repeat(1501), consent: true
    }),
    /1,500 characters/
  );
  assert.throws(
    () => vehicleEnquiryRoutes.normalizeEnquiry({
      customerName: 'Sam', phone: '1234567890', customization: 'x'.repeat(1501), consent: true
    }),
    /Customization requests/
  );
});

test('enquiries constrain follow-up states and keep private notes admin-only', () => {
  assert.deepEqual(
    adminRoutes.normalizeVehicleEnquiryUpdate({ status: 'contacted', adminNote: 'Called the customer.' }),
    { status: 'contacted', adminNote: 'Called the customer.' }
  );
  assert.throws(
    () => adminRoutes.normalizeVehicleEnquiryUpdate({ status: 'sent' }),
    /status must be new, contacted, or closed/
  );
  assert.throws(
    () => adminRoutes.normalizeVehicleEnquiryUpdate({ adminNote: 'x'.repeat(2001) }),
    /2,000 characters/
  );
  assert.equal(VehicleEnquiry.schema.path('adminNote').instance, 'String');
  assert.equal(VehicleEnquiry.schema.path('consentedAt').isRequired, true);
});

test('vehicle tracking model keeps statuses constrained and secrets out of default queries', () => {
  const order = new VehicleOrder({
    reference: 'MRC-123456789ABC',
    trackingTokenHash: 'a'.repeat(64),
    customerName: 'Sam Lee',
    vehicle: 'XPeng G6',
    status: 'unknown'
  });

  assert.ok(order.validateSync().errors.status);
  assert.equal(VehicleOrder.schema.path('trackingTokenHash').options.select, false);
});

test('maps legacy vehicle tracking statuses to the compact customer milestones', async () => {
  const order = new VehicleOrder({
    reference: 'MRC-LEGACY1234',
    trackingTokenHash: 'b'.repeat(64),
    customerName: 'Sam Lee',
    vehicle: 'XPeng G6',
    status: 'in_transit',
    timeline: [{ status: 'arrived', message: 'Arrived at port.' }]
  });

  await order.validate();
  assert.equal(order.status, 'on_the_way');
  assert.equal(order.timeline[0].status, 'delivered_to_port');
});
