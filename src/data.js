// Synthetic data only. Every company, person and list entry here is fictional.
// The sanctions entries are the same fictional targets used in beneficial-ownership-sanctions-screening.

(function (root) {

  const SANCTIONS = [
    { id: 'T01', name: 'Marina Velkova', aliases: ['Марина Велкова', 'Marina Velkova'], birth_dates: ['1980-04-12'] },
    { id: 'T02', name: 'Arun Devkar', aliases: ['A Devkar'], birth_dates: ['1972-11'] },
    { id: 'T03', name: 'Lucía Monteverde', aliases: ['Lucia Monteverde'], birth_dates: ['1987-06-02'] },
    { id: 'T04', name: 'Jin Luo', aliases: ['Luo Jin', '罗晋'], birth_dates: [] },
    { id: 'T05', name: 'Nabil Farouqi', aliases: ['Nabeel Farouqi'], birth_dates: ['1965'] },
    { id: 'T06', name: 'Elena Sorvino', aliases: ['E Sorvino'], birth_dates: ['1991-09'] }
  ];

  // Fictional corporate registry. owners use exact percentages for this prototype.
  const REGISTRY = {
    'ON-1001': {
      legalName: 'Maple Ridge Bakery Inc.', type: 'Corporation', incorporated: '2019-03-14',
      address: '41 Front St, Kingston, ON', directors: ['Priya Nair', 'Daniel Okafor'],
      owners: [
        { type: 'person', name: 'Priya Nair', dob: '1986-02', pct: 60 },
        { type: 'person', name: 'Daniel Okafor', dob: '1984-09', pct: 40 }
      ]
    },
    'ON-2002': {
      legalName: 'Harbourline Logistics Ltd.', type: 'Corporation', incorporated: '2021-07-01',
      address: '900 Queens Quay W, Toronto, ON', directors: ['Sam Torres'],
      owners: [
        { type: 'company', id: 'ON-2003', pct: 70 },
        { type: 'person', name: 'Sam Torres', dob: '1990-05', pct: 30 }
      ]
    },
    'ON-2003': {
      legalName: 'Velkov Holdings Corp.', type: 'Holding company', incorporated: '2020-11-20',
      address: '18 King St E, Toronto, ON', directors: ['Marina Velkova'],
      owners: [{ type: 'person', name: 'Marina Velkova', dob: '1980-04', pct: 100 }]
    },
    'ON-3004': {
      legalName: 'Cedar & Pine Design Co.', type: 'Corporation', incorporated: '2018-09-09',
      address: '220 Dundas St, London, ON', directors: ['Lea Fournier', 'Omar Haddad'],
      owners: [
        { type: 'person', name: 'Lea Fournier', dob: '1988-01', pct: 20 },
        { type: 'person', name: 'Omar Haddad', dob: '1979-12', pct: 20 },
        { type: 'person', name: 'Grace Liu', dob: '1992-03', pct: 20 },
        { type: 'person', name: 'Ben Clarke', dob: '1985-07', pct: 20 },
        { type: 'person', name: 'Ava Patel', dob: '1990-10', pct: 20 }
      ]
    },
    'ON-4005': {
      legalName: 'Northgate Ventures Inc.', type: 'Corporation', incorporated: '2022-02-02',
      address: '5 Bay St, Hamilton, ON', directors: ['Kai Morgan'],
      owners: [
        { type: 'company', id: 'ON-4006', pct: 50 },
        { type: 'person', name: 'Kai Morgan', dob: '1983-06', pct: 50 }
      ]
    },
    'ON-4006': {
      legalName: 'Eastgate Holdings Ltd.', type: 'Holding company', incorporated: '2022-02-03',
      address: '5 Bay St, Hamilton, ON', directors: ['Kai Morgan'],
      owners: [{ type: 'company', id: 'ON-4005', pct: 100 }]
    },
    'ON-5007': {
      legalName: 'Bluewater Trading Ltd.', type: 'Corporation', incorporated: '2023-05-15',
      address: '77 Water St, Ottawa, ON', directors: ['Ines Moreau'],
      owners: [{ type: 'company', id: 'XX-9999', pct: 100 }]
    },
    'ON-6008': {
      legalName: 'Riverside Dental Group Inc.', type: 'Corporation', incorporated: '2016-04-30',
      address: '12 Riverside Dr, Windsor, ON', directors: ['Hannah Kim', 'Marcus Reid'],
      owners: [
        { type: 'person', name: 'Hannah Kim', dob: '1981-08', pct: 55 },
        { type: 'person', name: 'Marcus Reid', dob: '1977-03', pct: 45 }
      ]
    }
  };

  // Synthetic articles of incorporation, as text the prototype can read.
  function articlesFor(id, overrides = {}) {
    const c = REGISTRY[id];
    const f = { legalName: c.legalName, number: id, date: c.incorporated, directors: c.directors, ...overrides };
    return [
      'ARTICLES OF INCORPORATION (SYNTHETIC SAMPLE)',
      `Legal name: ${f.legalName}`,
      `Corporation number: ${f.number}`,
      `Date of incorporation: ${f.date}`,
      `Registered office: ${c.address}`,
      `Directors: ${f.directors.join('; ')}`
    ].join('\n');
  }

  // Ready-made scenarios so a reviewer can see each route in under a minute.
  const SCENARIOS = [
    { id: 'clean', label: 'Clean business', corp: 'ON-1001', note: 'Two owners, both screened, nothing to review.' },
    { id: 'layered', label: 'Owner hidden behind a holding company', corp: 'ON-2002', note: 'A 70% holding company is owned by someone who resembles a listed name.' },
    { id: 'spread', label: 'No one owns 25%', corp: 'ON-3004', note: 'Five owners at 20%. Directors are still screened.' },
    { id: 'circular', label: 'Circular ownership', corp: 'ON-4005', note: 'Two companies own each other. A person has to look.' },
    { id: 'missing', label: 'Owner not in registry', corp: 'ON-5007', note: 'The only owner is a company the registry does not hold.' },
    { id: 'edited', label: 'Client edits prefilled details', corp: 'ON-6008', edit: true, note: 'The client changes the legal name, so a document is asked for.' },
    { id: 'manual', label: 'Business not found', corp: null, note: 'Nothing to prefill, so the client types details and adds a document.' }
  ];

  const api = { SANCTIONS, REGISTRY, articlesFor, SCENARIOS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DATA = api;
})(typeof window !== 'undefined' ? window : globalThis);
