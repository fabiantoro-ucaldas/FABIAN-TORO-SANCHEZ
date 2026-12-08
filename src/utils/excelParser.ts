import * as XLSX from 'xlsx';
import {
  ExcelTableKey,
  FinancialDataset,
  IncomeStatementResult,
  InvestmentFundBalance,
  ProjectAmountRow,
  ProjectRecord,
} from '../types/financial';
import { classifyProject, normalizeText } from './financialEngine';

function parseNumericValue(raw: unknown): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : 0;
  }
  if (raw === null || raw === undefined) return 0;
  let str = String(raw).trim();
  if (!str) return 0;
  const isNegative = str.startsWith('-') || (str.startsWith('(') && str.endsWith(')'));
  str = str.replace(/[$()\s]/g, '');

  // Detecta formato colombiano/europeo con separador de miles '.' y decimal ',' o sin decimales
  const dotCount = (str.match(/\./g) || []).length;
  const commaCount = (str.match(/,/g) || []).length;

  if (dotCount > 1 && commaCount === 0) {
    str = str.replace(/\./g, '');
  } else if (commaCount > 1 && dotCount === 0) {
    str = str.replace(/,/g, '');
  } else if (dotCount === 1 && commaCount === 1) {
    if (str.indexOf('.') < str.indexOf(',')) {
      str = str.replace(/\./g, '').replace(',', '.');
    } else {
      str = str.replace(/,/g, '');
    }
  } else if (dotCount === 1 && commaCount === 0) {
    const parts = str.split('.');
    if (parts[1] && parts[1].length === 3) {
      str = parts.join('');
    }
  } else if (commaCount === 1 && dotCount === 0) {
    const parts = str.split(',');
    if (parts[1] && parts[1].length === 3) {
      str = parts.join('');
    } else {
      str = str.replace(',', '.');
    }
  }

  const parsed = Number(str.replace(/[^\d.-]/g, ''));
  if (!Number.isFinite(parsed)) return 0;
  return isNegative && parsed > 0 ? -parsed : parsed;
}

function findColumnValue(row: Record<string, unknown>, candidates: string[]): unknown {
  const entries = Object.entries(row);
  for (const cand of candidates) {
    const normCand = normalizeText(cand);
    const exact = entries.find(([k]) => normalizeText(k) === normCand);
    if (exact !== undefined) return exact[1];
  }
  for (const cand of candidates) {
    const normCand = normalizeText(cand);
    const partial = entries.find(([k]) => normalizeText(k).includes(normCand));
    if (partial !== undefined) return partial[1];
  }
  return undefined;
}

export interface ParsedExcelResult {
  projects?: ProjectRecord[];
  amountRows?: ProjectAmountRow[];
  rowCount: number;
}

export async function parseExcelTableFile(
  file: File,
  tableKey: ExcelTableKey
): Promise<ParsedExcelResult> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('El archivo Excel no contiene hojas de cálculo.');
  }
  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  if (!rawRows.length) {
    throw new Error('La hoja seleccionada no tiene registros.');
  }

  if (tableKey === 'proyectos') {
    const parsedProjects: ProjectRecord[] = [];
    const seen = new Set<string>();

    for (const row of rawRows) {
      const keys = Object.keys(row);
      const rawCodeVal =
        findColumnValue(row, ['codigo', 'código', 'proyecto', 'id', 'cod']) ?? row[keys[0]];
      const rawNameVal =
        findColumnValue(row, ['nombre', 'denominacion', 'denominación', 'programa', 'descripcion']) ??
        (keys.length > 1 ? row[keys[1]] : '');

      const codeStr = String(rawCodeVal || '').trim();
      const nameStr = String(rawNameVal || '').trim();
      if (!codeStr && !nameStr) continue;

      const combined = codeStr || nameStr;
      const record = classifyProject(combined, nameStr && nameStr !== codeStr ? nameStr : undefined);
      if (!seen.has(record.code)) {
        seen.add(record.code);
        parsedProjects.push(record);
      }
    }

    if (!parsedProjects.length) {
      throw new Error('No se identificaron códigos o nombres de proyectos válidos.');
    }

    return { projects: parsedProjects, rowCount: parsedProjects.length };
  }

  const amountRows: ProjectAmountRow[] = [];
  for (const row of rawRows) {
    const keys = Object.keys(row);
    const rawProject =
      findColumnValue(row, ['proyecto', 'codigo', 'código', 'programa', 'cod']) ?? row[keys[0]];
    const rawAmount =
      findColumnValue(row, [
        'valor',
        'saldo',
        'ingreso',
        'cd_recursos_periodo',
        'cd_recursos_gratuidad',
        'mdo',
        'mod',
        'nomina',
        'nómina',
        'monto',
        'total',
      ]) ?? (keys.length > 1 ? row[keys[1]] : 0);

    const projectCode = String(rawProject || '').trim();
    if (!projectCode) continue;

    const amount = parseNumericValue(rawAmount);
    const resourceRaw = findColumnValue(row, ['recurso', 'cod_recurso', 'fuente']);
    const monthRaw = findColumnValue(row, ['mes', 'periodo', 'período']);

    const defaultResource =
      tableKey === 'ingresos_periodo'
        ? '24'
        : tableKey === 'ingresos_gratuidad'
          ? '8'
          : undefined;

    amountRows.push({
      projectCode,
      amount,
      resourceCode: resourceRaw ? String(resourceRaw).trim() : defaultResource,
      month: monthRaw ? String(monthRaw).trim() : undefined,
    });
  }

  if (!amountRows.length) {
    throw new Error('No se encontraron filas con proyecto y valor numérico.');
  }

  return { amountRows, rowCount: amountRows.length };
}

export function downloadExcelTemplate(tableKey: ExcelTableKey, projects: ProjectRecord[]): void {
  let rows: Record<string, unknown>[] = [];
  let sheetName = 'Datos';
  let fileName = `Plantilla_${tableKey}.xlsx`;

  if (tableKey === 'proyectos') {
    sheetName = 'Tabla_Proyectos';
    fileName = 'Plantilla_Tabla_Proyectos.xlsx';
    rows = projects.map((p) => ({
      Codigo_Proyecto: p.rawCode,
      Nombre_Proyecto: p.displayName,
    }));
  } else if (tableKey === 'saldo_anterior') {
    sheetName = 'Tabla_Saldo_Anterior';
    fileName = 'Plantilla_Tabla_Saldo_Anterior.xlsx';
    rows = projects.map((p) => ({ proyecto: p.rawCode, saldo_anterior: 0 }));
  } else if (tableKey === 'ingresos_periodo') {
    sheetName = 'Tabla_Ingresos_Periodo';
    fileName = 'Plantilla_Tabla_Ingresos_del_Periodo.xlsx';
    rows = projects
      .filter((p) => p.category !== 'FONDO_INVERSION')
      .map((p) => ({ proyecto: p.rawCode, valor_ingreso: 0, Recurso: '24' }));
  } else if (tableKey === 'ingresos_gratuidad') {
    sheetName = 'Tabla_Ingresos_Gratuidad';
    fileName = 'Plantilla_Tabla_Ingresos_Gratuidad.xlsx';
    rows = projects
      .filter((p) => p.category === 'PROGRAMA_ACADEMICO')
      .map((p) => ({ proyecto: p.rawCode, valor_ingreso: 0, Recurso: '8' }));
  } else if (tableKey === 'mod') {
    sheetName = 'Tabla_MOD';
    fileName = 'Plantilla_Tabla_MOD.xlsx';
    rows = projects
      .filter((p) => p.category !== 'FONDO_INVERSION')
      .map((p) => ({ proyecto: p.rawCode, valor_mod: 0, mes: 'Consolidado' }));
  } else if (tableKey === 'cd_periodo') {
    sheetName = 'Tabla_CD_Periodo';
    fileName = 'Plantilla_Tabla_CD_Recursos_Periodo.xlsx';
    rows = projects
      .filter((p) => p.category !== 'FONDO_INVERSION')
      .map((p) => ({ proyecto: p.rawCode, CD_Recursos_Periodo: 0 }));
  } else if (tableKey === 'cd_gratuidad') {
    sheetName = 'Tabla_CD_Gratuidad';
    fileName = 'Plantilla_Tabla_CD_Recursos_Gratuidad.xlsx';
    rows = projects
      .filter((p) => p.category === 'PROGRAMA_ACADEMICO')
      .map((p) => ({ proyecto: p.rawCode, CD_Recursos_Gratuidad: 0 }));
  }

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.writeFile(wb, fileName);
}

export function exportFinancialWorkbook(
  dataset: FinancialDataset,
  statements: IncomeStatementResult[],
  funds: InvestmentFundBalance[]
): void {
  const wb = XLSX.utils.book_new();

  const matrixRows = statements
    .filter((s) => s.project.category !== 'FONDO_INVERSION')
    .map((s) => ({
      Proyecto: s.project.displayName,
      Clasificacion:
        s.project.category === 'PROGRAMA_ACADEMICO' ? 'Programa Académico' : 'Proyecto Específico',
      Ingresos_Periodo: Math.round(s.ingresosPeriodo),
      Ingresos_Gratuidad: Math.round(s.ingresosGratuidad),
      Total_Ingresos: Math.round(s.totalIngresos),
      Costo_MOD: Math.round(s.costoMOD),
      Costos_Directos: Math.round(s.costosDirectos),
      Utilidad_Bruta: Math.round(s.utilidadBruta),
      Transferencia_Nivel_Central_20: Math.round(s.transferenciaNivelCentral20),
      Gastos_Administracion: Math.round(s.gastosAdministracion),
      Utilidad_Operacional: Math.round(s.utilidadOperacional),
      Ingresos_No_Operacionales: Math.round(s.ingresosNoOperacionales),
      Fondo_Facultad_10: Math.round(s.fondoFacultad10),
      Utilidad_Ejercicio: Math.round(s.utilidadEjercicio),
      Saldo_Periodo_Anterior: Math.round(s.saldoPeriodoAnterior),
      Reserva_Presupuestal: Math.round(s.reservaPresupuestal),
      Fondo_Fomento_5: Math.round(s.fondoFomento5),
      Disponibilidad_Inversion: Math.round(s.disponibilidadInversion),
      Estado_Semaforo: s.semaforoLabel,
    }));

  const fundRows = funds.map((f) => ({
    Fondo_Inversion: f.project.displayName,
    Saldo_Anio_Anterior: Math.round(f.saldoAnioAnterior),
    Nuevos_Ingresos: Math.round(f.nuevosIngresos),
    Inversiones: Math.round(f.inversiones),
    Nuevo_Saldo: Math.round(f.nuevoSaldo),
    Fuente_Detalle: f.fuenteIngresosDetalle,
  }));

  const invRows = dataset.investments.map((inv) => ({
    Codigo_Proyecto: inv.projectCode,
    Concepto: inv.concept,
    Valor_Estimado: Math.round(inv.estimatedValue),
    Anio_Objetivo: inv.targetYear,
  }));

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(matrixRows), 'Matriz_Resultados');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(fundRows), 'Fondos_Inversion');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(invRows), 'Inversiones_Proyectadas');

  XLSX.writeFile(wb, `Informe_Financiero_FAIA_${dataset.previousYear}.xlsx`);
}
