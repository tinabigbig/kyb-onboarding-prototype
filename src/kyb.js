// Core rules for the business account onboarding prototype.
// Plain JavaScript so it runs in the browser and in Node tests.
// Everything here works on synthetic data only.

(function (root) {

  // ---------- 1. Name matching (port of screening.py) ----------

  const TITLES = new Set(['mr', 'mrs', 'ms', 'miss', 'dr', 'prof', 'sir', 'dame']);

  // Small Cyrillic map so names like "Марина Велкова" compare in Latin.
  // Other scripts (for example Chinese) are kept as-is and only match an alias in the same script.
  const CYRILLIC = {
    а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'e',ж:'zh',з:'z',и:'i',й:'i',к:'k',л:'l',м:'m',н:'n',о:'o',
    п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'kh',ц:'ts',ч:'ch',ш:'sh',щ:'shch',ъ:'',ы:'y',ь:'',э:'e',ю:'iu',я:'ia'
  };

  function normalize(s) {
    if (!s) return '';
    let t = String(s).toLowerCase();
    t = t.replace(/[а-яё]/g, c => CYRILLIC[c] ?? c);
    t = t.normalize('NFKD').replace(/[̀-ͯ]/g, '');   // strip accents
    const tokens = t.match(/[\p{L}\p{N}]+/gu) || [];
    return tokens.filter(x => !TITLES.has(x)).join(' ');
  }

  // Indel similarity, the same measure as rapidfuzz fuzz.ratio (0 to 100).
  function lcsLength(a, b) {
    const A = [...a], B = [...b];
    let prev = new Array(B.length + 1).fill(0);
    for (let i = 1; i <= A.length; i++) {
      const cur = new Array(B.length + 1).fill(0);
      for (let j = 1; j <= B.length; j++) {
        cur[j] = A[i - 1] === B[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
      }
      prev = cur;
    }
    return prev[B.length];
  }

  function ratio(a, b) {
    const total = [...a].length + [...b].length;
    if (total === 0) return 100;
    return 100 * (2 * lcsLength(a, b)) / total;
  }

  function tokenSortRatio(a, b) {
    const sortTokens = s => s.split(' ').filter(Boolean).sort().join(' ');
    return ratio(sortTokens(a), sortTokens(b));
  }

  function nameScore(a, b) {
    a = normalize(a); b = normalize(b);
    if (!a || !b) return 0;
    return Math.max(ratio(a, b), tokenSortRatio(a, b));
  }

  // Compare only the date precision that is actually available. Missing is not a conflict.
  function dobRelation(dob, values) {
    if (!dob || !values || !values.length) return 'unknown';
    const matches = [];
    for (const v of values) {
      if (!/^\d{4}(-\d{2})?(-\d{2})?$/.test(v)) continue;
      const n = Math.min(dob.length, v.length);
      matches.push([dob.slice(0, n) === v.slice(0, n), n]);
    }
    if (!matches.length) return 'unknown';
    if (matches.some(([ok, n]) => ok && n >= 7)) return 'compatible_month_or_day';
    if (matches.some(([ok]) => ok)) return 'compatible_year';
    return 'conflict';
  }

  const DOB_ADJUST = { compatible_month_or_day: 5, compatible_year: 2, conflict: -20 };

  function score(person, target) {
    const names = [target.name, ...(target.aliases || [])];
    const raw = Math.max(0, ...names.map(n => nameScore(person.name, n)));
    const relation = dobRelation(person.dob, target.birth_dates || []);
    const final = Math.max(0, Math.min(100, raw + (DOB_ADJUST[relation] || 0)));
    return { score: round2(final), nameScore: round2(raw), dobEvidence: relation };
  }

  function screen(person, targets, threshold = 85) {
    if (!normalize(person.name)) return { status: 'INSUFFICIENT_IDENTITY', hits: [] };
    const hits = targets
      .map(t => ({ targetId: t.id, targetName: t.name, ...score(person, t) }))
      .filter(h => h.score >= threshold)
      .sort((x, y) => y.score - x.score || x.targetId.localeCompare(y.targetId));
    return { status: hits.length ? 'REVIEW_CANDIDATE' : 'NO_CANDIDATE_ABOVE_THRESHOLD', hits };
  }

  function round2(x) { return Math.round(x * 100) / 100; }

  // ---------- 2. Ownership roll-up ----------
  // registry: { companyId: { owners: [ {type:'person', name, dob, pct} | {type:'company', id, pct} ] } }
  // Effective ownership multiplies percentages along each path and adds paths together.
  // Cycles, missing companies and depth limits are reported, never silently dropped.

  function rollUpOwnership(rootId, registry, maxDepth = 4) {
    const people = new Map();      // name|dob -> { name, dob, pct, paths }
    const issues = [];
    function walk(companyId, share, path, depth) {
      const company = registry[companyId];
      if (!company) { issues.push({ type: 'missing_record', company: companyId, path: path.join(' > ') }); return; }
      if (depth > maxDepth) { issues.push({ type: 'depth_limit', company: companyId, path: path.join(' > ') }); return; }
      const owners = company.owners || [];
      for (const o of owners) {
        const v = Number(o.pct);
        if (o.pct === '' || o.pct === null || o.pct === undefined || !Number.isFinite(v) || v <= 0 || v > 100) {
          issues.push({ type: 'invalid_percentage', company: companyId, path: `${path.join(' > ')} (${String(o.pct)})` });
        }
      }
      const total = owners.reduce((t, o) => t + (Number.isFinite(Number(o.pct)) ? Number(o.pct) : 0), 0);
      if (!owners.length) issues.push({ type: 'no_owners_listed', company: companyId, path: path.join(' > ') });
      else if (total > 100.01) issues.push({ type: 'ownership_over_100_percent', company: companyId, path: `${path.join(' > ')} (${round2(total)}%)` });
      else if (total < 99.99) issues.push({ type: 'ownership_incomplete', company: companyId, path: `${path.join(' > ')} (${round2(total)}% accounted for)` });
      for (const o of owners) {
        const v = Number(o.pct);
        if (!Number.isFinite(v) || v <= 0 || v > 100) continue;   // already reported above
        const s = share * v / 100;
        if (o.type === 'person' && !normalize(o.name)) {
          issues.push({ type: 'unnamed_owner', company: companyId, path: `${path.join(' > ')} (${round2(s)}%)` });
        } else if (o.type === 'person') {
          const key = `${normalize(o.name)}|${o.dob || ''}`;
          const cur = people.get(key) || { name: o.name, dob: o.dob || null, pct: 0, paths: [] };
          cur.pct += s;
          cur.paths.push([...path, o.name].join(' > '));
          people.set(key, cur);
        } else if (o.type === 'company') {
          if (path.includes(o.id)) { issues.push({ type: 'circular_ownership', company: o.id, path: [...path, o.id].join(' > ') }); continue; }
          walk(o.id, s, [...path, o.id], depth + 1);
        } else {
          issues.push({ type: 'unresolved_owner', company: companyId, reason: o.reason || 'unknown' });
        }
      }
    }
    walk(rootId, 100, [rootId], 1);
    // Same name with different dates of birth: keep them apart and let a person decide.
    const byName = new Map();
    for (const p of people.values()) {
      const n = normalize(p.name);
      byName.set(n, [...(byName.get(n) || []), p]);
    }
    for (const [n, list] of byName) {
      const dobs = new Set(list.map(p => p.dob || ''));
      if (list.length > 1 && dobs.size > 1) issues.push({ type: 'same_name_different_people', company: rootId, path: `${list[0].name} (${[...dobs].map(d => d || 'no date').join(', ')})` });
    }
    // Compare the unrounded share with 25%; round only for display.
    const list = [...people.values()].map(p => ({ ...p, exact: p.pct, pct: round2(p.pct) }))
      .sort((a, b) => b.exact - a.exact);
    return { people: list, significant: list.filter(p => p.exact >= 25), issues };
  }

  // ---------- 3. Document cross-check ----------
  // Pulls fields from a (synthetic) articles-of-incorporation text and compares them with what the client entered.

  function extractDocumentFields(text) {
    const grab = re => { const m = text.match(re); return m ? m[1].trim() : null; };
    return {
      legalName: grab(/Legal name:\s*(.+)/i),
      corporationNumber: grab(/Corporation number:\s*([A-Z0-9-]+)/i),
      incorporationDate: grab(/Date of incorporation:\s*(\d{4}-\d{2}-\d{2})/i),
      directors: (grab(/Directors:\s*(.+)/i) || '').split(/;\s*/).filter(Boolean)
    };
  }

  function compareDocument(entered, docFields) {
    const mismatches = [];
    if (normalize(entered.legalName) !== normalize(docFields.legalName)) mismatches.push('legal name');
    if ((entered.corporationNumber || '').trim() !== (docFields.corporationNumber || '')) mismatches.push('corporation number');
    const enteredDirs = new Set((entered.directors || []).map(normalize));
    const docDirs = new Set(docFields.directors.map(normalize));
    const sameDirs = enteredDirs.size === docDirs.size && [...enteredDirs].every(d => docDirs.has(d));
    if (!sameDirs) mismatches.push('directors');
    return { consistent: mismatches.length === 0, mismatches };
  }

  // ---------- 4. Routing decision ----------
  // Decides whether the application opens without anyone stepping in, needs a document, or goes to a reviewer.

  function decide({ ownership, screening, editedPrefill, documentCheck, registryFound }) {
    const reasons = [];
    const hitPeople = screening.filter(s => s.result.status === 'REVIEW_CANDIDATE');
    if (hitPeople.length) reasons.push(`Possible sanctions match for ${hitPeople.map(h => h.person.name).join(', ')}`);
    const unknown = screening.filter(s => s.result.status === 'INSUFFICIENT_IDENTITY');
    if (unknown.length) reasons.push(`Not enough identity to screen ${unknown.length} ${unknown.length === 1 ? 'person' : 'people'}`);
    if (!screening.length) reasons.push('Nobody to screen: no significant owners or directors');
    for (const i of ownership.issues) reasons.push(`Ownership: ${i.type.replace(/_/g, ' ')} (${i.path || i.company})`);
    if (documentCheck && !documentCheck.consistent) reasons.push(`Document does not match: ${documentCheck.mismatches.join(', ')}`);
    if (reasons.length) return { outcome: 'MANUAL_REVIEW', reasons };

    const needsDocument = !registryFound || editedPrefill;
    if (needsDocument && !documentCheck) {
      return { outcome: 'DOCUMENT_REQUIRED', reasons: [!registryFound ? 'Business not found in registry' : 'Client changed registry details'] };
    }
    return { outcome: 'AUTO_APPROVED', reasons: ['Ownership resolved, no screening candidates, details consistent'] };
  }

  // ---------- 5. Funnel maths ----------

  function funnel(events, steps) {
    // events: [{session, step, type:'view'|'complete'}]
    return steps.map(step => {
      const viewed = new Set(events.filter(e => e.step === step && e.type === 'view').map(e => e.session));
      const done = new Set(events.filter(e => e.step === step && e.type === 'complete').map(e => e.session));
      return { step, viewed: viewed.size, completed: done.size, rate: viewed.size ? done.size / viewed.size : 0 };
    });
  }

  // Two-proportion z-test, two-sided.
  function twoProportionTest(x1, n1, x2, n2) {
    const p1 = x1 / n1, p2 = x2 / n2, p = (x1 + x2) / (n1 + n2);
    const se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2));
    const z = se ? (p2 - p1) / se : 0;
    const pValue = 2 * (1 - normalCdf(Math.abs(z)));
    return { p1, p2, diff: p2 - p1, z, pValue };
  }

  function normalCdf(x) {
    // Abramowitz and Stegun 7.1.26
    const t = 1 / (1 + 0.3275911 * x / Math.SQRT2);
    const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(x * x) / 2);
    return 0.5 * (1 + y);
  }

  // Seeded random numbers so simulated traffic is reproducible.
  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  const api = { normalize, ratio, tokenSortRatio, nameScore, dobRelation, score, screen,
    rollUpOwnership, extractDocumentFields, compareDocument, decide, funnel, twoProportionTest, normalCdf, mulberry32 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KYB = api;
})(typeof window !== 'undefined' ? window : globalThis);
