import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildCenterWatermarkRings,
  buildGuillocheFramePaths,
  buildStarburstRings,
  composeCertificateBodyClause,
  DEFAULT_CERTIFICATE_BODY,
  DEFAULT_CERTIFICATE_TITLE,
  resolveCertificateDisplayFields,
  resolveRecipientFontSize,
  resolveRegistryLabel,
  splitCertificateTitle,
} from './certificateGuilloche';

test('generates valid purple-gold guilloche paths, starbursts, and center watermark rings', () => {
  const geo = buildGuillocheFramePaths();
  assert.ok(geo.purpleWaves.length >= 10);
  assert.ok(geo.goldWaves.length >= 6);
  assert.equal(geo.sideLobesPurple.length, 8);
  assert.equal(geo.sideLobesGold.length, 6);
  assert.equal(geo.cornerRosettes.length, 8);
  for (const p of geo.purpleWaves) {
    assert.ok(p.startsWith('M'));
  }

  const wm = buildCenterWatermarkRings();
  assert.equal(wm.length, 6);
  for (const r of wm) {
    assert.ok(r.endsWith('Z'));
  }

  const star = buildStarburstRings(98, 96);
  assert.equal(star.outerGold.split(' ').length, 16);
  assert.equal(star.corePurple.split(' ').length, 16);
});

test('auto-scales recipient name font size, registry label, and resolves 1-or-2 signatories cleanly', () => {
  assert.equal(resolveRecipientFontSize('Aarav Patel'), 54);
  assert.equal(resolveRecipientFontSize('Rohan Chatterjee-Sen Gupta'), 46);
  assert.equal(resolveRecipientFontSize('Ananya Subramanian Venkatraman'), 40);
  assert.equal(resolveRecipientFontSize('A Very Long Student Full Name Exceeding 42 Characters'), 28);

  assert.equal(
    resolveRegistryLabel('ESP32 Smart Plant Guardian & Soil Analytics Kit', 'IoT & Automation'),
    'IOT & AUTOMATION REGISTRY'
  );
  assert.equal(resolveRegistryLabel('Arduino Ultrasonic Radar'), 'ARDUINO ULTRASONIC RADAR');

  // Dual signatory record
  const twoSig = resolveCertificateDisplayFields({
    certificateId: 'CL-CERT-2026-AB12CD',
    studentNameSnapshot: 'Aarav Patel',
    projectNameSnapshot: 'ESP32 Smart Plant Guardian Kit',
    issuedAt: '2026-07-10T10:00:00.000Z',
    skills: ['Circuit Design', 'ESP32 Firmware', 'Soil Sensor Calibration'],
    signatory1: {
      id: 'signatory_1',
      name: 'Jarjish Alam',
      title: 'Founder',
      designation: 'Founder',
      organization: 'CraftoLearn by Origlena',
      signatureUrl: '',
      enabled: true,
    },
    signatory2: {
      id: 'signatory_2',
      name: 'Co-Evaluator Test',
      title: 'Mentor',
      designation: 'Mentor',
      organization: 'CraftoLearn by Origlena',
      signatureUrl: '',
      enabled: true,
    },
  });

  assert.equal(twoSig.certificateId, 'CL-CERT-2026-AB12CD');
  assert.equal(twoSig.signatories.length, 2);
  assert.equal(twoSig.verificationUrl, 'https://www.craftolearn.in/verify-certificate/CL-CERT-2026-AB12CD');
  assert.equal(twoSig.microVerifyUrl, 'craftolearn.in/verify/CL-CERT-2026-AB12CD');
  assert.equal(twoSig.issueYear, 2026);
  assert.equal(twoSig.skills.length, 3);

  // Single signatory record (when signatory2 blank/disabled)
  const oneSig = resolveCertificateDisplayFields({
    certificateId: 'ORI-CERT-2025-XYZ999',
    recipientName: 'Diya Sen',
    projectTitle: 'Arduino Ultrasonic Radar',
    issuedAt: '2025-11-18T12:00:00.000Z',
    signatory1: {
      id: 'signatory_1',
      name: 'Jarjish Alam',
      title: 'Founder',
      designation: 'Founder',
      signatureUrl: '',
      enabled: true,
    },
    signatory2: {
      id: 'signatory_2',
      name: '',
      title: '',
      designation: '',
      signatureUrl: '',
      enabled: false,
    },
  });

  assert.equal(oneSig.signatories.length, 1);
  assert.equal(oneSig.signatories[0].name, 'Jarjish Alam');
  assert.equal(oneSig.recipientName, 'Diya Sen');
  assert.equal(oneSig.projectTitle, 'Arduino Ultrasonic Radar');
  assert.equal(oneSig.issuerName, 'CraftoLearn (by Origlena)');
});

test('CertificateTemplate has zero placeholder strings, zero text clipping, and index.html loads Google Fonts with crossorigin', () => {
  const templatePath = path.resolve(process.cwd(), 'src/components/certificate/CertificateTemplate.tsx');
  const source = fs.readFileSync(templatePath, 'utf8');

  const forbiddenTokens = [
    'Claudia Alves',
    'Borcelle',
    'Avery Davis',
    'Public Speaking Contest',
    'VERBTED',
    'oklch(',
    'bg-clip-text',
    'backdrop-blur',
    'border-image',
    'willChange',
    'WebkitLineClamp',
    'overflow-hidden',
    'line-clamp',
    'textOverflow',
  ];

  for (const token of forbiddenTokens) {
    assert.ok(!source.includes(token), `Forbidden token "${token}" found in CertificateTemplate.tsx`);
  }

  const indexHtmlPath = path.resolve(process.cwd(), 'index.html');
  const html = fs.readFileSync(indexHtmlPath, 'utf8');
  assert.ok(
    html.includes('fonts.googleapis.com/css2') && html.includes('crossorigin="anonymous"'),
    'index.html Google Fonts stylesheet link must include crossorigin="anonymous"'
  );
});

test('resolves approved Certificate of Achievement copy, respects admin settings, and prevents duplicate words', () => {
  assert.equal(DEFAULT_CERTIFICATE_TITLE, 'Certificate of Achievement');
  assert.equal(DEFAULT_CERTIFICATE_BODY, 'successfully built and completed');

  assert.deepEqual(splitCertificateTitle(''), {
    fullTitle: 'Certificate of Achievement',
    heading: 'Certificate',
    subtitle: 'of Achievement',
  });
  assert.deepEqual(splitCertificateTitle('Certificate of Excellence'), {
    fullTitle: 'Certificate of Excellence',
    heading: 'Certificate',
    subtitle: 'of Excellence',
  });
  assert.deepEqual(splitCertificateTitle('STEM Builder Award'), {
    fullTitle: 'STEM Builder Award',
    heading: 'STEM Builder Award',
    subtitle: '',
  });

  // Deduplication checks
  assert.equal(composeCertificateBodyClause('successfully built and completed'), 'successfully built and completed');
  assert.equal(composeCertificateBodyClause('successfully built and completed.'), 'successfully built and completed');
  assert.equal(
    composeCertificateBodyClause('This is to certify that successfully built and completed [Project Name].'),
    'successfully built and completed'
  );
  assert.equal(
    composeCertificateBodyClause('has been awarded this certificate in recognition of successfully building and completing'),
    'successfully building and completing'
  );

  // Admin settings override certificate record & defaults
  const resolvedDefault = resolveCertificateDisplayFields({
    certificateId: 'CL-CERT-2027-SIMPLE',
    studentNameSnapshot: 'Priya Das',
    projectNameSnapshot: 'Smart Auto Plant Watering System Kit',
    issuedAt: '2027-01-02T00:00:00.000Z',
  });
  assert.equal(resolvedDefault.certificateTitle, 'Certificate of Achievement');
  assert.equal(resolvedDefault.titleHeading, 'Certificate');
  assert.equal(resolvedDefault.titleSubtitle, 'of Achievement');
  assert.equal(resolvedDefault.bodyStatement, 'successfully built and completed');

  const resolvedCustom = resolveCertificateDisplayFields(
    {
      certificateId: 'CL-CERT-2027-ADMIN',
      studentNameSnapshot: 'Rohan Roy',
      projectNameSnapshot: 'Ultrasonic Parking Assistant',
      certificateTitle: 'Old Record Title',
      bodyStatement: 'old record body',
      issuedAt: '2027-01-02T00:00:00.000Z',
    },
    {
      settings: {
        certificateTitle: 'Certificate of Merit',
        bodyStatement: 'designed, built and tested',
        signatory1: { id: 'signatory_1', name: 'Jarjish Alam', designation: 'Founder', title: 'Founder', signatureUrl: '', enabled: true },
        signatory2: { id: 'signatory_2', name: '', designation: '', title: '', signatureUrl: '', enabled: false },
      },
    }
  );
  assert.equal(resolvedCustom.certificateTitle, 'Certificate of Merit');
  assert.equal(resolvedCustom.titleSubtitle, 'of Merit');
  assert.equal(resolvedCustom.bodyStatement, 'designed, built and tested');
});
