import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, Printer, Table2 } from 'lucide-react';
import { FinancialDataset, IncomeStatementResult } from '../types/financial';
import { consolidateStatements, formatCOP } from '../utils/financialEngine';

interface IncomeStatementViewProps {
  dataset: FinancialDataset;
  allStatements: IncomeStatementResult[];
  initialSelectedCode?: string | null;
  onExportExcel: () => void;
}

type ReportSubTab = 'PROGRAMAS' | 'MATRIZ' | 'ESPECIFICOS';

interface StatementRowDef {
  label: string;
  value: number;
  isSubtotal?: boolean;
  note?: string;
}

function buildStatementRows(s: IncomeStatementResult): StatementRowDef[] {
  return [
    { label: 'INGRESOS DEL PERIODO', value: s.ingresosPeriodo },
    { label: 'INGRESOS GRATUIDAD', value: s.ingresosGratuidad },
    { label: '= TOTAL INGRESOS', value: s.totalIngresos, isSubtotal: true },
    { label: '(-) COSTO MOD', value: s.costoMOD },
    { label: '(-) COSTOS DIRECTOS', value: s.costosDirectos },
    { label: '= UTILIDAD BRUTA', value: s.utilidadBruta, isSubtotal: true },
    {
      label: '(-) TRANSFERENCIA NIVEL CENTRAL 20%',
      value: s.transferenciaNivelCentral20,
      note:
        s.project.category === 'PROYECTO_ESPECIFICO'
          ? 'No aplica (exclusivo programas académicos)'
          : '20% sobre Ingresos del Periodo',
    },
    { label: '(-) GASTOS DE ADMINISTRACION', value: s.gastosAdministracion },
    { label: '= UTILIDAD OPERACIONAL', value: s.utilidadOperacional, isSubtotal: true },
    { label: '(+) INGRESOS NO OPERACIONALES', value: s.ingresosNoOperacionales },
    { label: '(-) FONDO FACULTAD 10%', value: s.fondoFacultad10 },
    { label: '= UTILIDAD DEL EJERCICIO', value: s.utilidadEjercicio, isSubtotal: true },
    { label: '(+) SALDO PERIODO ANTERIOR', value: s.saldoPeriodoAnterior },
    {
      label: '(-) RESERVA PRESUPUESTAL',
      value: s.reservaPresupuestal,
      note: '20% de (Utilidad del Ejercicio + Saldo Periodo Anterior)',
    },
    { label: '(-) FONDO FOMENTO 5%', value: s.fondoFomento5 },
    { label: '= DISPONIBILIDAD INVERSION', value: s.disponibilidadInversion, isSubtotal: true },
  ];
}

export const IncomeStatementView: React.FC<IncomeStatementViewProps> = ({
  dataset,
  allStatements,
  initialSelectedCode,
  onExportExcel,
}) => {
  const programStatements = useMemo(
    () => allStatements.filter((s) => s.project.category === 'PROGRAMA_ACADEMICO'),
    [allStatements]
  );

  const specificStatements = useMemo(
    () => allStatements.filter((s) => s.project.category === 'PROYECTO_ESPECIFICO'),
    [allStatements]
  );

  const initialSubTab: ReportSubTab = useMemo(() => {
    if (
      initialSelectedCode &&
      specificStatements.some((s) => s.project.code === initialSelectedCode)
    ) {
      return 'ESPECIFICOS';
    }
    return 'PROGRAMAS';
  }, [initialSelectedCode, specificStatements]);

  const [subTab, setSubTab] = useState<ReportSubTab>(initialSubTab);
  const [selectedProgramCode, setSelectedProgramCode] = useState<string>(
    initialSelectedCode && programStatements.some((s) => s.project.code === initialSelectedCode)
      ? initialSelectedCode
      : 'TODOS'
  );
  const [selectedSpecificCode, setSelectedSpecificCode] = useState<string>(
    initialSelectedCode && specificStatements.some((s) => s.project.code === initialSelectedCode)
      ? initialSelectedCode
      : 'TODOS'
  );
  const [levelFilter, setLevelFilter] = useState<string>('TODOS');
  const [matrixFilter, setMatrixFilter] = useState<'TODOS' | 'PROGRAMA_ACADEMICO' | 'PROYECTO_ESPECIFICO'>('TODOS');

  const filteredProgramsByLevel = useMemo(() => {
    if (levelFilter === 'TODOS') return programStatements;
    return programStatements.filter((s) => s.project.academicLevel === levelFilter);
  }, [programStatements, levelFilter]);

  const activeProgramStatement = useMemo(() => {
    if (selectedProgramCode === 'TODOS') {
      return consolidateStatements(
        filteredProgramsByLevel,
        levelFilter === 'TODOS'
          ? 'CONSOLIDADO TODOS LOS PROGRAMAS ACADÉMICOS'
          : `CONSOLIDADO PROGRAMAS (${levelFilter.replace('_', ' ')})`,
        'TODOS_PROGRAMAS'
      );
    }
    return (
      programStatements.find((s) => s.project.code === selectedProgramCode) ||
      consolidateStatements(filteredProgramsByLevel, 'CONSOLIDADO TODOS LOS PROGRAMAS ACADÉMICOS')
    );
  }, [selectedProgramCode, filteredProgramsByLevel, programStatements, levelFilter]);

  const activeSpecificStatement = useMemo(() => {
    if (selectedSpecificCode === 'TODOS') {
      const consolidated = consolidateStatements(
        specificStatements,
        'CONSOLIDADO TODOS LOS PROYECTOS ESPECÍFICOS',
        'TODOS_ESPECIFICOS'
      );
      return {
        ...consolidated,
        project: { ...consolidated.project, category: 'PROYECTO_ESPECIFICO' as const },
      };
    }
    return (
      specificStatements.find((s) => s.project.code === selectedSpecificCode) ||
      specificStatements[0]
    );
  }, [selectedSpecificCode, specificStatements]);

  const matrixStatements = useMemo(() => {
    return allStatements.filter((s) => {
      if (s.project.category === 'FONDO_INVERSION') return false;
      if (matrixFilter !== 'TODOS' && s.project.category !== matrixFilter) return false;
      return true;
    });
  }, [allStatements, matrixFilter]);

  const activeStatement =
    subTab === 'PROGRAMAS' ? activeProgramStatement : activeSpecificStatement;
  const rows = activeStatement ? buildStatementRows(activeStatement) : [];

  return (
    <div className="space-y-5">
      {/* Barra superior de navegación de informes */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 no-print">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('PROGRAMAS')}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'PROGRAMAS'
                ? 'bg-[#003b70] text-white'
                : 'bg-slate-100 text-[#4d4d4d] hover:bg-slate-200'
            }`}
          >
            Estado de Resultados · Programas
          </button>
          <button
            type="button"
            onClick={() => setSubTab('ESPECIFICOS')}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'ESPECIFICOS'
                ? 'bg-[#003b70] text-white'
                : 'bg-slate-100 text-[#4d4d4d] hover:bg-slate-200'
            }`}
          >
            Proyectos Específicos
          </button>
          <button
            type="button"
            onClick={() => setSubTab('MATRIZ')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'MATRIZ'
                ? 'bg-[#003b70] text-white'
                : 'bg-slate-100 text-[#4d4d4d] hover:bg-slate-200'
            }`}
          >
            <Table2 className="w-3.5 h-3.5" />
            Matriz Proyectos × Rubros
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-[#003b70] text-xs font-semibold hover:bg-slate-50"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#e1753a]" />
            Exportar Excel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-[#003b70] text-xs font-semibold hover:bg-slate-50"
          >
            <Printer className="w-3.5 h-3.5" />
            Imprimir
          </button>
        </div>
      </div>

      {/* Sub-vista A y C: Estado de Resultados Vertical (fiel al formato institucional) */}
      {(subTab === 'PROGRAMAS' || subTab === 'ESPECIFICOS') && activeStatement && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          {/* Filtros */}
          <div className="p-4 border-b border-slate-200 bg-slate-50/60 flex flex-col md:flex-row md:items-center md:justify-between gap-3 no-print">
            {subTab === 'PROGRAMAS' ? (
              <div className="flex flex-wrap items-center gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#4d4d4d] mb-1">
                    Programa Académico
                  </label>
                  <select
                    value={selectedProgramCode}
                    onChange={(e) => setSelectedProgramCode(e.target.value)}
                    className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-md bg-white text-[#003b70] min-w-[280px]"
                  >
                    <option value="TODOS">Todos los Programas Académicos (Consolidado)</option>
                    {filteredProgramsByLevel.map((s) => (
                      <option key={s.project.code} value={s.project.code}>
                        {s.project.displayName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#4d4d4d] mb-1">
                    Nivel Académico
                  </label>
                  <select
                    value={levelFilter}
                    onChange={(e) => {
                      setLevelFilter(e.target.value);
                      setSelectedProgramCode('TODOS');
                    }}
                    className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-md bg-white text-[#1e293b]"
                  >
                    <option value="TODOS">Todos los niveles</option>
                    <option value="TECNICO_PROFESIONAL">Técnico Profesional</option>
                    <option value="TECNOLOGICO">Tecnológico</option>
                    <option value="PREGRADO">Pregrado / Ingeniería</option>
                    <option value="MAESTRIA">Maestría</option>
                    <option value="DOCTORADO">Doctorado</option>
                  </select>
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#4d4d4d] mb-1">
                  Proyecto Específico
                </label>
                <select
                  value={selectedSpecificCode}
                  onChange={(e) => setSelectedSpecificCode(e.target.value)}
                  className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-md bg-white text-[#003b70] min-w-[340px]"
                >
                  <option value="TODOS">Todos los Proyectos Específicos (Consolidado)</option>
                  {specificStatements.map((s) => (
                    <option key={s.project.code} value={s.project.code}>
                      {s.project.displayName}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="text-xs text-[#4d4d4d]">
              {subTab === 'PROGRAMAS'
                ? 'Aplica Transferencia Nivel Central 20% sobre Ingresos del Periodo.'
                : 'Proyectos Específicos: exentos de Transferencia Nivel Central 20%.'}
            </div>
          </div>

          {/* Encabezado Formal del Estado de Resultados */}
          <div className="p-6 max-w-4xl mx-auto">
            <div className="text-center border-b-2 border-[#003b70] pb-4 mb-4">
              <div className="text-xs font-bold tracking-[0.12em] uppercase text-[#e1753a]">
                UNIVERSIDAD DE CALDAS · FACULTAD DE INTELIGENCIA ARTIFICIAL E INGENIERÍAS
              </div>
              <h2 className="font-display text-2xl font-bold text-[#003b70] uppercase mt-1">
                Estado de Resultados
              </h2>
              <div className="text-sm font-bold text-[#1e293b] uppercase mt-1">
                {activeStatement.project.displayName}
              </div>
              <div className="text-xs font-medium text-[#4d4d4d] mt-1">
                Periodo de Referencia Anterior: {dataset.previousYear} · Cifras en Pesos Colombianos (COP)
              </div>
            </div>

            <div className="border border-slate-300 rounded-md overflow-hidden">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-300 text-xs uppercase text-[#4d4d4d]">
                    <th className="py-2.5 px-4 text-left font-bold">Concepto / Rubro Financiero</th>
                    <th className="py-2.5 px-4 text-right font-bold">Valor (COP)</th>
                    <th className="py-2.5 px-4 text-right font-bold">% Ing.</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const pct =
                      activeStatement.totalIngresos > 0
                        ? (row.value / activeStatement.totalIngresos) * 100
                        : 0;

                    if (row.isSubtotal) {
                      return (
                        <tr
                          key={row.label}
                          className="bg-[#003b70] text-white font-bold border-y border-[#00274a]"
                        >
                          <td className="py-2.5 px-4">{row.label}</td>
                          <td className="py-2.5 px-4 text-right font-mono-num whitespace-nowrap">
                            {formatCOP(row.value)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono-num whitespace-nowrap text-[#6ea6f3]">
                            {pct.toFixed(1)}%
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr key={row.label} className="border-b border-slate-200 hover:bg-slate-50">
                        <td className="py-2.5 px-4 text-[#1e293b]">
                          <div className="font-medium">{row.label}</div>
                          {row.note && (
                            <div className="text-[11px] text-slate-500">{row.note}</div>
                          )}
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-mono-num whitespace-nowrap ${
                            row.value < 0 ? 'text-[#f14634] font-semibold' : 'text-[#1e293b]'
                          }`}
                        >
                          {formatCOP(row.value)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono-num text-xs text-slate-500 whitespace-nowrap">
                          {pct.toFixed(1)}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Sub-vista B: Matriz Comparativa Proyectos en Filas × Rubros en Columnas */}
      {subTab === 'MATRIZ' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#003b70]">
                Estado de Resultados Consolidado (Matriz Proyectos × Rubros)
              </h2>
              <p className="text-xs text-[#4d4d4d]">
                Comparativo horizontal de todos los rubros del estado de resultados por proyecto.
              </p>
            </div>

            <select
              value={matrixFilter}
              onChange={(e) =>
                setMatrixFilter(e.target.value as 'TODOS' | 'PROGRAMA_ACADEMICO' | 'PROYECTO_ESPECIFICO')
              }
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-[#1e293b]"
            >
              <option value="TODOS">Todos (Programas + Proyectos Específicos)</option>
              <option value="PROGRAMA_ACADEMICO">Solo Programas Académicos</option>
              <option value="PROYECTO_ESPECIFICO">Solo Proyectos Específicos</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-[#003b70] text-white whitespace-nowrap">
                  <th className="py-2.5 px-3 text-left font-semibold sticky left-0 bg-[#003b70] z-10 min-w-[240px]">
                    Proyecto / Programa
                  </th>
                  <th className="py-2.5 px-3 text-right font-semibold">Ing. Periodo</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Gratuidad</th>
                  <th className="py-2.5 px-3 text-right font-semibold bg-[#00274a]">Total Ingresos</th>
                  <th className="py-2.5 px-3 text-right font-semibold">MOD</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Costos Dir.</th>
                  <th className="py-2.5 px-3 text-right font-semibold bg-[#00274a]">Utilidad Bruta</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Transf. 20%</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Gastos Adm.</th>
                  <th className="py-2.5 px-3 text-right font-semibold bg-[#00274a]">Utilidad Op.</th>
                  <th className="py-2.5 px-3 text-right font-semibold">No Op.</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Fondo Fac. 10%</th>
                  <th className="py-2.5 px-3 text-right font-semibold bg-[#00274a]">Utilidad Ej.</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Saldo Ant.</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Reserva Pres.</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Fomento 5%</th>
                  <th className="py-2.5 px-3 text-right font-semibold bg-[#e1753a]">Disp. Inversión</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {matrixStatements.map((s) => (
                  <tr key={s.project.code} className="hover:bg-slate-50 whitespace-nowrap">
                    <td className="py-2 px-3 font-semibold text-[#003b70] sticky left-0 bg-white border-r border-slate-200">
                      {s.project.displayName}
                    </td>
                    <td className="py-2 px-3 text-right font-mono-num">{formatCOP(s.ingresosPeriodo)}</td>
                    <td className="py-2 px-3 text-right font-mono-num">{formatCOP(s.ingresosGratuidad)}</td>
                    <td className="py-2 px-3 text-right font-mono-num font-bold bg-slate-50">
                      {formatCOP(s.totalIngresos)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono-num">{formatCOP(s.costoMOD)}</td>
                    <td className="py-2 px-3 text-right font-mono-num">{formatCOP(s.costosDirectos)}</td>
                    <td className="py-2 px-3 text-right font-mono-num font-bold bg-slate-50">
                      {formatCOP(s.utilidadBruta)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono-num">
                      {formatCOP(s.transferenciaNivelCentral20)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono-num">
                      {formatCOP(s.gastosAdministracion)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono-num font-bold bg-slate-50 text-[#003b70]">
                      {formatCOP(s.utilidadOperacional)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono-num">
                      {formatCOP(s.ingresosNoOperacionales)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono-num">{formatCOP(s.fondoFacultad10)}</td>
                    <td className="py-2 px-3 text-right font-mono-num font-bold bg-slate-50">
                      {formatCOP(s.utilidadEjercicio)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono-num">
                      {formatCOP(s.saldoPeriodoAnterior)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono-num">
                      {formatCOP(s.reservaPresupuestal)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono-num">{formatCOP(s.fondoFomento5)}</td>
                    <td
                      className={`py-2 px-3 text-right font-mono-num font-bold ${
                        s.disponibilidadInversion < 0 ? 'text-[#f14634]' : 'text-[#003b70]'
                      }`}
                    >
                      {formatCOP(s.disponibilidadInversion)}
                    </td>
                  </tr>
                ))}

                {/* Fila de Totales */}
                {(() => {
                  const tot = consolidateStatements(matrixStatements, 'TOTAL CONSOLIDADO');
                  return (
                    <tr className="bg-[#003b70] text-white font-bold whitespace-nowrap">
                      <td className="py-2.5 px-3 sticky left-0 bg-[#003b70]">TOTAL CONSOLIDADO</td>
                      <td className="py-2.5 px-3 text-right font-mono-num">{formatCOP(tot.ingresosPeriodo)}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num">{formatCOP(tot.ingresosGratuidad)}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num">{formatCOP(tot.totalIngresos)}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num">{formatCOP(tot.costoMOD)}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num">{formatCOP(tot.costosDirectos)}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num">{formatCOP(tot.utilidadBruta)}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num">
                        {formatCOP(tot.transferenciaNivelCentral20)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num">
                        {formatCOP(tot.gastosAdministracion)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num">
                        {formatCOP(tot.utilidadOperacional)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num">
                        {formatCOP(tot.ingresosNoOperacionales)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num">{formatCOP(tot.fondoFacultad10)}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num">
                        {formatCOP(tot.utilidadEjercicio)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num">
                        {formatCOP(tot.saldoPeriodoAnterior)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num">
                        {formatCOP(tot.reservaPresupuestal)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num">{formatCOP(tot.fondoFomento5)}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num bg-[#e1753a]">
                        {formatCOP(tot.disponibilidadInversion)}
                      </td>
                    </tr>
                  );
                })()}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
