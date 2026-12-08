import {
  AcademicLevel,
  BreakEvenAnalysis,
  BreakEvenSeriesPoint,
  FinancialDataset,
  IncomeStatementResult,
  InvestmentFundBalance,
  InvestmentProjectionRow,
  ProjectCategory,
  ProjectRecord,
  SemaforoStatus,
} from '../types/financial';

export const INVESTMENT_FUND_CODES = [
  {
    prefix: '401010214464',
    fullRaw: '401010214464-2006 G8C0001 FONDO ESPECIAL FAC. DE IA E INGENIERIAS',
    fundKey: 'FONDO_FACULTAD' as const,
  },
  {
    prefix: '101010031440',
    fullRaw:
      '101010031440-2025-G8EB011-FONDO PARA EL FOMENTO, DESARROLLO Y FORTALECIMIENTO DE LA FACULTAD DE IA E INGENIERIAS',
    fundKey: 'FONDO_FOMENTO' as const,
  },
  {
    prefix: '401010222644',
    fullRaw: '401010222644-2012 FONDO DE INVERSION EAD INGENIERIAS',
    fundKey: 'FONDO_EAD' as const,
  },
];

export const SPECIFIC_PROJECT_CODES = [
  '301010026096',
  '302010022124',
  '306010026948',
  '302010113997',
  '402030130740',
];

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
}

export function extractBaseProjectCode(raw: string): string {
  const trimmed = String(raw || '').trim();
  const match = trimmed.match(/^(\d{6,15})/);
  if (match) return match[1];
  const token = trimmed.split(/[\s-]+/)[0];
  return token || trimmed;
}

export function extractProjectDisplayName(rawCodeOrName: string, explicitName?: string): string {
  const candidate = (explicitName && explicitName.trim().length > 0 ? explicitName : rawCodeOrName).trim();
  if (!candidate) return 'PROYECTO SIN NOMBRE';

  // Elimina prefijos típicos como:
  // "101010031326-2025-G8EB010- TECNICO EN PROGRAMACIÓN WEB"
  // "401010214464-2006 G8C0001 FONDO ESPECIAL FAC. DE IA E INGENIERIAS"
  // "302010113997- 2006 G8ED002  UTA- PRODUCCION Y SERVICIOS..."
  let cleaned = candidate
    .replace(/^\d{6,15}\s*[-–]?\s*/i, '')
    .replace(/^(19|20)\d{2}\s*[-–]?\s*/i, '')
    .replace(/^G8[A-Z0-9]{2,8}\s*[-–]?\s*/i, '')
    .replace(/^[-–\s]+/, '')
    .trim();

  // En caso de un segundo código de centro de costo antes del texto
  cleaned = cleaned.replace(/^G8[A-Z0-9]{2,8}\s*[-–]?\s*/i, '').trim();

  return cleaned || candidate;
}

export function inferAcademicLevel(displayName: string, category: ProjectCategory): AcademicLevel {
  if (category !== 'PROGRAMA_ACADEMICO') {
    return 'FACULTAD';
  }
  const norm = normalizeText(displayName);
  if (norm.includes('DOCTORADO')) return 'DOCTORADO';
  if (norm.includes('MAESTRIA') || norm.includes('ESPECIALIZAC')) return 'MAESTRIA';
  if (norm.includes('TECNICO')) return 'TECNICO_PROFESIONAL';
  if (norm.includes('TECNOLOG')) return 'TECNOLOGICO';
  return 'PREGRADO';
}

export function classifyProject(rawCode: string, rawName?: string): ProjectRecord {
  const trimmedRaw = String(rawCode || '').trim();
  const baseCode = extractBaseProjectCode(trimmedRaw);
  const normAll = normalizeText(`${trimmedRaw} ${rawName || ''}`);

  let category: ProjectCategory = 'PROGRAMA_ACADEMICO';
  if (
    INVESTMENT_FUND_CODES.some((f) => baseCode === f.prefix || normAll.includes(f.prefix)) ||
    normAll.includes('FONDO ESPECIAL FAC') ||
    normAll.includes('FONDO PARA EL FOMENTO') ||
    normAll.includes('FONDO DE INVERSION EAD')
  ) {
    category = 'FONDO_INVERSION';
  } else if (
    SPECIFIC_PROJECT_CODES.some((code) => baseCode === code || normAll.includes(code)) ||
    normAll.includes('PROGRAMA DE EDUCACION VIRTUAL') ||
    normAll.includes('CENTRO DE INVESTIGACION,INNOVACION') ||
    normAll.includes('SPARGO CAFE') ||
    normAll.includes('UNIDAD TECNOLOGICA DE ALIMENTOS') ||
    normAll.includes('EDIFICIO EL PARQUE')
  ) {
    category = 'PROYECTO_ESPECIFICO';
  }

  const displayName = extractProjectDisplayName(trimmedRaw, rawName);
  const academicLevel = inferAcademicLevel(displayName, category);

  return {
    rawCode: trimmedRaw,
    code: baseCode,
    displayName,
    category,
    academicLevel,
    isTecnicoProfesional: category === 'PROGRAMA_ACADEMICO' && academicLevel === 'TECNICO_PROFESIONAL',
  };
}

export function matchesProjectCode(rowProjectCode: string, project: ProjectRecord): boolean {
  const rowTrimmed = String(rowProjectCode || '').trim();
  if (!rowTrimmed) return false;
  if (rowTrimmed === project.rawCode || rowTrimmed === project.code) return true;
  const rowBase = extractBaseProjectCode(rowTrimmed);
  if (rowBase && project.code && rowBase === project.code) return true;
  return normalizeText(extractProjectDisplayName(rowTrimmed)) === normalizeText(project.displayName);
}

export function computeProjectIncomeStatement(
  project: ProjectRecord,
  dataset: FinancialDataset
): IncomeStatementResult {
  const sumRows = (rows: { projectCode: string; amount: number }[]) =>
    rows.reduce((acc, r) => (matchesProjectCode(r.projectCode, project) ? acc + (Number(r.amount) || 0) : acc), 0);

  const ingresosPeriodo = sumRows(dataset.ingresosPeriodo);
  const ingresosGratuidad = sumRows(dataset.ingresosGratuidad);
  const totalIngresos = ingresosPeriodo + ingresosGratuidad;

  const costoMOD = sumRows(dataset.mod);
  const costosDirectos = sumRows(dataset.cdPeriodo) + sumRows(dataset.cdGratuidad);
  const utilidadBruta = totalIngresos - costoMOD - costosDirectos;

  // Regla institucional: el 20% sobre Tabla_Ingresos_del_Periodo aplica únicamente a Programas Académicos
  const transferenciaNivelCentral20 =
    project.category === 'PROGRAMA_ACADEMICO' ? ingresosPeriodo * 0.2 : 0;

  const gastosAdministracion = dataset.fixedExpenses.reduce(
    (acc, r) => (matchesProjectCode(r.projectCode, project) ? acc + (Number(r.amount) || 0) : acc),
    0
  );

  const utilidadOperacional = utilidadBruta - transferenciaNivelCentral20 - gastosAdministracion;

  const ingresosNoOperacionales = dataset.reclassifiedIncomes.reduce(
    (acc, r) => (matchesProjectCode(r.projectCode, project) ? acc + (Number(r.amount) || 0) : acc),
    0
  );

  const fondoFacultad10 = totalIngresos * 0.1;
  const utilidadEjercicio = utilidadOperacional + ingresosNoOperacionales - fondoFacultad10;

  const saldoPeriodoAnterior = sumRows(dataset.saldoAnterior);
  const reservaPresupuestal = (utilidadEjercicio + saldoPeriodoAnterior) * 0.2;
  const fondoFomento5 = utilidadEjercicio * 0.05;
  const disponibilidadInversion =
    utilidadEjercicio + saldoPeriodoAnterior - reservaPresupuestal - fondoFomento5;

  const margenOperacionalPct = totalIngresos > 0 ? (utilidadOperacional / totalIngresos) * 100 : 0;
  const margenNetoPct = totalIngresos > 0 ? (utilidadEjercicio / totalIngresos) * 100 : 0;
  const coberturaDirectaPct =
    totalIngresos > 0 ? ((costoMOD + costosDirectos) / totalIngresos) * 100 : 0;

  let semaforo: SemaforoStatus = 'OPTIMO';
  let semaforoLabel = 'Óptimo · Superávit saludable';
  let semaforoReason = 'Margen operacional y disponibilidad de inversión positivos.';

  if (utilidadOperacional < 0 || disponibilidadInversion < 0) {
    semaforo = 'CRITICO';
    semaforoLabel = 'Crítico · Déficit operacional';
    semaforoReason =
      utilidadOperacional < 0
        ? 'Utilidad operacional negativa; los costos superan los ingresos netos.'
        : 'Disponibilidad de inversión negativa tras descontar reserva y aportes.';
  } else if (margenOperacionalPct < 15 || disponibilidadInversion < reservaPresupuestal) {
    semaforo = 'ATENCION';
    semaforoLabel = 'Atención · Margen ajustado';
    semaforoReason =
      margenOperacionalPct < 15
        ? 'Margen operacional por debajo del 15% objetivo.'
        : 'Disponibilidad inferior a la reserva presupuestal calculada.';
  }

  return {
    project,
    ingresosPeriodo,
    ingresosGratuidad,
    totalIngresos,
    costoMOD,
    costosDirectos,
    utilidadBruta,
    transferenciaNivelCentral20,
    gastosAdministracion,
    utilidadOperacional,
    ingresosNoOperacionales,
    fondoFacultad10,
    utilidadEjercicio,
    saldoPeriodoAnterior,
    reservaPresupuestal,
    fondoFomento5,
    disponibilidadInversion,
    margenOperacionalPct,
    margenNetoPct,
    coberturaDirectaPct,
    semaforo,
    semaforoLabel,
    semaforoReason,
  };
}

export function consolidateStatements(
  statements: IncomeStatementResult[],
  label: string,
  code = 'CONSOLIDADO'
): IncomeStatementResult {
  const sum = (fn: (s: IncomeStatementResult) => number) =>
    statements.reduce((acc, s) => acc + fn(s), 0);

  const ingresosPeriodo = sum((s) => s.ingresosPeriodo);
  const ingresosGratuidad = sum((s) => s.ingresosGratuidad);
  const totalIngresos = sum((s) => s.totalIngresos);
  const costoMOD = sum((s) => s.costoMOD);
  const costosDirectos = sum((s) => s.costosDirectos);
  const utilidadBruta = sum((s) => s.utilidadBruta);
  const transferenciaNivelCentral20 = sum((s) => s.transferenciaNivelCentral20);
  const gastosAdministracion = sum((s) => s.gastosAdministracion);
  const utilidadOperacional = sum((s) => s.utilidadOperacional);
  const ingresosNoOperacionales = sum((s) => s.ingresosNoOperacionales);
  const fondoFacultad10 = sum((s) => s.fondoFacultad10);
  const utilidadEjercicio = sum((s) => s.utilidadEjercicio);
  const saldoPeriodoAnterior = sum((s) => s.saldoPeriodoAnterior);
  const reservaPresupuestal = sum((s) => s.reservaPresupuestal);
  const fondoFomento5 = sum((s) => s.fondoFomento5);
  const disponibilidadInversion = sum((s) => s.disponibilidadInversion);

  const margenOperacionalPct = totalIngresos > 0 ? (utilidadOperacional / totalIngresos) * 100 : 0;
  const margenNetoPct = totalIngresos > 0 ? (utilidadEjercicio / totalIngresos) * 100 : 0;
  const coberturaDirectaPct =
    totalIngresos > 0 ? ((costoMOD + costosDirectos) / totalIngresos) * 100 : 0;

  let semaforo: SemaforoStatus = 'OPTIMO';
  let semaforoLabel = 'Óptimo · Consolidado favorable';
  let semaforoReason = 'El agregado mantiene superávit operacional y capacidad de inversión.';
  if (utilidadOperacional < 0 || disponibilidadInversion < 0) {
    semaforo = 'CRITICO';
    semaforoLabel = 'Crítico · Déficit consolidado';
    semaforoReason = 'El consolidado presenta déficit operacional o disponibilidad negativa.';
  } else if (margenOperacionalPct < 15) {
    semaforo = 'ATENCION';
    semaforoLabel = 'Atención · Margen estrecho';
    semaforoReason = 'El margen operacional consolidado está por debajo del 15%.';
  }

  return {
    project: {
      rawCode: code,
      code,
      displayName: label,
      category: 'PROGRAMA_ACADEMICO',
      academicLevel: 'FACULTAD',
      isTecnicoProfesional: false,
    },
    ingresosPeriodo,
    ingresosGratuidad,
    totalIngresos,
    costoMOD,
    costosDirectos,
    utilidadBruta,
    transferenciaNivelCentral20,
    gastosAdministracion,
    utilidadOperacional,
    ingresosNoOperacionales,
    fondoFacultad10,
    utilidadEjercicio,
    saldoPeriodoAnterior,
    reservaPresupuestal,
    fondoFomento5,
    disponibilidadInversion,
    margenOperacionalPct,
    margenNetoPct,
    coberturaDirectaPct,
    semaforo,
    semaforoLabel,
    semaforoReason,
  };
}

export function computeBreakEvenAnalysis(statement: IncomeStatementResult): BreakEvenAnalysis {
  const ingresosTotales = statement.totalIngresos;
  const costoVariableDirecto =
    statement.costoMOD + statement.costosDirectos + statement.transferenciaNivelCentral20;
  const costoFijo = statement.gastosAdministracion + statement.fondoFacultad10;
  const margenContribucion = ingresosTotales - costoVariableDirecto;
  const margenContribucionPct =
    ingresosTotales > 0 ? (margenContribucion / ingresosTotales) * 100 : 0;

  const alcanzaEquilibrio = margenContribucion > 0 && ingresosTotales > 0;
  const ratioPE = alcanzaEquilibrio ? costoFijo / margenContribucion : null;
  const puntoEquilibrioCapacidadPct = ratioPE !== null ? ratioPE * 100 : null;
  const puntoEquilibrioMonetario = ratioPE !== null ? ingresosTotales * ratioPE : null;
  const excedenteSobreEquilibrio =
    puntoEquilibrioMonetario !== null ? ingresosTotales - puntoEquilibrioMonetario : -costoFijo;

  // Escala eje X hasta al menos 160% o 1.4x el punto de equilibrio para visualizar zona de pérdidas y utilidades
  const maxPct = Math.min(
    240,
    Math.max(150, puntoEquilibrioCapacidadPct ? Math.ceil((puntoEquilibrioCapacidadPct * 1.45) / 20) * 20 : 160)
  );
  const steps = [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((f) => Math.round((f * maxPct) / 2));
  const uniquePcts = Array.from(new Set(steps)).sort((a, b) => a - b);

  const series: BreakEvenSeriesPoint[] = uniquePcts.map((pct) => {
    const ratio = pct / 100;
    return {
      capacityPct: pct,
      label: `${pct}%`,
      costoFijo,
      costoTotal: costoFijo + costoVariableDirecto * ratio,
      ingresoTotal: ingresosTotales * ratio,
    };
  });

  return {
    project: statement.project,
    ingresosTotales,
    costoVariableDirecto,
    costoFijo,
    margenContribucion,
    margenContribucionPct,
    puntoEquilibrioMonetario,
    puntoEquilibrioCapacidadPct,
    excedenteSobreEquilibrio,
    alcanzaEquilibrio,
    series,
  };
}

export function computeInvestmentFundsBalance(
  dataset: FinancialDataset,
  allStatements: IncomeStatementResult[]
): InvestmentFundBalance[] {
  const nonFundStatements = allStatements.filter((s) => s.project.category !== 'FONDO_INVERSION');
  const techPrograms = nonFundStatements.filter((s) => s.project.isTecnicoProfesional);

  const sumFondoFacultad10 = nonFundStatements.reduce((acc, s) => acc + Math.max(0, s.fondoFacultad10), 0);
  const sumFondoFomento5 = nonFundStatements.reduce((acc, s) => acc + Math.max(0, s.fondoFomento5), 0);
  const sumEad40Tecnicos = techPrograms.reduce(
    (acc, s) => acc + Math.max(0, s.disponibilidadInversion) * 0.4,
    0
  );

  const fundProjects = dataset.projects.filter((p) => p.category === 'FONDO_INVERSION');

  return INVESTMENT_FUND_CODES.map((def) => {
    const matched =
      fundProjects.find((p) => p.code === def.prefix || normalizeText(p.rawCode).includes(def.prefix)) ||
      classifyProject(def.fullRaw);

    const saldoAnioAnterior = dataset.saldoAnterior.reduce(
      (acc, r) => (matchesProjectCode(r.projectCode, matched) ? acc + (Number(r.amount) || 0) : acc),
      0
    );

    const directReclassified = dataset.reclassifiedIncomes.reduce(
      (acc, r) => (matchesProjectCode(r.projectCode, matched) ? acc + (Number(r.amount) || 0) : acc),
      0
    );

    const directPeriodo = dataset.ingresosPeriodo.reduce(
      (acc, r) => (matchesProjectCode(r.projectCode, matched) ? acc + (Number(r.amount) || 0) : acc),
      0
    );

    const registeredInvestments = dataset.investments.reduce(
      (acc, inv) =>
        matchesProjectCode(inv.projectCode, matched) ? acc + (Number(inv.estimatedValue) || 0) : acc,
      0
    );

    const executedCosts =
      dataset.mod.reduce(
        (acc, r) => (matchesProjectCode(r.projectCode, matched) ? acc + (Number(r.amount) || 0) : acc),
        0
      ) +
      dataset.cdPeriodo.reduce(
        (acc, r) => (matchesProjectCode(r.projectCode, matched) ? acc + (Number(r.amount) || 0) : acc),
        0
      ) +
      dataset.fixedExpenses.reduce(
        (acc, r) => (matchesProjectCode(r.projectCode, matched) ? acc + (Number(r.amount) || 0) : acc),
        0
      );

    let nuevosIngresos = directPeriodo + directReclassified;
    let fuenteIngresosDetalle = 'Ingresos directos y reclasificados del periodo';

    if (def.fundKey === 'FONDO_FACULTAD') {
      nuevosIngresos += sumFondoFacultad10;
      fuenteIngresosDetalle = '10% del Total de Ingresos de Programas y Proyectos + ingresos directos';
    } else if (def.fundKey === 'FONDO_FOMENTO') {
      nuevosIngresos += sumFondoFomento5;
      fuenteIngresosDetalle = '5% de la Utilidad del Ejercicio de Programas y Proyectos + ingresos directos';
    } else if (def.fundKey === 'FONDO_EAD') {
      nuevosIngresos += sumEad40Tecnicos;
      fuenteIngresosDetalle =
        '40% de la Disponibilidad de Inversión de Programas Técnicos Profesionales + ingresos directos';
    }

    const inversiones = registeredInvestments + executedCosts;
    const nuevoSaldo = saldoAnioAnterior - inversiones + nuevosIngresos;

    return {
      project: matched,
      fundKey: def.fundKey,
      saldoAnioAnterior,
      nuevosIngresos,
      fuenteIngresosDetalle,
      inversiones,
      nuevoSaldo,
    };
  });
}

export function computeInvestmentProjections(
  dataset: FinancialDataset,
  allStatements: IncomeStatementResult[],
  fundBalances: InvestmentFundBalance[]
): InvestmentProjectionRow[] {
  return dataset.projects.map((project) => {
    const statement = allStatements.find((s) => s.project.code === project.code);
    const fundBalance = fundBalances.find((f) => f.project.code === project.code);

    // Saldo actual disponible para proyectar inversiones del próximo año:
    // Para Fondos de Inversión: Saldo Anterior + Nuevos Ingresos (antes de nuevas inversiones).
    // Para Programas Académicos y Proyectos Específicos: Disponibilidad Inversión + Reserva Presupuestal + Saldo Anterior = Utilidad tras Fondo Fomento,
    // tomando como referencia la disponibilidad total acumulable o Disponibilidad + Reserva para validar la regla de reserva.
    const saldoActual =
      project.category === 'FONDO_INVERSION'
        ? (fundBalance?.saldoAnioAnterior || 0) + (fundBalance?.nuevosIngresos || 0)
        : Math.max(0, (statement?.disponibilidadInversion || 0) + (statement?.reservaPresupuestal || 0));

    const reservaPresupuestal =
      project.category === 'PROGRAMA_ACADEMICO' ? Math.max(0, statement?.reservaPresupuestal || 0) : 0;

    const inversionEstimada = dataset.investments.reduce(
      (acc, inv) =>
        matchesProjectCode(inv.projectCode, project) ? acc + (Number(inv.estimatedValue) || 0) : acc,
      0
    );

    const nuevoSaldo = saldoActual - inversionEstimada;
    const respetaReserva =
      project.category === 'PROGRAMA_ACADEMICO' ? nuevoSaldo >= reservaPresupuestal : nuevoSaldo >= 0;
    const excesoSobreReserva =
      project.category === 'PROGRAMA_ACADEMICO'
        ? Math.max(0, reservaPresupuestal - nuevoSaldo)
        : Math.max(0, -nuevoSaldo);

    return {
      project,
      saldoActual,
      reservaPresupuestal,
      inversionEstimada,
      nuevoSaldo,
      respetaReserva,
      excesoSobreReserva,
    };
  });
}

export function formatCOP(value: number): string {
  const rounded = Math.round(value || 0);
  const abs = Math.abs(rounded);
  const formatted = new Intl.NumberFormat('es-CO', {
    maximumFractionDigits: 0,
  }).format(abs);
  return rounded < 0 ? `-$ ${formatted}` : `$ ${formatted}`;
}

export function formatCompactCOP(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}$ ${(abs / 1_000_000_000).toFixed(2)} MM`;
  }
  if (abs >= 1_000_000) {
    return `${sign}$ ${(abs / 1_000_000).toFixed(1)} M`;
  }
  return formatCOP(value);
}
