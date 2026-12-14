// Run with: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const K = require('../src/kyb.js');
const D = require('../src/data.js');

// ---------- matcher ----------

test('ratio matches rapidfuzz on known pairs', () => {
  assert.equal(K.ratio('abc', 'abc'), 100);
  assert.equal(Math.round(K.ratio('marina velkova', 'marina velkva') * 100) / 100, 96.3);
  assert.equal(K.tokenSortRatio('lucia monteverde', 'monteverde lucia'), 100);
});

test('normalize drops titles, accents and punctuation, and transliterates Cyrillic', () => {
  assert.equal(K.normalize('Dr. Lucía Monteverde'), 'lucia monteverde');
  assert.equal(K.normalize('Марина Велкова'), 'marina velkova');
  assert.equal(K.normalize('  '), '');
});

test('date of birth uses only the precision available and never clears on missing', () => {
  assert.equal(K.dobRelation('1980-04', ['1980-04-12']), 'compatible_month_or_day');
  assert.equal(K.dobRelation('1980', ['1980-04-12']), 'compatible_year');
  assert.equal(K.dobRelation('1990-04', ['1980-04-12']), 'conflict');
  assert.equal(K.dobRelation(null, ['1980-04-12']), 'unknown');
});

// Labelled cases from beneficial-ownership-sanctions-screening (fictional).
const CASES = [
  ['Marina Velkova','1980-04','T01'],['Марина Велкова',null,'T01'],['Marina Velkva','1980','T01'],['Arun Devkar','1972-11','T02'],
  ['A Devkar',null,'T02'],['Arun Dvkr',null,'T02'],['Lucia Monteverde','1987-06','T03'],['Monteverde Lucia',null,'T03'],
  ['Luo Jin',null,'T04'],['罗晋',null,'T04'],['Nabeel Farouqi','1965','T05'],['Nabil Farqi',null,'T05'],['E Sorvino',null,'T06'],
  ['Elena Sorvino','1991-09','T06'],['Marina Velkova','1990-04',null],['Arun Devkar','1972-12',null],['Lucia Monteverde',null,null],
  ['Jin Luo','1995',null],['Nabil Farouqi','1985',null],['Elena Sorvino','1991-08',null],['Marie Velkov',null,null],['Arun Devar',null,null],
  ['Lucia Montverde','1970',null],['Nabil Farook',null,null],['Oscar Belen','1982',null],['Nora Whitlock',null,null],
  ['Anya Redwood',null,null],['Thomas Wexford','1990',null]];

function confusion(th) {
  let tp = 0, fp = 0, fn = 0, tn = 0;
  for (const [name, dob, id] of CASES) {
    const hit = K.screen({ name, dob }, D.SANCTIONS, th).hits.length > 0;
    if (id) hit ? tp++ : fn++; else hit ? fp++ : tn++;
  }
  return { tp, fp, fn, tn };
}

test('threshold results equal the Python prototype report', () => {
  // Expected values are copied from outputs/demo_report.json in the Python repo.
  assert.deepEqual(confusion(70), { tp: 14, fp: 10, fn: 0, tn: 4 });
  assert.deepEqual(confusion(80), { tp: 14, fp: 9, fn: 0, tn: 5 });
  assert.deepEqual(confusion(85), { tp: 14, fp: 3, fn: 0, tn: 11 });
  assert.deepEqual(confusion(90), { tp: 14, fp: 3, fn: 0, tn: 11 });
  assert.deepEqual(confusion(95), { tp: 12, fp: 3, fn: 2, tn: 11 });
});

test('a blank name is insufficient identity, not a clearance', () => {
  assert.equal(K.screen({ name: '  ' }, D.SANCTIONS).status, 'INSUFFICIENT_IDENTITY');
});

// ---------- ownership ----------

test('ownership flows through a holding company', () => {
  const r = K.rollUpOwnership('ON-2002', D.REGISTRY);
  const marina = r.people.find(p => p.name === 'Marina Velkova');
  assert.equal(marina.pct, 70);
  assert.deepEqual(r.significant.map(p => p.name).sort(), ['Marina Velkova', 'Sam Torres']);
  assert.equal(r.issues.length, 0);
});

test('paths to the same person add up', () => {
  const reg = { R: { owners: [{ type: 'company', id: 'X', pct: 50 }, { type: 'company', id: 'Y', pct: 50 }] },
    X: { owners: [{ type: 'person', name: 'Ana Ruiz', pct: 30 }] }, Y: { owners: [{ type: 'person', name: 'Ana Ruiz', pct: 30 }] } };
  const r = K.rollUpOwnership('R', reg);
  assert.equal(r.people[0].pct, 30);
  assert.equal(r.people[0].paths.length, 2);
});

test('no one at 25% means no significant owners', () => {
  assert.equal(K.rollUpOwnership('ON-3004', D.REGISTRY).significant.length, 0);
});

test('circular and missing ownership are reported, not dropped', () => {
  assert.ok(K.rollUpOwnership('ON-4005', D.REGISTRY).issues.some(i => i.type === 'circular_ownership'));
  assert.ok(K.rollUpOwnership('ON-5007', D.REGISTRY).issues.some(i => i.type === 'missing_record'));
});

test('depth limit is reported', () => {
  const reg = {};
  for (let i = 0; i < 8; i++) reg['C' + i] = { owners: [{ type: 'company', id: 'C' + (i + 1), pct: 100 }] };
  reg.C8 = { owners: [{ type: 'person', name: 'Deep Owner', pct: 100 }] };
  assert.ok(K.rollUpOwnership('C0', reg, 4).issues.some(i => i.type === 'depth_limit'));
});

// ---------- document check ----------

test('document fields are read and compared', () => {
  const doc = K.extractDocumentFields(D.articlesFor('ON-1001'));
  assert.equal(doc.legalName, 'Maple Ridge Bakery Inc.');
  assert.deepEqual(doc.directors, ['Priya Nair', 'Daniel Okafor']);
  const ok = K.compareDocument({ legalName: 'Maple Ridge Bakery Inc.', corporationNumber: 'ON-1001', directors: ['Daniel Okafor', 'Priya Nair'] }, doc);
  assert.equal(ok.consistent, true);
  const bad = K.compareDocument({ legalName: 'Maple Ridge Bakery Inc.', corporationNumber: 'ON-1002', directors: ['Priya Nair'] }, doc);
  assert.deepEqual(bad.mismatches, ['corporation number', 'directors']);
});

// ---------- routing ----------

const screenAll = people => people.map(p => ({ person: p, result: K.screen(p, D.SANCTIONS) }));

test('clean registry business opens without a document', () => {
  const ownership = K.rollUpOwnership('ON-1001', D.REGISTRY);
  const d = K.decide({ ownership, screening: screenAll(ownership.significant), editedPrefill: false, documentCheck: null, registryFound: true });
  assert.equal(d.outcome, 'AUTO_APPROVED');
});

test('hidden owner who resembles a listed name goes to a reviewer', () => {
  const ownership = K.rollUpOwnership('ON-2002', D.REGISTRY);
  const d = K.decide({ ownership, screening: screenAll(ownership.significant), editedPrefill: false, documentCheck: null, registryFound: true });
  assert.equal(d.outcome, 'MANUAL_REVIEW');
  assert.match(d.reasons[0], /Marina Velkova/);
});

test('edited prefill asks for a document, and a matching one then opens the account', () => {
  const ownership = K.rollUpOwnership('ON-6008', D.REGISTRY);
  const screening = screenAll(ownership.significant);
  assert.equal(K.decide({ ownership, screening, editedPrefill: true, documentCheck: null, registryFound: true }).outcome, 'DOCUMENT_REQUIRED');
  const doc = K.extractDocumentFields(D.articlesFor('ON-6008', { legalName: 'Riverside Dental Group Incorporated' }));
  const check = K.compareDocument({ legalName: 'Riverside Dental Group Incorporated', corporationNumber: 'ON-6008', directors: ['Hannah Kim', 'Marcus Reid'] }, doc);
  assert.equal(K.decide({ ownership, screening, editedPrefill: true, documentCheck: check, registryFound: true }).outcome, 'AUTO_APPROVED');
});

test('circular ownership goes to a reviewer even with clean screening', () => {
  const ownership = K.rollUpOwnership('ON-4005', D.REGISTRY);
  assert.equal(K.decide({ ownership, screening: screenAll(ownership.significant), editedPrefill: false, documentCheck: null, registryFound: true }).outcome, 'MANUAL_REVIEW');
});

// ---------- funnel maths ----------

test('funnel counts distinct sessions per step', () => {
  const ev = [{ session: 1, step: 'a', type: 'view' }, { session: 1, step: 'a', type: 'view' }, { session: 1, step: 'a', type: 'complete' }, { session: 2, step: 'a', type: 'view' }];
  assert.deepEqual(K.funnel(ev, ['a'])[0], { step: 'a', viewed: 2, completed: 1, rate: 0.5 });
});

test('two-proportion test behaves at the edges', () => {
  assert.ok(K.twoProportionTest(500, 1000, 500, 1000).pValue > 0.99);
  assert.ok(K.twoProportionTest(500, 1000, 600, 1000).pValue < 0.001);
  assert.ok(Math.abs(K.normalCdf(1.96) - 0.975) < 0.001);
});

// ---------- parity with the Python prototype, case by case ----------

test('every case and target scores the same as the Python prototype', () => {
  const { rows } = require('./python_scores.json');
  const byId = Object.fromEntries(D.SANCTIONS.map(t => [t.id, t]));
  assert.equal(rows.length, 28 * 6);
  // Known, documented difference: Python transliterates Chinese characters and gives low partial
  // scores against unrelated Latin names; this port only matches Chinese against a Chinese alias.
  // Every such pair is far below the threshold on both sides, so no screening outcome changes.
  let exact = 0, knownDiff = 0;
  for (const r of rows) {
    const js = K.score({ name: r.name, dob: r.dob }, byId[r.target]);
    assert.equal(js.dobEvidence, r.dob_evidence, `${r.name} vs ${r.target} date evidence`);
    if (Math.abs(js.score - r.score) < 0.01) { exact++; continue; }
    assert.ok(/\p{Script=Han}/u.test(r.name), `${r.name} vs ${r.target}: js ${js.score}, python ${r.score}`);
    assert.ok(js.score < 85 && r.score < 85, 'difference must not cross the threshold');
    knownDiff++;
  }
  assert.equal(exact, 163);
  assert.equal(knownDiff, 5);
});

// ---------- regression tests for review findings ----------

test('a person without enough identity to screen sends the application to a reviewer', () => {
  const ownership = K.rollUpOwnership('ON-1001', D.REGISTRY);
  const screening = [{ person: { name: '' }, result: K.screen({ name: '' }, D.SANCTIONS) }];
  const d = K.decide({ ownership, screening, editedPrefill: false, documentCheck: null, registryFound: true });
  assert.equal(d.outcome, 'MANUAL_REVIEW');
  assert.match(d.reasons.join(' '), /Not enough identity/);
});

test('nobody to screen sends the application to a reviewer', () => {
  const ownership = K.rollUpOwnership('ON-1001', D.REGISTRY);
  assert.equal(K.decide({ ownership, screening: [], editedPrefill: false, documentCheck: null, registryFound: true }).outcome, 'MANUAL_REVIEW');
});

test('a company with no owners listed is an ownership issue', () => {
  const r = K.rollUpOwnership('R', { R: { owners: [] } });
  assert.ok(r.issues.some(i => i.type === 'no_owners_listed'));
});

test('ownership that does not add to 100% is flagged', () => {
  const under = K.rollUpOwnership('R', { R: { owners: [{ type: 'person', name: 'Ana Ruiz', pct: 60 }] } });
  assert.ok(under.issues.some(i => i.type === 'ownership_incomplete'));
  const over = K.rollUpOwnership('R', { R: { owners: [{ type: 'person', name: 'Ana Ruiz', pct: 60 }, { type: 'person', name: 'Ben Ito', pct: 60 }] } });
  assert.ok(over.issues.some(i => i.type === 'ownership_over_100_percent'));
});

test('the 25% test uses the unrounded share', () => {
  // 24.996% rounds to 25.00 for display but is below the threshold.
  const reg = { R: { owners: [{ type: 'company', id: 'H', pct: 99.984 }, { type: 'person', name: 'Other Owner', pct: 0.016 }] },
    H: { owners: [{ type: 'person', name: 'Near Line', pct: 25 }, { type: 'person', name: 'Rest Holder', pct: 75 }] } };
  const r = K.rollUpOwnership('R', reg);
  const near = r.people.find(p => p.name === 'Near Line');
  assert.equal(near.pct, 25);
  assert.ok(near.exact < 25);
  assert.ok(!r.significant.some(p => p.name === 'Near Line'));
});

test('an unnamed owner is reported as unresolved', () => {
  const r = K.rollUpOwnership('R', { R: { owners: [{ type: 'unknown', pct: 40, reason: 'owner name missing' }, { type: 'person', name: 'Ana Ruiz', pct: 60 }] } });
  assert.ok(r.issues.some(i => i.type === 'unresolved_owner'));
});

// ---------- second review: edge cases ----------

test('an unnamed 10% owner beside a named 90% owner goes to a reviewer', () => {
  const ownership = K.rollUpOwnership('R', { R: { owners: [{ type: 'person', name: '', pct: 10 }, { type: 'person', name: 'Ana Ruiz', pct: 90 }] } });
  assert.ok(ownership.issues.some(i => i.type === 'unnamed_owner'));
  const screening = ownership.significant.map(p => ({ person: p, result: K.screen(p, D.SANCTIONS) }));
  assert.equal(K.decide({ ownership, screening, editedPrefill: false, documentCheck: null, registryFound: true }).outcome, 'MANUAL_REVIEW');
});

test('shares of 110% and -10% are invalid even though they add to 100', () => {
  const r = K.rollUpOwnership('R', { R: { owners: [{ type: 'person', name: 'Ana Ruiz', pct: 110 }, { type: 'person', name: 'Ben Ito', pct: -10 }] } });
  assert.equal(r.issues.filter(i => i.type === 'invalid_percentage').length, 2);
});

test('a non-numeric or blank percentage is invalid', () => {
  for (const bad of ['abc', '', null]) {
    const r = K.rollUpOwnership('R', { R: { owners: [{ type: 'person', name: 'Ana Ruiz', pct: bad }, { type: 'person', name: 'Ben Ito', pct: 100 }] } });
    assert.ok(r.issues.some(i => i.type === 'invalid_percentage'), `pct ${bad}`);
  }
});

test('two people with the same name and different birth dates stay separate and go to a reviewer', () => {
  const r = K.rollUpOwnership('R', { R: { owners: [{ type: 'person', name: 'Ana Ruiz', dob: '1980-01', pct: 50 }, { type: 'person', name: 'Ana Ruiz', dob: '1995-06', pct: 50 }] } });
  assert.equal(r.people.length, 2);
  assert.ok(r.issues.some(i => i.type === 'same_name_different_people'));
});

test('a document still required stays DOCUMENT_REQUIRED on resubmission', () => {
  const ownership = K.rollUpOwnership('ON-6008', D.REGISTRY);
  const screening = ownership.significant.map(p => ({ person: p, result: K.screen(p, D.SANCTIONS) }));
  // Resubmitting with no document: the rules give the same answer, so the app must not record a completion.
  assert.equal(K.decide({ ownership, screening, editedPrefill: true, documentCheck: null, registryFound: true }).outcome, 'DOCUMENT_REQUIRED');
});
