// ---------------------------------------------------------------------------
// lib/taxEstimator.js
// Estimates each parent's annual tax liability for the § 4059 net income
// calculation: federal income tax, California income tax, Social Security,
// Medicare, and CA SDI.
//
// Tax year: 2026.
// Sources:
//   - IRS IR-2025-103 (2026 inflation adjustments incl. One Big Beautiful Bill)
//   - Tax Foundation 2026 brackets (head of household table)
//   - FTB Tax News, Oct 2026 (2026 CA rate schedules, std deduction, credits)
//   - SSA 2026 wage base ($184,500); EDD 2026 SDI rate (1.3%, no wage cap)
//
// Simplifications (documented so results can be explained):
//   - A parent filing Head of Household is assumed to claim all the children
//     for the child tax credit and CA dependent credit. Other statuses claim none.
//   - Health insurance premiums are treated as pre-tax (Section 125).
//   - Mandatory retirement (e.g. CalPERS) and voluntary 401(k)/403(b) both
//     reduce income for federal and CA income tax, but not for FICA or SDI.
//   - The "mortgage interest & property tax" amount is used as an itemized
//     deduction. Federal itemizing also adds state income tax + SDI (SALT),
//     capped at $40,400. Taxpayers use whichever is larger: itemized or standard.
//   - High-income phase-outs of CA exemption credits and the federal SALT cap
//     are not modeled.
// ---------------------------------------------------------------------------

const TAX_YEAR = 2026;

// [upperBound, rate] pairs; last bracket uses Infinity.
const FEDERAL_BRACKETS = {
  single: [
    [12400, 0.10], [50400, 0.12], [105700, 0.22], [201775, 0.24],
    [256225, 0.32], [640600, 0.35], [Infinity, 0.37],
  ],
  married_filing_separately: [
    [12400, 0.10], [50400, 0.12], [105700, 0.22], [201775, 0.24],
    [256225, 0.32], [384350, 0.35], [Infinity, 0.37],
  ],
  married_filing_jointly: [
    [24800, 0.10], [100800, 0.12], [211400, 0.22], [403550, 0.24],
    [512450, 0.32], [768700, 0.35], [Infinity, 0.37],
  ],
  head_of_household: [
    [17700, 0.10], [67450, 0.12], [105700, 0.22], [201750, 0.24],
    [256200, 0.32], [640600, 0.35], [Infinity, 0.37],
  ],
};

const FEDERAL_STANDARD_DEDUCTION = {
  single: 16100,
  married_filing_separately: 16100,
  married_filing_jointly: 32200,
  head_of_household: 24150,
};

const CHILD_TAX_CREDIT = 2200;
const CTC_PHASEOUT_START = {
  single: 200000,
  married_filing_separately: 200000,
  married_filing_jointly: 400000,
  head_of_household: 200000,
};

const SALT_CAP = 40400;

const SOCIAL_SECURITY_RATE = 0.062;
const SOCIAL_SECURITY_WAGE_BASE = 184500;
const MEDICARE_RATE = 0.0145;
const ADDITIONAL_MEDICARE_RATE = 0.009;
const ADDITIONAL_MEDICARE_THRESHOLD = {
  single: 200000,
  married_filing_separately: 125000,
  married_filing_jointly: 250000,
  head_of_household: 200000,
};

const CA_SDI_RATE = 0.013;

// California 2026 rate schedules: X (single/MFS), Y (MFJ), Z (HOH)
const CA_SCHEDULE_X = [
  [11456, 0.01], [27157, 0.02], [42861, 0.04], [59498, 0.06], [75197, 0.08],
  [384109, 0.093], [460927, 0.103], [768213, 0.113], [Infinity, 0.123],
];
const CA_BRACKETS = {
  single: CA_SCHEDULE_X,
  married_filing_separately: CA_SCHEDULE_X,
  married_filing_jointly: [
    [22912, 0.01], [54314, 0.02], [85722, 0.04], [118996, 0.06], [150394, 0.08],
    [768218, 0.093], [921854, 0.103], [1536426, 0.113], [Infinity, 0.123],
  ],
  head_of_household: [
    [22927, 0.01], [54316, 0.02], [70018, 0.04], [86654, 0.06], [102356, 0.08],
    [522385, 0.093], [626864, 0.103], [1044771, 0.113], [Infinity, 0.123],
  ],
};

const CA_STANDARD_DEDUCTION = {
  single: 5900,
  married_filing_separately: 5900,
  married_filing_jointly: 11800,
  head_of_household: 11800,
};

const CA_PERSONAL_EXEMPTION_CREDIT = {
  single: 158,
  married_filing_separately: 158,
  married_filing_jointly: 316,
  head_of_household: 158,
};
const CA_DEPENDENT_EXEMPTION_CREDIT = 491;
const CA_MENTAL_HEALTH_RATE = 0.01; // extra 1% on taxable income over $1M
const CA_MENTAL_HEALTH_THRESHOLD = 1000000;

function applyBrackets(taxableIncome, brackets) {
  let tax = 0;
  let lower = 0;
  for (const [upper, rate] of brackets) {
    if (taxableIncome <= lower) break;
    tax += (Math.min(taxableIncome, upper) - lower) * rate;
    lower = upper;
  }
  return tax;
}

function normalizeStatus(status) {
  return FEDERAL_BRACKETS[status] ? status : "single";
}

/**
 * All inputs are MONTHLY dollar amounts. Returns MONTHLY tax amounts.
 */
export function estimateMonthlyTaxes({
  wages = 0,
  selfEmploymentIncome = 0,
  otherTaxableIncome = 0,
  healthInsurance = 0,       // pre-tax premiums (employee's own + children's)
  pretaxRetirement = 0,      // mandatory + voluntary retirement deferrals
  itemizableHousing = 0,     // mortgage interest + property tax
  filingStatus = "single",
  numberOfChildren = 0,
}) {
  const status = normalizeStatus(filingStatus);
  const yr = (m) => Math.max(0, Number(m) || 0) * 12;

  const annualWages = yr(wages);
  const annualSE = yr(selfEmploymentIncome);
  const annualOther = yr(otherTaxableIncome);
  const annualHealth = yr(healthInsurance);
  const annualRetirement = yr(pretaxRetirement);
  const annualHousing = yr(itemizableHousing);

  // --- Payroll taxes ------------------------------------------------------
  const ficaWages = Math.max(0, annualWages - annualHealth);
  const socialSecurityWages = Math.min(ficaWages, SOCIAL_SECURITY_WAGE_BASE);
  const socialSecurity = socialSecurityWages * SOCIAL_SECURITY_RATE;
  const sdi = ficaWages * CA_SDI_RATE;

  // Self-employment tax (both halves) on 92.35% of net SE earnings
  const seBase = annualSE * 0.9235;
  const seSocialSecurity =
    Math.min(seBase, Math.max(0, SOCIAL_SECURITY_WAGE_BASE - socialSecurityWages)) * 0.124;
  const seMedicare = seBase * 0.029;
  const selfEmploymentTax = seSocialSecurity + seMedicare;

  const medicareWagesAndSE = ficaWages + seBase;
  const medicare =
    ficaWages * MEDICARE_RATE +
    Math.max(0, medicareWagesAndSE - ADDITIONAL_MEDICARE_THRESHOLD[status]) *
      ADDITIONAL_MEDICARE_RATE;

  // --- Income subject to income tax ---------------------------------------
  const wageIncome = Math.max(0, annualWages - annualHealth - annualRetirement);
  const agi = Math.max(0, wageIncome + annualSE + annualOther - selfEmploymentTax / 2);

  const childrenClaimed = status === "head_of_household" ? Math.max(0, numberOfChildren) : 0;

  // --- California income tax (computed first; feeds federal SALT) ---------
  const caDeduction = Math.max(CA_STANDARD_DEDUCTION[status], annualHousing);
  const caTaxable = Math.max(0, agi - caDeduction);
  let caTax = applyBrackets(caTaxable, CA_BRACKETS[status]);
  caTax += Math.max(0, caTaxable - CA_MENTAL_HEALTH_THRESHOLD) * CA_MENTAL_HEALTH_RATE;
  caTax -= CA_PERSONAL_EXEMPTION_CREDIT[status] + childrenClaimed * CA_DEPENDENT_EXEMPTION_CREDIT;
  caTax = Math.max(0, caTax);

  // --- Federal income tax --------------------------------------------------
  const itemized = annualHousing + Math.min(SALT_CAP, caTax + sdi);
  const fedDeduction = Math.max(FEDERAL_STANDARD_DEDUCTION[status], itemized);
  const fedTaxable = Math.max(0, agi - fedDeduction);
  let federalTax = applyBrackets(fedTaxable, FEDERAL_BRACKETS[status]);

  const ctcReduction =
    Math.ceil(Math.max(0, agi - CTC_PHASEOUT_START[status]) / 1000) * 50;
  const childTaxCredit = Math.max(0, childrenClaimed * CHILD_TAX_CREDIT - ctcReduction);
  federalTax = Math.max(0, federalTax - childTaxCredit);

  const total = federalTax + caTax + socialSecurity + medicare + sdi + selfEmploymentTax;

  const m = (a) => a / 12;
  return {
    taxYear: TAX_YEAR,
    federalIncomeTax: m(federalTax),
    californiaIncomeTax: m(caTax),
    socialSecurity: m(socialSecurity),
    medicare: m(medicare),
    sdi: m(sdi),
    selfEmploymentTax: m(selfEmploymentTax),
    childTaxCredit: m(childTaxCredit),
    total: m(total),
  };
}
