// ---------------------------------------------------------------------------
// lib/childSupportCalculator.js
// California Child Support Guideline Calculator
// Implements CA Family Code §§ 4055, 4058, 4059
//
// Formula: CS = K[HN - (H%)(TN)]
// ---------------------------------------------------------------------------

import { estimateMonthlyTaxes } from "./taxEstimator";

const CHILD_MULTIPLIERS = {
    1: 1.0,
    2: 1.6,
    3: 2.0,
    4: 2.3,
    5: 2.5,
    6: 2.625,
    7: 2.75,
    8: 2.813,
    9: 2.844,
    10: 2.86,
  };
  
  function calculateKFraction(TN) {
    if (TN <= 0) return 0.165;
    if (TN <= 2900) return 0.165 + TN / 82857;
    if (TN <= 5000) return 0.131 + TN / 42149;
    if (TN <= 10000) return 0.250;
    if (TN <= 15000) return 0.10 + 1499 / TN;
    return 0.12 + 1200 / TN;
  }
  
  function calculateK(Hpercent, TN) {
    const fraction = calculateKFraction(TN);
    const multiplier = Hpercent <= 0.5 ? (1 + Hpercent) : (2 - Hpercent);
    return multiplier * fraction;
  }
  
  // § 4059: net disposable income = gross income − taxes − allowable deductions.
  // Mortgage interest/property tax and voluntary 401(k) are NOT subtracted here;
  // they only affect the tax estimate (itemized deduction / pre-tax deferral).
  function calculateNetDisposableIncome(income, deductions, filingStatus, dependents) {
    const n = (v) => Number(v) || 0;
    const grossMonthlyIncome = income.wages + income.selfEmploymentIncome + income.otherTaxableIncome;

    const totalDeductions =
      n(deductions.healthInsurance) +
      n(deductions.childHealthInsurance) +
      n(deductions.mandatoryRetirement) +
      n(deductions.unionDues);

    const taxes = estimateMonthlyTaxes({
      wages: income.wages,
      selfEmploymentIncome: income.selfEmploymentIncome,
      otherTaxableIncome: income.otherTaxableIncome,
      pretaxRetirement: n(deductions.mandatoryRetirement) + n(deductions.voluntaryRetirement),
      itemizableHousing: n(deductions.mortgageInterest),
      filingStatus,
      dependents,
    });

    const estimatedTax = taxes.total;
    const netDisposable = Math.max(0, grossMonthlyIncome - estimatedTax - totalDeductions);

    return {
      grossMonthlyIncome,
      totalDeductions,
      adjustedGross: Math.max(0, grossMonthlyIncome - totalDeductions),
      estimatedTax,
      taxBreakdown: taxes,
      netDisposable,
    };
  }
  
  function toMonthlyAmount(field) {
    if (!field || field === "") return 0;
    if (typeof field === "object") {
      const amount = Number(field.amount) || 0;
      const freq = field.frequency || "monthly";
      if (freq === "weekly") return amount * 52 / 12;
      if (freq === "biweekly") return amount * 26 / 12;
      return amount;
    }
    return Number(field) || 0;
  }
  
  export function calculateChildSupport(formData) {
    const {
      numberOfChildren,
      parentAFilingStatus,
      parentBFilingStatus,
      highEarnerTimesharePercent,
      parentADependents,
      parentBDependents,
      parentA,
      parentB,
      deductions,
    } = formData;
  
    const incomeOf = (p) => ({
      wages: toMonthlyAmount(p.monthlyGrossWages),
      selfEmploymentIncome: toMonthlyAmount(p.selfEmploymentIncome),
      otherTaxableIncome: toMonthlyAmount(p.otherTaxableIncome),
    });
    const parentAIncome = incomeOf(parentA);
    const parentBIncome = incomeOf(parentB);
    const kids = Math.min(Math.max(0, Number(numberOfChildren) || 0), 10);
    // Children each parent claims for taxes. Blank = automatic: a Head of
    // Household filer claims all the children, anyone else claims none.
    const dependentsFor = (entered, status) =>
      entered === "" || entered === undefined || entered === null
        ? (status === "head_of_household" ? kids : 0)
        : Math.max(0, Number(entered) || 0);
  
    const parentADeductions = {
      healthInsurance: deductions.parentAHealthInsurance,
      childHealthInsurance: deductions.parentAChildHealthInsurance,
      mandatoryRetirement: deductions.parentAMandatoryRetirement,
      voluntaryRetirement: deductions.parentAVoluntaryRetirement401k,
      unionDues: deductions.parentAUnionDues,
      mortgageInterest: deductions.parentAMortgageInterest,
    };
  
    const parentBDeductions = {
      healthInsurance: deductions.parentBHealthInsurance,
      childHealthInsurance: deductions.parentBChildHealthInsurance,
      mandatoryRetirement: deductions.parentBMandatoryRetirement,
      voluntaryRetirement: deductions.parentBVoluntaryRetirement401k,
      unionDues: deductions.parentBUnionDues,
      mortgageInterest: deductions.parentBMortgageInterest,
    };
  
    const parentANet = calculateNetDisposableIncome(
      parentAIncome,
      parentADeductions,
      parentAFilingStatus,
      dependentsFor(parentADependents, parentAFilingStatus)
    );
  
    const parentBNet = calculateNetDisposableIncome(
      parentBIncome,
      parentBDeductions,
      parentBFilingStatus,
      dependentsFor(parentBDependents, parentBFilingStatus)
    );
  
    const parentAIsHighEarner = parentANet.netDisposable >= parentBNet.netDisposable;
  
    const HN = parentAIsHighEarner
      ? parentANet.netDisposable
      : parentBNet.netDisposable;
  
    const TN = parentANet.netDisposable + parentBNet.netDisposable;
    const Hpercent = highEarnerTimesharePercent / 100;
    const K = calculateK(Hpercent, TN);
    const baseCS = K * (HN - Hpercent * TN);
  
    // No minor children (none, or all aged out) means no child support.
    const numChildren = kids;
    const multiplier = numChildren === 0 ? 0 : CHILD_MULTIPLIERS[numChildren] || 1.0;
    const finalCS = numChildren === 0 ? 0 : baseCS * multiplier;
  
    const childSupportAmount = Math.abs(finalCS);
    const highEarnerPays = finalCS >= 0;
  
    return {
      childSupportAmount,
      highEarnerPays,
      payorName: highEarnerPays
        ? (parentAIsHighEarner ? "Parent A" : "Parent B")
        : (parentAIsHighEarner ? "Parent B" : "Parent A"),
      payeeName: highEarnerPays
        ? (parentAIsHighEarner ? "Parent B" : "Parent A")
        : (parentAIsHighEarner ? "Parent A" : "Parent B"),
      formula: {
        K,
        HN,
        Hpercent,
        TN,
        baseCS,
        multiplier,
        numberOfChildren: numChildren,
      },
      parentA: {
        ...parentANet,
        isHighEarner: parentAIsHighEarner,
        label: "Parent A",
      },
      parentB: {
        ...parentBNet,
        isHighEarner: !parentAIsHighEarner,
        label: "Parent B",
      },
    };
  }