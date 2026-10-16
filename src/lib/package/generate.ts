import jpeg from 'jpeg-js';
import { packageManifest, sha256Bytes } from './manifest';
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { packageSchema, validateCapacity, type PackageData } from "./schema";
import { calculate } from "./calculate";

// Only known cells and drawings in the retained template are changed. VBA, styles,
// relationships, custom metadata and other native parts are not reserialized.
const escapeXML = (s: string) => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c]!));

function setCell(xml: string, address: string, value: string | number, formula?: string) {
  const pattern = new RegExp(`<c\\b([^>]*?\\br="${address}"[^>]*?)(?:/>|>([\\s\\S]*?)</c>)`);
  if (!pattern.test(xml)) throw new Error(`Template incompatível: célula ${address} ausente.`);
  return xml.replace(pattern, (_, attrs: string, content = "") => {
    attrs = attrs.replace(/\s+t="[^"]*"/g, "");
    if (typeof value === "string") return `<c${attrs} t="inlineStr"><is><t xml:space="preserve">${escapeXML(value)}</t></is></c>`;
    if (!Number.isFinite(value)) throw new Error(`Resultado inválido em ${address}.`);
    let f = content.match(/<f\b[^>]*(?:\/>|>[\s\S]*?<\/f>)/)?.[0] || "";
    if (formula !== undefined) {
      const fattrs = f.match(/^<f([^>]*)>/)?.[1] || "";
      f = `<f${fattrs}>${escapeXML(formula)}</f>`;
    }
    return `<c${attrs}>${f}<v>${value}</v></c>`;
  });
}

function jpegBytes(dataURL: string) {
  const bytes = Uint8Array.from(atob(dataURL.split(",")[1]), c => c.charCodeAt(0));
  if (bytes.length < 4 || bytes[0] !== 255 || bytes[1] !== 216 || bytes.at(-2) !== 255 || bytes.at(-1) !== 217) throw new Error("Uma das imagens não é um JPEG válido.");
  if(bytes.length>2100000) throw new Error("Foto normalizada excede o limite de 2 MB.");
  const decoded=jpeg.decode(bytes,{useTArray:true,maxResolutionInMP:50,maxMemoryUsageInMB:96});
  if(!decoded.width||!decoded.height) throw new Error("Imagem JPEG inv?lida.");
  return bytes;
}

export async function generateWorkbook(template: Uint8Array, input: unknown, revision = "1"): Promise<{ bytes: Uint8Array; data: PackageData; filename: string }> {
  if(await sha256Bytes(template)!==packageManifest.sha256) throw new Error("Template incompat?vel: hash diferente do original.");
  const data = packageSchema.parse(input);
  validateCapacity(data);
  const r = calculate(data);
  if (![r.annualSaving, r.unitSaving, r.fewerContainers].every(Number.isFinite)) throw new Error("Confira as capacidades e a demanda anual.");
  const parts = unzipSync(template);
  if(await sha256Bytes(parts["xl/vbaProject.bin"])!==packageManifest.vbaSha256) throw new Error("VBA incompat?vel.");
  if (!parts["xl/vbaProject.bin"] || !parts["xl/drawings/drawing1.xml"]) throw new Error("Template Package incompatível.");
  let xml = strFromU8(parts["xl/worksheets/sheet1.xml"]);
  const values: Record<string, string | number> = {
    C6: data.partNumber, D6: data.partName, J6: data.origin, K6: data.annualDemand,
    D36: data.hmc, F36: data.name, AA1: data.model, AC3: data.model,
    D33: data.container.length, E33: data.container.width, F33: data.container.height,
    H30: data.exchangeRate, E27: data.oceanUSD.KR, E28: data.oceanUSD.MX, E29: data.oceanUSD.CH, E30: data.oceanUSD.IN,
    D12: data.actual.hasBox ? data.actual.box.length : 1,
    E12: data.actual.hasBox ? data.actual.box.width : 1,
    F12: data.actual.hasBox ? data.actual.box.height : 0,
    K12: data.proposal.hasBox ? data.proposal.box.length : 1,
    M12: data.proposal.hasBox ? data.proposal.box.width : 1,
    O12: data.proposal.hasBox ? data.proposal.box.height : 0,
    H12: "N/A", Q12: "N/A",
    D13: data.actual.case.length, E13: data.actual.case.width, F13: data.actual.case.height, H13: data.actual.weight,
    K13: data.proposal.case.length, M13: data.proposal.case.width, O13: data.proposal.case.height, Q13: data.proposal.weight,
    D16: data.actual.partsPerBox, D17: data.actual.boxesPerCase,
    K16: data.proposal.partsPerBox, K17: data.proposal.boxesPerCase,
    D18: r.actual.partsPerCase, D19: r.actual.casesPerYear, D20: r.actual.casesPerContainer, D21: r.actual.partsPerContainer, D22: r.actual.containersPerYear,
    K18: r.proposal.partsPerCase, K19: r.proposal.casesPerYear, K20: r.proposal.casesPerContainer, K21: r.proposal.partsPerContainer, K22: r.proposal.containersPerYear,
    J28: data.proposal.boxesPerCase - data.actual.boxesPerCase,
    K28: r.actual.casesPerYear - r.proposal.casesPerYear,
    L28: r.proposal.casesPerYear - r.actual.casesPerYear,
    M28: r.fewerContainers, N28: r.unitSaving, P28: r.unitSaving, Q28: r.annualSaving,
    C9: `Estimativa t\u00e9cnica. ${data.actual.description}\n${r.actual.partsPerCase} parts/case; ${r.actual.casesPerContainer} cases/container; ${r.actual.partsPerContainer} parts/container.`,
    J9: `Estimativa t\u00e9cnica. ${data.proposal.description}\n${r.proposal.partsPerCase} parts/case; ${r.proposal.casesPerContainer} cases/container; ${r.proposal.partsPerContainer} parts/container.`,
  };
  for (let i = 27; i <= 30; i++) {
    values[`F${i}`] = data.inlandBRL / data.exchangeRate;
    const origin = (["KR", "MX", "CH", "IN"] as const)[i - 27];
    values[`G${i}`] = data.oceanUSD[origin] + data.inlandBRL / data.exchangeRate;
  }
  for (const [cell, value] of Object.entries(values)) xml = setCell(xml, cell, value, cell === "F27" ? `${data.inlandBRL}/$H$30` : undefined);
  // Make scenario notes fit in the existing merged cells without shrinking text.
  xml = xml.replace(/<row\b([^>]*\br="9"[^>]*)>/, (_, attrs: string) => `<row${attrs.replace(/\s+(?:ht|customHeight)="[^"]*"/g, "")} ht="84" customHeight="1">`);
  parts["xl/worksheets/sheet1.xml"] = strToU8(xml);
  parts["xl/media/image3.jpeg"] = jpegBytes(data.actual.photo);
  parts["xl/media/image4.jpeg"] = jpegBytes(data.proposal.photo);
  let drawing = strFromU8(parts["xl/drawings/drawing1.xml"]);
  // Remove only sample-specific annotation arrows. Retain the named model marker
  // because legacy VBA may refer to it, and move it to the selected model.
  // Retain every macro button and both original picture anchors.
  drawing = drawing.replace(/<xdr:(twoCellAnchor|oneCellAnchor)\b[^>]*>[\s\S]*?<\/xdr:\1>/g, anchor => {
    if (/<xdr:cNvPr\b[^>]*\bid="(?:13|14|15)"/.test(anchor)) return "";
    if (anchor.includes('name="Bolinha_Modelo"') && data.model !== "SU2B") {
      const column = data.model === "BR2" ? 13 : 16;
      const offset = data.model === "BR2" ? 420000 : 490000;
      anchor = anchor.replace(/(<xdr:from>[\s\S]*?<xdr:col>)\d+(<\/xdr:col><xdr:colOff>)\d+/, `$1${column}$2${offset}`);
      anchor = anchor.replace(/(<xdr:to>[\s\S]*?<xdr:col>)\d+(<\/xdr:col><xdr:colOff>)\d+/, `$1${column}$2${offset + 127000}`);
    }
    if (anchor.includes('r:embed="rId4"') || anchor.includes('r:embed="rId5"')) anchor=anchor.replace(/<a:srcRect\b[^>]*(?:\/>|>[\s\S]*?<\/a:srcRect>)/g, "");
    return anchor;
  });
  parts["xl/drawings/drawing1.xml"] = strToU8(drawing);
  const book = strFromU8(parts["xl/workbook.xml"]);
  parts["xl/workbook.xml"] = strToU8(book.replace(/<calcPr\b[^>]*\/>/, '<calcPr calcId="191029" calcMode="auto" fullCalcOnLoad="1" forceFullCalc="1"/>'));
  // No macros execute, and no payloads are persisted by this service.
  const safeNumber = data.partNumber.replace(/[^A-Za-z0-9._-]/g, "_");
  return { bytes: zipSync(parts, { level: 6 }), data, filename: `Package_${safeNumber}_${data.model}_${revision.replace(/[^A-Za-z0-9_-]/g,"_")}.xlsm` };
}
