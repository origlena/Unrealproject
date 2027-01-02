import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import esbuild from 'esbuild';

const require = createRequire(import.meta.url);

async function loadPrintedCertModule() {
  const entry = `
    export * from './src/utils/printedCertificateOrder.ts';
    export { PRINTED_CERTIFICATE_PRICE_INR, PRINTED_CERTIFICATE_PRICE_LABEL, getSupportWhatsAppHref } from './src/config/brand.ts';
  `;
  const result = await esbuild.build({
    stdin: {
      contents: entry,
      resolveDir: process.cwd(),
      loader: 'ts',
    },
    bundle: true,
    platform: 'node',
    format: 'cjs',
    write: false,
    define: {
      'import.meta.env': JSON.stringify({}),
    },
  });

  const mod: { exports: any } = { exports: {} };
  const fn = new Function('require', 'module', 'exports', result.outputFiles[0].text);
  fn(require, mod, mod.exports);
  return mod.exports;
}

const VALID_CERT = {
  certificateId: 'CL-CERT-2027-AB12CD',
  studentNameSnapshot: 'Aarav Sen',
  projectNameSnapshot: 'Smart Auto Plant Watering System Kit',
  status: 'active',
  issuedAt: '2027-01-02T00:00:00.000Z',
};

test('exposes centralized printed certificate price constant equal to 149', async () => {
  const mod = await loadPrintedCertModule();
  assert.equal(mod.PRINTED_CERTIFICATE_PRICE_INR, 149);
  assert.equal(mod.PRINTED_CERTIFICATE_PRICE_LABEL, '₹149 including delivery');
});

test('gates Order Printed Certificate strictly to valid, non-revoked, issued certificates', async () => {
  const mod = await loadPrintedCertModule();
  assert.equal(mod.canOrderPrintedCertificate(VALID_CERT), true);
  assert.equal(mod.canOrderPrintedCertificate({ ...VALID_CERT, status: 'issued' }), true);
  assert.equal(mod.canOrderPrintedCertificate({ ...VALID_CERT, status: 'verified' }), true);

  assert.equal(mod.canOrderPrintedCertificate(null), false);
  assert.equal(mod.canOrderPrintedCertificate(undefined), false);
  assert.equal(mod.canOrderPrintedCertificate({ ...VALID_CERT, status: 'revoked' }), false);
  assert.equal(mod.canOrderPrintedCertificate({ ...VALID_CERT, status: 'pending' }), false);
  assert.equal(mod.canOrderPrintedCertificate({ ...VALID_CERT, status: 'draft' }), false);
  assert.equal(mod.canOrderPrintedCertificate({ ...VALID_CERT, status: 'incomplete' }), false);
  assert.equal(mod.canOrderPrintedCertificate({ ...VALID_CERT, certificateId: '' }), false);
  assert.equal(mod.canOrderPrintedCertificate({ ...VALID_CERT, issuedAt: '' }), false);
});

test('validates delivery form fields (required fields, Indian 10-digit phone with optional +91, 6-digit PIN)', async () => {
  const mod = await loadPrintedCertModule();

  // Empty fields
  const emptyRes = mod.validatePrintedCertificateOrder({
    fullName: '',
    address: '',
    phone: '',
    pincode: '',
  });
  assert.equal(emptyRes.valid, false);
  assert.ok(emptyRes.errors.fullName);
  assert.ok(emptyRes.errors.address);
  assert.ok(emptyRes.errors.phone);
  assert.ok(emptyRes.errors.pincode);

  // Invalid phone & PIN & short address
  const invalidRes = mod.validatePrintedCertificateOrder({
    fullName: 'Aarav Sen',
    address: 'Short',
    phone: '1234567890',
    pincode: '01234',
  });
  assert.equal(invalidRes.valid, false);
  assert.ok(invalidRes.errors.address);
  assert.ok(invalidRes.errors.phone);
  assert.ok(invalidRes.errors.pincode);

  // Valid with +91 prefix and spaces
  const validWithPrefix = mod.validatePrintedCertificateOrder({
    fullName: 'Aarav Sen',
    address: '12 Park Street, Near Metro Gate 2, Kolkata, West Bengal',
    phone: '+91 98765-43210',
    pincode: '700016',
  });
  assert.equal(validWithPrefix.valid, true);
  assert.equal(validWithPrefix.normalized.phone, '+91 9876543210');
  assert.equal(validWithPrefix.normalized.pincode, '700016');

  // Valid plain 10-digit phone
  const validPlain = mod.validatePrintedCertificateOrder({
    fullName: 'Priya Das',
    address: '45 Salt Lake Sector V, Bidhannagar, Kolkata, West Bengal',
    phone: '7679565807',
    pincode: '700091',
  });
  assert.equal(validPlain.valid, true);
  assert.equal(validPlain.normalized.phone, '+91 7679565807');
});

test('builds WhatsApp order URL to 917679565807 with all required details and price constant', async () => {
  const mod = await loadPrintedCertModule();

  const validation = mod.validatePrintedCertificateOrder({
    fullName: 'Aarav Sen',
    address: '12 Park Street, Near Metro Gate 2, Kolkata, West Bengal',
    phone: '+91 9876543210',
    pincode: '700016',
  });
  assert.equal(validation.valid, true);

  const href = mod.buildPrintedCertificateWhatsAppHref(VALID_CERT, validation.normalized);
  assert.ok(href, 'WhatsApp URL must be generated using support phone fallback');
  assert.ok(href.startsWith('https://wa.me/917679565807?text='), `Unexpected WhatsApp URL: ${href}`);

  const decoded = decodeURIComponent(href.split('?text=')[1]);
  assert.ok(decoded.includes('Printed Certificate Order'));
  assert.ok(decoded.includes('CL-CERT-2027-AB12CD'));
  assert.ok(decoded.includes('Aarav Sen'));
  assert.ok(decoded.includes('Smart Auto Plant Watering System Kit'));
  assert.ok(decoded.includes(mod.PRINTED_CERTIFICATE_PRICE_LABEL));
  assert.ok(decoded.includes('12 Park Street, Near Metro Gate 2, Kolkata, West Bengal'));
  assert.ok(decoded.includes('700016'));
  assert.ok(decoded.includes('+91 9876543210'));
});
