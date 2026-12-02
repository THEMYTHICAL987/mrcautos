const assert = require('node:assert/strict');
const test = require('node:test');
const Vehicle = require('../models/Vehicle');
const Product = require('../models/Product');

test('keeps automotive specifications separate from beauty product fields', () => {
  for (const field of [
    'make', 'model', 'year', 'trim', 'VIN', 'registrationNumber', 'mileage',
    'fuelType', 'transmission', 'engineSize', 'bodyType', 'color',
    'interiorColor', 'price', 'originalPrice', 'location', 'condition',
    'availabilityStatus', 'inspectionReport', 'warranty', 'batteryRangeKm',
    'motorPowerKw', 'steeringSide', 'supplyType', 'priceIsFixed',
    'pricingNotes', 'availabilityConfirmedAt'
  ]) {
    assert.ok(Vehicle.schema.path(field), `Vehicle is missing ${field}`);
  }

  assert.equal(Product.schema.path('make'), undefined);
  assert.equal(Product.schema.path('size').instance, 'String');
});

test('vehicle inventory defaults to unpublished and available by request', () => {
  const vehicle = new Vehicle({
    make: 'Wuling',
    model: 'Bingo EV',
    year: 2025
  });

  assert.equal(vehicle.availabilityStatus, 'available_by_request');
  assert.equal(vehicle.publicationStatus, 'draft');
  assert.equal(vehicle.validateSync(), undefined);
});

test('vehicle availability and publication values are constrained', () => {
  const vehicle = new Vehicle({
    make: 'XPeng',
    model: 'Example',
    year: 2025,
    availabilityStatus: 'sold-but-not-really',
    publicationStatus: 'live'
  });
  const error = vehicle.validateSync();

  assert.equal(error.errors.availabilityStatus.kind, 'enum');
  assert.equal(error.errors.publicationStatus.kind, 'enum');
});

test('VIN and registration values are normalized for vehicle records', () => {
  const vehicle = new Vehicle({
    make: 'AION',
    model: 'Example',
    year: 2025,
    VIN: '  abc123  ',
    registrationNumber: ' dhaka-01  '
  });

  assert.equal(vehicle.VIN, 'ABC123');
  assert.equal(vehicle.registrationNumber, 'DHAKA-01');
});
