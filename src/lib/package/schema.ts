import { z } from "zod";

const positive = z.number().finite().positive().max(1e9);
const count = positive.int();
const nonnegative = z.number().finite().min(0).max(1e9);
const text = (max: number) => z.string().trim().min(1, "Campo obrigatório").max(max);
const dimension = z.object({ length: positive.max(50000), width: positive.max(50000), height: positive.max(50000) });
const photo = z.string().max(2800000).regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/, "Adicione uma imagem JPG válida");

export const scenarioSchema = z.object({
  description: text(180),
  hasBox: z.boolean(),
  box: dimension,
  case: dimension,
  weight: positive.max(100000),
  partsPerBox: count.max(1000000),
  boxesPerCase: count.max(100000),
  photo,
}).superRefine((s, ctx) => {
  if (!s.hasBox && s.boxesPerCase !== 1) ctx.addIssue({ code: "custom", path: ["boxesPerCase"], message: "Sem middle box, use uma unidade por case." });
});

export const packageSchema = z.object({
  version: z.literal(1),
  name: text(60),
  hmc: z.string().trim().regex(/^(?:\d{1,12})?$/, "Informe até 12 dígitos ou deixe o HMC pendente"),
  partNumber: text(40).regex(/^[A-Za-z0-9._ -]+$/, "Part number inválido"),
  partName: text(100),
  model: z.enum(["BR2", "SU2B", "BC4"]),
  origin: z.enum(["KR", "MX", "CH", "IN"]),
  annualDemand: count,
  actual: scenarioSchema,
  proposal: scenarioSchema,
  container: dimension,
  exchangeRate: positive.max(1000),
  inlandBRL: nonnegative,
  oceanUSD: z.object({ KR: nonnegative, MX: nonnegative, CH: nonnegative, IN: nonnegative }),
  costsConfirmed: z.literal(true, { errorMap: () => ({ message: "Confirme as premissas de custos" }) }),
  reviewConfirmed: z.literal(true, { errorMap: () => ({ message: "Confirme a revisão da proposta" }) }),
});

export type PackageData = z.infer<typeof packageSchema>;
export type ScenarioData = z.infer<typeof scenarioSchema>;
export const MIME = "application/vnd.ms-excel.sheet.macroEnabled.12";

export function validateCapacity(data: PackageData) {
  for (const key of ["actual", "proposal"] as const) {
    const s = data[key];
    const c = data.container;
    if (s.case.length > c.length || s.case.width > c.width || s.case.height > c.height) {
      throw new Error(`O case do cenário ${key === "actual" ? "atual" : "proposto"} não cabe na orientação informada do contêiner.`);
    }
  }
}
