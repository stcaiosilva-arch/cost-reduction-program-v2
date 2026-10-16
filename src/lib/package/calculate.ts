import type { PackageData, ScenarioData } from "./schema";

type CalculationData = Pick<PackageData, "annualDemand" | "actual" | "proposal" | "container" | "origin" | "oceanUSD" | "inlandBRL" | "exchangeRate">;

export function calculateScenario(s: ScenarioData, container: PackageData["container"], demand: number) {
  if (![s.case.length,s.case.width,s.case.height,container.length,container.width,container.height,demand,s.partsPerBox,s.boxesPerCase].every(v=>Number.isFinite(v)&&v>0) || !Number.isInteger(s.partsPerBox) || !Number.isInteger(s.boxesPerCase)) throw new Error("Preencha dimens?es, demanda e quantidades v?lidas.");
  const partsPerCase = s.partsPerBox * s.boxesPerCase;
  const casesPerContainer = Math.floor(container.length / s.case.length) * Math.floor(container.width / s.case.width) * Math.floor(container.height / s.case.height);
  const partsPerContainer = casesPerContainer * partsPerCase;
  if(!Number.isSafeInteger(partsPerContainer)||partsPerContainer<=0) throw new Error("Capacidade inv?lida na orienta??o informada.");
  return {
    partsPerCase, casesPerContainer, partsPerContainer,
    casesPerYear: demand / partsPerCase,
    containersPerYear: partsPerContainer > 0 ? demand / partsPerContainer : NaN,
  };
}

export function calculate(data: CalculationData) {
  if(!Number.isFinite(data.exchangeRate)||data.exchangeRate<=0||![data.inlandBRL,...Object.values(data.oceanUSD)].every(v=>Number.isFinite(v)&&v>=0)) throw new Error("Confirme custos e c?mbio v?lidos.");
  const actual = calculateScenario(data.actual, data.container, data.annualDemand);
  const proposal = calculateScenario(data.proposal, data.container, data.annualDemand);
  const fewerContainers = actual.containersPerYear - proposal.containersPerYear;
  const shippingCostBRL = data.oceanUSD[data.origin] * data.exchangeRate + data.inlandBRL;
  const annualSaving = fewerContainers * shippingCostBRL;
  if(!Number.isFinite(annualSaving)||!Number.isFinite(annualSaving/data.annualDemand)) throw new Error("Resultado fora do limite num?rico.");
  return {
    actual, proposal, fewerContainers, shippingCostBRL, annualSaving,
    unitSaving: annualSaving / data.annualDemand,
    capacityGain: (proposal.partsPerContainer / actual.partsPerContainer - 1) * 100,
  };
}
