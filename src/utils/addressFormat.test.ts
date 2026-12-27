import test from 'node:test';
import assert from 'node:assert/strict';
import { formatAddressDisplayLabel, formatAddressOneLine } from './addressFormat';

test('formatAddressOneLine strips trailing commas/whitespace and prevents double commas', () => {
  const formatted = formatAddressOneLine({
    addressLine1: 'Flat 402, Sunshine Residency, ',
    addressLine2: ' , ',
    landmark: 'City Centre,',
    city: 'Kolkata,',
    state: ' West Bengal ,',
    pincode: ' 700091 ',
  });

  assert.equal(
    formatted,
    'Flat 402, Sunshine Residency, Near City Centre, Kolkata, West Bengal - 700091'
  );
  assert.equal(formatted.includes(',,'), false);
});

test('formatAddressOneLine avoids repeating city right next to itself', () => {
  assert.equal(
    formatAddressOneLine({
      addressLine1: 'Block BF 12',
      addressLine2: 'Salt Lake, Kolkata,',
      city: 'Kolkata',
      state: 'West Bengal',
      pincode: '700064',
    }),
    'Block BF 12, Salt Lake, Kolkata, West Bengal - 700064'
  );

  assert.equal(
    formatAddressOneLine({
      addressLine1: '21B Park Street, kolkata ',
      addressLine2: '',
      city: 'Kolkata',
      state: 'West Bengal',
      pincode: '700016',
    }),
    '21B Park Street, kolkata, West Bengal - 700016'
  );

  assert.equal(
    formatAddressOneLine({
      addressLine1: '14 Bidhan Sarani',
      addressLine2: 'New Kolkata Township',
      city: 'Kolkata',
      state: 'West Bengal',
      pincode: '700006',
    }),
    '14 Bidhan Sarani, New Kolkata Township, Kolkata, West Bengal - 700006'
  );
});

test('formatAddressOneLine preserves Near prefix without duplicating it and handles missing pincode', () => {
  assert.equal(
    formatAddressOneLine({
      addressLine1: '12 Main Rd',
      landmark: 'Near Metro Station',
      city: 'Howrah',
      state: 'West Bengal',
      pincode: '',
    }),
    '12 Main Rd, Near Metro Station, Howrah, West Bengal'
  );
});

test('formatAddressDisplayLabel resolves custom label when Other is chosen', () => {
  assert.equal(formatAddressDisplayLabel({ label: 'Other', customLabel: ' Robotics Lab ' }), 'Robotics Lab');
  assert.equal(formatAddressDisplayLabel({ label: 'Hostel', customLabel: 'Ignored' }), 'Hostel');
});
