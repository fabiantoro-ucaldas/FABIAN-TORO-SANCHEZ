export type ProjectCategory =
  | 'PROGRAMA_ACADEMICO'
  | 'PROYECTO_ESPECIFICO'
  | 'FONDO_INVERSION';

export type AcademicLevel =
  | 'TECNICO_PROFESIONAL'
  | 'TECNOLOGICO'
  | 'PREGRADO'
  | 'MAESTRIA'
  | 'DOCTORADO'
  | 'FACULTAD';

export type ExcelTableKey =
  | 'proyectos'
  | 'saldo_anterior'
  | 'ingresos_periodo'
  | 'ingresos_gratuidad'
  | 'mod'
  | 'cd_periodo'
  | 'cd_gratuidad';

export interface ProjectRecord {
  rawCode: string;
  code: string;
  displayName: string;
  category: ProjectCategory;
  academicLevel: AcademicLevel;
  isTecnicoProfesional: boolean;
}

export interface ProjectAmountRow {
  projectCode: string;
  amount: number;
  resourceCode?: string;
  month?: string;
}

export interface ReclassifiedIncomeEntry {
  id: string;
  projectCode: string;
  amount: number;
  note: string;
  createdByUid?: string;
}

export interface FixedExpenseEntry {
  id: string;
  projectCode: string;
  amount: number;
  notes: string;
  createdByUid?: string;
}

export interface PlannedInvestmentEntry {
  id: string;
  projectCode: string;
  concept: string;
  estimatedValue: number;
  targetYear: number;
  createdByUid?: string;
}

export interface TableUploadMeta {
  fileName: string;
  updatedAt: string;
  rowCount: number;
}

export interface FinancialDataset {
  previousYear: number;
  projects: ProjectRecord[];
  saldoAnterior: ProjectAmountRow[];
  ingresosPeriodo: ProjectAmountRow[];
  ingresosGratuidad: ProjectAmountRow[];
  mod: ProjectAmountRow[];
  cdPeriodo: ProjectAmountRow[];
  cdGratuidad: ProjectAmountRow[];
  reclassifiedIncomes: ReclassifiedIncomeEntry[];
  fixedExpenses: FixedExpenseEntry[];
  investments: PlannedInvestmentEntry[];
  tableMeta: Record<ExcelTableKey, TableUploadMeta>;
}

export type SemaforoStatus = 'OPTIMO' | 'ATENCION' | 'CRITICO';

export interface IncomeStatementResult {
  project: ProjectRecord;
  ingresosPeriodo: number;
  ingresosGratuidad: number;
  totalIngresos: number;
  costoMOD: number;
  costosDirectos: number;
  utilidadBruta: number;
  transferenciaNivelCentral20: number;
  gastosAdministracion: number;
  utilidadOperacional: number;
  ingresosNoOperacionales: number;
  fondoFacultad10: number;
  utilidadEjercicio: number;
  saldoPeriodoAnterior: number;
  reservaPresupuestal: number;
  fondoFomento5: number;
  disponibilidadInversion: number;
  margenOperacionalPct: number;
  margenNetoPct: number;
  coberturaDirectaPct: number;
  semaforo: SemaforoStatus;
  semaforoLabel: string;
  semaforoReason: string;
}

export interface BreakEvenSeriesPoint {
  capacityPct: number;
  label: string;
  costoFijo: number;
  costoTotal: number;
  ingresoTotal: number;
}

export interface BreakEvenAnalysis {
  project: ProjectRecord;
  ingresosTotales: number;
  costoVariableDirecto: number;
  costoFijo: number;
  margenContribucion: number;
  margenContribucionPct: number;
  puntoEquilibrioMonetario: number | null;
  puntoEquilibrioCapacidadPct: number | null;
  excedenteSobreEquilibrio: number;
  alcanzaEquilibrio: boolean;
  series: BreakEvenSeriesPoint[];
}

export interface InvestmentFundBalance {
  project: ProjectRecord;
  fundKey: 'FONDO_FACULTAD' | 'FONDO_FOMENTO' | 'FONDO_EAD';
  saldoAnioAnterior: number;
  nuevosIngresos: number;
  fuenteIngresosDetalle: string;
  inversiones: number;
  nuevoSaldo: number;
}

export interface InvestmentProjectionRow {
  project: ProjectRecord;
  saldoActual: number;
  reservaPresupuestal: number;
  inversionEstimada: number;
  nuevoSaldo: number;
  respetaReserva: boolean;
  excesoSobreReserva: number;
}
