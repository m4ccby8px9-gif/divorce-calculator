"use client";

import { useState } from "react";
import { Check, Scale } from "lucide-react";
import StepFamily from "./steps/StepFamily";
import StepParentAIncome from "./steps/StepParentAIncome";
import StepParentBIncome from "./steps/StepParentBIncome";
import StepDeductions from "./steps/StepDeductions";
import StepResults from "./steps/StepResults";

// ---------------------------------------------------------------------------
// STEP CONFIG
// Centralizing the step labels here means if you ever rename a step or add a
// 5th one later, you only edit this array — the progress bar and the
// next/back logic both read from it automatically.
// ---------------------------------------------------------------------------
const STEPS = [
  { id: 1, label: "Family" },
  { id: 2, label: "Parent A Income" },
  { id: 3, label: "Parent B Income" },
  { id: 4, label: "Deductions" },
  { id: 5, label: "Results" }, 
];

// ---------------------------------------------------------------------------
// SHARED FORM STATE SHAPE
// This is the "single source of truth" object. Every step's inputs write
// into this same object, so data typed in Step 2 is still there if the user
// goes back to Step 1, then forward to Step 2 again, then jumps to Step 4.
// We will expand this shape in later steps (Parent A/B income fields,
// deductions, etc.) — for now it's just enough to prove persistence works.
// ---------------------------------------------------------------------------
const initialFormData = {
  // Step 1: Family
  numberOfChildren: 1,
  parentAFilingStatus: "single",
  parentBFilingStatus: "single",
  parentADependents: "", // blank = automatic (HH filer claims all children)
  parentBDependents: "",
  highEarnerTimesharePercent: 50,

  // Step 2: Parent A Income (placeholder fields, built out in next step)
  parentA: {
    monthlyGrossWages: "",
    selfEmploymentIncome: "",
    otherTaxableIncome: "",
  },

  // Step 3: Parent B Income (placeholder fields, built out in next step)
  parentB: {
    monthlyGrossWages: "",
    selfEmploymentIncome: "",
    otherTaxableIncome: "",
  },

  // Step 4: Deductions (placeholder fields, built out in next step)
  deductions: {
    parentAHealthInsurance: "",
    parentAChildHealthInsurance: "",
    parentAMandatoryRetirement: "",
    parentAVoluntaryRetirement401k: "",
    parentAUnionDues: "",
    parentAMortgageInterest: "",
    parentBHealthInsurance: "",
    parentBChildHealthInsurance: "",
    parentBMandatoryRetirement: "",
    parentBVoluntaryRetirement401k: "",
    parentBUnionDues: "",
    parentBMortgageInterest: "",
  },
};

export default function CalculatorWizard() {
  // currentStep drives which step component renders, and which progress
  // dot is "active". It's just a number from 1 to STEPS.length.
  const [currentStep, setCurrentStep] = useState(1);

  // formData is the single object holding everything the user has typed
  // across ALL steps. Because this useState lives in CalculatorWizard
  // (the parent), and not inside an individual step, it survives step
  // changes — that's the "lifting state up" pattern.
  const [formData, setFormData] = useState(initialFormData);

  const totalSteps = STEPS.length;
  const isFirstStep = currentStep === 1;
  const isLastStep = currentStep === totalSteps;

  // ---------------------------------------------------------------------
  // updateFormData: the ONE function every step component will call to
  // save its inputs back into the shared formData object.
  //
  // Usage from a child step looks like:
  //   updateFormData({ numberOfChildren: 3 })
  //   updateFormData({ parentA: { ...formData.parentA, monthlyGrossWages: "5000" } })
  //
  // Using the functional form of setFormData (prev => ...) avoids stale
  // state bugs if multiple updates happen quickly.
  // ---------------------------------------------------------------------
  const updateFormData = (updates) => {
    setFormData((prev) => ({ ...prev, ...updates }));
  };

  const goNext = () => {
    if (!isLastStep) setCurrentStep((step) => step + 1);
  };
  const resetForm = () => { setCurrentStep(1); setFormData(initialFormData); };

  const goBack = () => {
    
    if (!isFirstStep) setCurrentStep((step) => step - 1);
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* ---------------------------------------------------------- */}
      {/* HEADER BAND: bold navy band with a trust line */}
      {/* ---------------------------------------------------------- */}
      <header className="bg-[#0B1F44] px-4 pb-32 pt-6 text-white">
        <div className="mx-auto w-full max-w-3xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400">
                <Scale size={22} className="text-[#0B1F44]" strokeWidth={2.2} />
              </div>
              <span className="font-display text-lg font-bold">CA Support Calculator</span>
            </div>
            <span className="text-sm text-indigo-200">Free estimate · Updated for 2026 tax rules</span>
          </div>

          <div className="mt-10 flex flex-col gap-5">
            <div className="inline-flex items-center gap-2.5 self-start rounded-full border border-white/25 bg-white/10 py-1.5 pl-2 pr-4">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-green-500">
                <Check size={14} strokeWidth={3} className="text-white" />
              </span>
              <span className="text-sm font-semibold">
                Uses the same guideline formula as California courts
              </span>
            </div>
            <h1 className="font-display text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
              Estimate California child and spousal support in minutes.
            </h1>
            <p className="max-w-2xl text-lg leading-relaxed text-indigo-100">
              Answer a few questions about your family and income. We apply
              Family Code § 4055 and the temporary spousal support guideline to
              give you a monthly estimate.
            </p>
            <div className="flex flex-wrap gap-2.5">
              {["Child support · FC § 4055", "Temporary spousal support", "2026 federal and CA tax"].map((chip) => (
                <span key={chip} className="rounded-lg bg-white/10 px-3.5 py-2 text-sm font-medium">
                  {chip}
                </span>
              ))}
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto -mt-24 w-full max-w-3xl px-4 pb-16">
        {/* ---------------------------------------------------------- */}
        {/* MAIN CONTENT CARD (overlaps the header band) */}
        {/* Each step component receives formData (to read) and
            updateFormData (to write). */}
        {/* ---------------------------------------------------------- */}
        <div className="rounded-2xl bg-white shadow-[0_20px_50px_rgba(11,31,68,0.18)]">
          {/* PROGRESS BAR */}
          <div className="border-b border-slate-100 px-6 py-6 sm:px-8">
            <ProgressBar steps={STEPS} currentStep={currentStep} />
          </div>

          <div className="px-6 pt-7 sm:px-8">
            <p className="text-xs font-bold uppercase tracking-widest text-blue-600">
              Step {currentStep} of {totalSteps}
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-slate-900">
              {STEPS[currentStep - 1].label}
            </h2>
          </div>

          <div className="px-6 py-8 sm:px-8">
            {currentStep === 1 && (
              <StepFamily
                formData={formData}
                updateFormData={updateFormData}
              />
            )}
            {currentStep === 2 && (
              <StepParentAIncome
                formData={formData}
                updateFormData={updateFormData}
              />
            )}
            {currentStep === 3 && (
              <StepParentBIncome
                formData={formData}
                updateFormData={updateFormData}
              />
            )}
            {currentStep === 4 && (
              <StepDeductions formData={formData} updateFormData={updateFormData} />
            )}
            {currentStep === 5 && (
              <StepResults formData={formData} resetForm={resetForm} />
            )}
          </div>

          {/* -------------------------------------------------------- */}
          {/* NAV BUTTONS */}
          {/* -------------------------------------------------------- */}
          <div className="flex items-center justify-between border-t border-slate-100 px-6 py-5 sm:px-8">
            <button
              type="button"
              onClick={goBack}
              disabled={isFirstStep}
              className="rounded-xl border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
            >
              ← Back
            </button>

            <button
              type="button"
              onClick={goNext}
              disabled={isLastStep}
              className="rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-blue-600"
            >
              {isLastStep ? "Done" : `Continue to ${STEPS[currentStep].label} →`}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}

// ---------------------------------------------------------------------------
// PROGRESS BAR SUBCOMPONENT
// Pure presentation — it just looks at currentStep vs each step's id to
// decide whether a dot is "done" (checkmark), "active" (filled blue), or
// "upcoming" (gray outline).
// ---------------------------------------------------------------------------
function ProgressBar({ steps, currentStep }) {
  return (
    <ol className="flex w-full items-center">
      {steps.map((step, index) => {
        const isCompleted = step.id < currentStep;
        const isActive = step.id === currentStep;
        const isLastInList = index === steps.length - 1;

        return (
          <li
            key={step.id}
            className={`flex items-center ${
              isLastInList ? "" : "flex-1"
            }`}
          >
            <div className="flex flex-col items-center">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 text-sm font-semibold transition-colors ${
                  isCompleted
                    ? "border-blue-600 bg-blue-600 text-white"
                    : isActive
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-indigo-50 bg-indigo-50 text-indigo-800"
                }`}
              >
                {isCompleted ? <Check size={18} /> : step.id}
              </div>
              <span
                className={`mt-2 hidden whitespace-nowrap text-xs font-medium sm:block ${
                  isActive ? "font-semibold text-slate-900" : isCompleted ? "text-blue-600" : "text-slate-500"
                }`}
              >
                {step.label}
              </span>
            </div>

            {!isLastInList && (
              <div
                className={`mx-2 h-0.5 flex-1 transition-colors ${
                  isCompleted ? "bg-blue-600" : "bg-slate-200"
                }`}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}


 