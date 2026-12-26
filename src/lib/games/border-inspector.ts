/**
 * Border Inspector Desk (#138) — Document Verification & Discrepancy Inspection Engine
 *
 * Implements:
 * - Checkpoint Date (`1982-11-23`) and Ministry Rulebook (Valid Issuing Cities, Official Seal, Non-Expired Dates)
 * - Multi-document Applicant Dossiers (Passport + Entry Permit) with clean and forged/discrepant cases
 * - 2-Field Discrepancy Inspector laser linker (highlights matching vs. conflicting fields)
 * - APPROVED / DENIED ink stamp judgment, Ministry Citations, and Daily Quota progression
 */

export type NationId = 'arstotzka' | 'kolechia' | 'obristan';

export interface NationRule {
  id: NationId;
  validCities: string[];
}

export const CHECKPOINT_DATE = '1982-11-23';

export const NATION_RULES: Record<NationId, NationRule> = {
  arstotzka: {
    id: 'arstotzka',
    validCities: ['Orvech Vonor', 'East Grestin'],
  },
  kolechia: {
    id: 'kolechia',
    validCities: ['Yurko City', 'Vedor'],
  },
  obristan: {
    id: 'obristan',
    validCities: ['Skal', 'Lorndaz'],
  },
};

export type DiscrepancyType =
  | 'none'
  | 'expired_passport'
  | 'invalid_city'
  | 'id_mismatch'
  | 'name_mismatch'
  | 'forged_seal'
  | 'expired_permit';

export interface ApplicantCase {
  index: number;
  fullName: string;
  permitName: string;
  nation: NationId;
  issuingCity: string;
  passportId: string;
  permitPassportId: string;
  passportExpiry: string;
  permitExpiry: string;
  purpose: 'transit' | 'work' | 'visit';
  sealAuthentic: boolean;
  isValid: boolean;
  discrepancyType: DiscrepancyType;
  avatarSeed: number;
}

export type InspectFieldId =
  | 'clock_date'
  | 'rule_cities'
  | 'rule_seal'
  | 'passport_name'
  | 'passport_nation'
  | 'passport_city'
  | 'passport_id'
  | 'passport_expiry'
  | 'permit_name'
  | 'permit_id'
  | 'permit_expiry'
  | 'permit_seal';

export interface StampMark {
  decision: 'approved' | 'denied';
  x: number;
  y: number;
}

export interface BorderInspectorState {
  status: 'playing' | 'shift_complete' | 'fired';
  currentIndex: number;
  cases: ApplicantCase[];
  inspectSelection: InspectFieldId[];
  discrepancyFound: boolean;
  lastInspectResult: 'none' | 'conflict' | 'verified';
  stampMark: StampMark | null;
  credits: number;
  correctCount: number;
  citations: number;
  maxCitations: number;
  streak: number;
  lastCitationReason: DiscrepancyType | 'wrongful_denial' | null;
  /** Shift number, 1 for the first. Later shifts are longer, allow fewer citations and hide subtler faults. */
  day?: number;
}

export const SHIFT_CASES: ApplicantCase[] = [
  {
    index: 0,
    fullName: 'Viktor Krazny',
    permitName: 'Viktor Krazny',
    nation: 'arstotzka',
    issuingCity: 'East Grestin',
    passportId: 'AR-8841-K',
    permitPassportId: 'AR-8841-K',
    passportExpiry: '1984-05-12',
    permitExpiry: '1983-02-01',
    purpose: 'work',
    sealAuthentic: true,
    isValid: true,
    discrepancyType: 'none',
    avatarSeed: 1,
  },
  {
    index: 1,
    fullName: 'Elena Voronina',
    permitName: 'Elena Voronina',
    nation: 'kolechia',
    issuingCity: 'Yurko City',
    passportId: 'KL-2094-V',
    permitPassportId: 'KL-2094-V',
    passportExpiry: '1982-09-14', // Expired before 1982-11-23!
    permitExpiry: '1983-01-10',
    purpose: 'visit',
    sealAuthentic: true,
    isValid: false,
    discrepancyType: 'expired_passport',
    avatarSeed: 2,
  },
  {
    index: 2,
    fullName: 'Jorji Costava',
    permitName: 'Jorji Costava',
    nation: 'obristan',
    issuingCity: 'Cobrastan', // Invalid issuing city!
    passportId: 'OB-7712-J',
    permitPassportId: 'OB-7712-J',
    passportExpiry: '1984-11-30',
    permitExpiry: '1983-06-15',
    purpose: 'transit',
    sealAuthentic: true,
    isValid: false,
    discrepancyType: 'invalid_city',
    avatarSeed: 3,
  },
  {
    index: 3,
    fullName: 'Mikhail Petrov',
    permitName: 'Mikhail Petrov',
    nation: 'arstotzka',
    issuingCity: 'Orvech Vonor',
    passportId: 'AR-5510-M',
    permitPassportId: 'AR-5599-M', // Mismatched passport number on permit!
    passportExpiry: '1985-03-20',
    permitExpiry: '1983-08-19',
    purpose: 'work',
    sealAuthentic: true,
    isValid: false,
    discrepancyType: 'id_mismatch',
    avatarSeed: 4,
  },
  {
    index: 4,
    fullName: 'Anya Sokolova',
    permitName: 'Anya Sokolova',
    nation: 'obristan',
    issuingCity: 'Skal',
    passportId: 'OB-3391-A',
    permitPassportId: 'OB-3391-A',
    passportExpiry: '1984-07-01',
    permitExpiry: '1983-04-22',
    purpose: 'visit',
    sealAuthentic: true,
    isValid: true,
    discrepancyType: 'none',
    avatarSeed: 5,
  },
  {
    index: 5,
    fullName: 'Darius Vane',
    permitName: 'Darius Vane',
    nation: 'kolechia',
    issuingCity: 'Vedor',
    passportId: 'KL-9102-D',
    permitPassportId: 'KL-9102-D',
    passportExpiry: '1983-12-01',
    permitExpiry: '1983-03-11',
    purpose: 'transit',
    sealAuthentic: false, // Forged seal!
    isValid: false,
    discrepancyType: 'forged_seal',
    avatarSeed: 6,
  },
  {
    index: 6,
    fullName: 'Sergei Volkov',
    permitName: 'Stepan Volkov', // Name mismatch!
    nation: 'arstotzka',
    issuingCity: 'East Grestin',
    passportId: 'AR-6400-S',
    permitPassportId: 'AR-6400-S',
    passportExpiry: '1984-09-10',
    permitExpiry: '1983-05-05',
    purpose: 'work',
    sealAuthentic: true,
    isValid: false,
    discrepancyType: 'name_mismatch',
    avatarSeed: 7,
  },
  {
    index: 7,
    fullName: 'Klara Lindqvist',
    permitName: 'Klara Lindqvist',
    nation: 'kolechia',
    issuingCity: 'Yurko City',
    passportId: 'KL-4418-K',
    permitPassportId: 'KL-4418-K',
    passportExpiry: '1985-01-18',
    permitExpiry: '1983-09-30',
    purpose: 'work',
    sealAuthentic: true,
    isValid: true,
    discrepancyType: 'none',
    avatarSeed: 8,
  },
];

/**
 * Without a seed this is the hand-written training shift (SHIFT_CASES). With a seed it is a fresh shift for
 * that day: new people, nations, numbers and faults every time, and a harder day as the number rises.
 */
export function createInitialBorderState(seed?: number, day = 1): BorderInspectorState {
  const d = Math.max(1, Math.floor(day));
  const cases = seed === undefined ? SHIFT_CASES : generateShift(seed, d);
  return {
    status: 'playing',
    currentIndex: 0,
    cases,
    day: d,
    maxCitations: shiftCitationLimit(d),
    inspectSelection: [],
    discrepancyFound: false,
    lastInspectResult: 'none',
    stampMark: null,
    credits: 50,
    correctCount: 0,
    citations: 0,
    streak: 0,
    lastCitationReason: null,
  };
}

export function getCurrentApplicant(state: BorderInspectorState): ApplicantCase {
  return state.cases[Math.min(state.currentIndex, state.cases.length - 1)];
}

export function checkPairDiscrepancy(
  applicant: ApplicantCase,
  fieldA: InspectFieldId,
  fieldB: InspectFieldId
): boolean {
  const pair = new Set([fieldA, fieldB]);

  if (pair.has('clock_date') && pair.has('passport_expiry')) {
    return applicant.passportExpiry < CHECKPOINT_DATE;
  }
  if (pair.has('clock_date') && pair.has('permit_expiry')) {
    return applicant.permitExpiry < CHECKPOINT_DATE;
  }
  if (pair.has('rule_cities') && pair.has('passport_city')) {
    const valid = NATION_RULES[applicant.nation].validCities;
    return !valid.includes(applicant.issuingCity);
  }
  if (pair.has('passport_id') && pair.has('permit_id')) {
    return applicant.passportId !== applicant.permitPassportId;
  }
  if (pair.has('passport_name') && pair.has('permit_name')) {
    return applicant.fullName !== applicant.permitName;
  }
  if (pair.has('rule_seal') && pair.has('permit_seal')) {
    return !applicant.sealAuthentic;
  }
  return false;
}

export function selectInspectField(
  state: BorderInspectorState,
  fieldId: InspectFieldId
): BorderInspectorState {
  if (state.status !== 'playing') return state;

  const existing = state.inspectSelection;
  if (existing.includes(fieldId)) {
    return {
      ...state,
      inspectSelection: existing.filter((f) => f !== fieldId),
      lastInspectResult: 'none',
    };
  }

  if (existing.length === 0) {
    return {
      ...state,
      inspectSelection: [fieldId],
      lastInspectResult: 'none',
    };
  }

  const first = existing[0];
  const applicant = getCurrentApplicant(state);
  const isConflict = checkPairDiscrepancy(applicant, first, fieldId);

  return {
    ...state,
    inspectSelection: [first, fieldId],
    discrepancyFound: state.discrepancyFound || isConflict,
    lastInspectResult: isConflict ? 'conflict' : 'verified',
  };
}

export function stampApplicantDecision(
  state: BorderInspectorState,
  decision: 'approved' | 'denied'
): BorderInspectorState {
  if (state.status !== 'playing') return state;

  const applicant = getCurrentApplicant(state);
  const expectedDecision = applicant.isValid ? 'approved' : 'denied';
  const isCorrect = decision === expectedDecision;

  let credits = state.credits;
  let correctCount = state.correctCount;
  let citations = state.citations;
  let streak = state.streak;
  let lastCitationReason: BorderInspectorState['lastCitationReason'] = null;

  if (isCorrect) {
    correctCount += 1;
    streak += 1;
    const bonus = !applicant.isValid && state.discrepancyFound ? 15 : 0;
    credits += 20 + bonus;
  } else {
    citations += 1;
    streak = 0;
    if (citations >= 2) {
      credits = Math.max(0, credits - 10);
    }
    lastCitationReason = applicant.isValid ? 'wrongful_denial' : applicant.discrepancyType;
  }

  const nextIndex = state.currentIndex + 1;
  const status: BorderInspectorState['status'] =
    citations >= state.maxCitations
      ? 'fired'
      : nextIndex >= state.cases.length
        ? 'shift_complete'
        : 'playing';

  return {
    ...state,
    status,
    currentIndex: status === 'playing' ? nextIndex : state.currentIndex,
    inspectSelection: [],
    discrepancyFound: false,
    lastInspectResult: 'none',
    stampMark: { decision, x: 180, y: 120 },
    credits,
    correctCount,
    citations,
    streak,
    lastCitationReason,
  };
}

/* ---------------- fresh shifts ---------------- */

const FIRST = ['Viktor', 'Elena', 'Jorji', 'Mikhail', 'Anya', 'Darius', 'Sergei', 'Klara', 'Ivana', 'Pavel', 'Lena', 'Boris', 'Nadia', 'Oleg', 'Mira', 'Tomas', 'Vera', 'Anton', 'Zora', 'Emil', 'Sasha', 'Irina', 'Lev', 'Dana'];
const LAST = ['Krazny', 'Voronina', 'Costava', 'Petrov', 'Sokolova', 'Vane', 'Volkov', 'Lindqvist', 'Hadek', 'Orlov', 'Novak', 'Ruzic', 'Brana', 'Kostic', 'Marek', 'Sorin', 'Dvorak', 'Lazar', 'Yeltsov', 'Kerin'];
const FAKE_CITIES = ['Cobrastan', 'Grestin West', 'Vedorsk', 'Skalberg', 'Lorn', 'Yurko'];
const NATIONS: NationId[] = ['arstotzka', 'kolechia', 'obristan'];
const PREFIX: Record<NationId, string> = { arstotzka: 'AR', kolechia: 'KL', obristan: 'OB' };
const PURPOSES: ApplicantCase['purpose'][] = ['transit', 'work', 'visit'];
const FAULTS: Exclude<DiscrepancyType, 'none'>[] = ['expired_passport', 'invalid_city', 'id_mismatch', 'name_mismatch', 'forged_seal', 'expired_permit'];

function shiftRand(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Applicants in the shift: 6 on day 1, one more each day, up to 14. */
export function shiftLength(day: number): number {
  return Math.min(14, 5 + Math.max(1, Math.floor(day)));
}

/** Citations allowed before you are fired: 4 at first, 3 from day 3, 2 from day 6. */
export function shiftCitationLimit(day: number): number {
  return day >= 6 ? 2 : day >= 3 ? 3 : 4;
}

function addDays(date: string, days: number): string {
  const t = Date.parse(`${date}T00:00:00Z`) + days * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

/**
 * A fresh shift. About four in ten applicants are clean. As the days go on, faults get harder to see:
 * dates expire only days before the checkpoint, ids differ in one digit, names in one letter.
 */
export function generateShift(seed: number, day: number): ApplicantCase[] {
  const rand = shiftRand(Math.imul(seed >>> 0, 0x9e3779b1) ^ Math.imul(day, 0x85ebca6b));
  const pick = <T,>(items: readonly T[]): T => items[Math.floor(rand() * items.length)];
  const subtle = Math.min(1, (day - 1) / 6);
  const n = shiftLength(day);
  const cleanCount = Math.max(2, Math.round(n * 0.4));
  const kinds: DiscrepancyType[] = Array.from({ length: n }, (_, i) => (i < cleanCount ? 'none' : FAULTS[(i + Math.floor(rand() * FAULTS.length)) % FAULTS.length]));
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
  }
  const used = new Set<string>();
  return kinds.map((kind, index) => {
    let first = pick(FIRST), last = pick(LAST);
    for (let k = 0; k < 8 && used.has(`${first} ${last}`); k++) { first = pick(FIRST); last = pick(LAST); }
    used.add(`${first} ${last}`);
    const nation = pick(NATIONS);
    const digits = String(1000 + Math.floor(rand() * 9000));
    const passportId = `${PREFIX[nation]}-${digits}-${first[0]}`;
    const fullName = `${first} ${last}`;
    const c: ApplicantCase = {
      index,
      fullName,
      permitName: fullName,
      nation,
      issuingCity: pick(NATION_RULES[nation].validCities),
      passportId,
      permitPassportId: passportId,
      passportExpiry: addDays(CHECKPOINT_DATE, 60 + Math.floor(rand() * 900)),
      permitExpiry: addDays(CHECKPOINT_DATE, 20 + Math.floor(rand() * 300)),
      purpose: pick(PURPOSES),
      sealAuthentic: true,
      isValid: kind === 'none',
      discrepancyType: kind,
      avatarSeed: 1 + Math.floor(rand() * 64),
    };
    // late days: clean papers also run close to the date, so a near date alone proves nothing
    if (kind === 'none' && rand() < subtle * 0.5) c.permitExpiry = addDays(CHECKPOINT_DATE, 1 + Math.floor(rand() * 6));
    const pastDays = subtle > 0.5 ? 1 + Math.floor(rand() * 10) : 30 + Math.floor(rand() * 300);
    switch (kind) {
      case 'expired_passport': c.passportExpiry = addDays(CHECKPOINT_DATE, -pastDays); break;
      case 'expired_permit': c.permitExpiry = addDays(CHECKPOINT_DATE, -pastDays); break;
      case 'invalid_city': {
        const others = NATIONS.filter((x) => x !== nation).flatMap((x) => NATION_RULES[x].validCities);
        c.issuingCity = rand() < subtle ? pick(others) : pick(FAKE_CITIES);
        break;
      }
      case 'id_mismatch': {
        const d = digits.split('');
        const at = rand() < subtle ? 1 + Math.floor(rand() * 3) : 0;
        d[at] = String((Number(d[at]) + 1 + Math.floor(rand() * 8)) % 10);
        if (at === 0 && d[0] === '0') d[0] = digits[0] === '9' ? '8' : '9';
        c.permitPassportId = `${PREFIX[nation]}-${d.join('')}-${first[0]}`;
        break;
      }
      case 'name_mismatch': {
        if (rand() < subtle) {
          const letters = last.split('');
          const at = 1 + Math.floor(rand() * (letters.length - 1));
          letters[at] = letters[at] === 'a' ? 'o' : 'a';
          c.permitName = `${first} ${letters.join('')}`;
        } else {
          let other = pick(FIRST);
          while (other === first) other = pick(FIRST);
          c.permitName = `${other} ${last}`;
        }
        break;
      }
      case 'forged_seal': c.sealAuthentic = false; break;
      default: break;
    }
    return c;
  });
}
