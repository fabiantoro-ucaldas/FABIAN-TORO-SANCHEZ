import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Search,
  TrendingUp,
} from 'lucide-react';
import {
  FinancialDataset,
  IncomeStatementResult,
  InvestmentFundBalance,
  SemaforoStatus,
} from '../types/financial';
import { formatCompactCOP, formatCOP } from '../utils/financialEngine';

interface DashboardViewProps {
  dataset: FinancialDataset;
  allStatements: IncomeStatementResult[];
  consolidatedPrograms: IncomeStatementResult;
  consolidatedAllOperating: IncomeStatementResult;
  funds: InvestmentFundBalance[];
  onInspectProgram: (projectCode: string, targetTab: 'informes' | 'equilibrio') => void;
  onExportExcel: () => void;
  onExportHtml: () => void;
}

const LEVEL_COLORS: Record<string, { label: string; color: string }> = {
  PREGRADO: { label: 'Pregrado / Ingeniería', color: '#fbb847' },
  TECNICO_PROFESIONAL: { label: 'Técnico Profesional', color: '#f14634' },
  TECNOLOGICO: { label: 'Tecnológico', color: '#f14634' },
  MAESTRIA: { label: 'Maestría / Posgrado', color: '#6ea6f3' },
  DOCTORADO: { label: 'Doctorado', color: '#003b70' },
  FACULTAD: { label: 'Proyecto Específico', color: '#e1753a' },
};

const SEMAFORO_META: Record<
  SemaforoStatus,
  { badgeBg: string; badgeText: string; dotColor: string; label: string; Icon: React.FC<{ className?: string }> }
> = {
  OPTIMO: {
    badgeBg: 'bg-emerald-50 border-emerald-200',
    badgeText: 'text-emerald-800',
    dotColor: '#16a34a',
    label: 'Óptimo',
    Icon: CheckCircle2,
  },
  ATENCION: {
    badgeBg: 'bg-amber-50 border-amber-200',
    badgeText: 'text-amber-800',
    dotColor: '#fbb847',
    label: 'Atención',
    Icon: AlertTriangle,
  },
  CRITICO: {
    badgeBg: 'bg-red-50 border-red-200',
    badgeText: 'text-red-800',
    dotColor: '#f14634',
    label: 'Crítico',
    Icon: AlertCircle,
  },
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  dataset,
  allStatements,
  consolidatedPrograms,
  consolidatedAllOperating,
  funds,
  onInspectProgram,
  onExportExcel,
  onExportHtml,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<'TODOS' | 'PROGRAMA_ACADEMICO' | 'PROYECTO_ESPECIFICO'>('TODOS');
  const [semaforoFilter, setSemaforoFilter] = useState<'TODOS' | SemaforoStatus>('TODOS');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCode, setSelectedCode] = useState<string | null>(null);

  const operatingStatements = useMemo(
    () => allStatements.filter((s) => s.project.category !== 'FONDO_INVERSION'),
    [allStatements]
  );

  const filteredStatements = useMemo(() => {
    return operatingStatements.filter((s) => {
      if (categoryFilter !== 'TODOS' && s.project.category !== categoryFilter) return false;
      if (semaforoFilter !== 'TODOS' && s.semaforo !== semaforoFilter) return false;
      if (
        searchTerm.trim() &&
        !s.project.displayName.toLowerCase().includes(searchTerm.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [operatingStatements, categoryFilter, semaforoFilter, searchTerm]);

  const counts = useMemo(() => {
    return operatingStatements.reduce(
      (acc, s) => {
        acc[s.semaforo] += 1;
        return acc;
      },
      { OPTIMO: 0, ATENCION: 0, CRITICO: 0 } as Record<SemaforoStatus, number>
    );
  }, [operatingStatements]);

  const totalFundsBalance = useMemo(
    () => funds.reduce((acc, f) => acc + f.nuevoSaldo, 0),
    [funds]
  );

  const selectedStatement = useMemo(
    () => operatingStatements.find((s) => s.project.code === selectedCode) || operatingStatements[0],
    [operatingStatements, selectedCode]
  );

  const levelSummary = useMemo(() => {
    const map = new Map<string, { label: string; color: string; ingresos: number; utilidad: number }>();
    for (const s of operatingStatements) {
      const cfg = LEVEL_COLORS[s.project.academicLevel] || LEVEL_COLORS.FACULTAD;
      const prev = map.get(cfg.label) || {
        label: cfg.label,
        color: cfg.color,
        ingresos: 0,
        utilidad: 0,
      };
      prev.ingresos += s.totalIngresos;
      prev.utilidad += s.utilidadOperacional;
      map.set(cfg.label, prev);
    }
    return Array.from(map.values()).sort((a, b) => b.ingresos - a.ingresos);
  }, [operatingStatements]);

  const maxLevelIngresos = Math.max(1, ...levelSummary.map((l) => l.ingresos));

  return (
    <div className="space-y-6">
      {/* Encabezado Ejecutivo */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white border border-slate-200 rounded-lg p-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#e1753a]">
            Cuadro de Mando Semaforizado · Año Base {dataset.previousYear}
          </p>
          <h1 className="font-display text-2xl font-bold text-[#003b70] uppercase tracking-tight mt-0.5">
            Control Financiero Integral de la Facultad
          </h1>
          <p className="text-sm text-[#4d4d4d] mt-1">
            Supervisión consolidada de {operatingStatements.length} proyectos activos y 3 fondos de inversión institucional.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md border border-slate-300 bg-white text-[#003b70] text-sm font-semibold hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#e1753a]" />
            Exportar Excel
          </button>
          <button
            type="button"
            onClick={onExportHtml}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md bg-[#003b70] text-white text-sm font-semibold hover:bg-[#00274a] transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Descargar Informe HTML
          </button>
        </div>
      </div>

      {/* 4 KPIs Principales */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#4d4d4d]">
              Total Ingresos Facultad
            </span>
            <TrendingUp className="w-4 h-4 text-[#003b70]" />
          </div>
          <div className="font-mono-num text-2xl font-bold text-[#003b70] mt-2">
            {formatCompactCOP(consolidatedAllOperating.totalIngresos)}
          </div>
          <div className="font-mono-num text-xs text-slate-500 mt-1">
            {formatCOP(consolidatedAllOperating.totalIngresos)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#4d4d4d]">
              Utilidad Operacional
            </span>
            <span className="font-mono-num text-xs font-semibold text-[#003b70]">
              {consolidatedAllOperating.margenOperacionalPct.toFixed(1)}%
            </span>
          </div>
          <div className="font-mono-num text-2xl font-bold text-[#003b70] mt-2">
            {formatCompactCOP(consolidatedAllOperating.utilidadOperacional)}
          </div>
          <div className="font-mono-num text-xs text-slate-500 mt-1">
            Programas: {formatCompactCOP(consolidatedPrograms.utilidadOperacional)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#4d4d4d]">
              Disponibilidad Inversión
            </span>
            <span className="text-xs font-semibold text-[#e1753a]">Neto Facultad</span>
          </div>
          <div className="font-mono-num text-2xl font-bold text-[#003b70] mt-2">
            {formatCompactCOP(consolidatedAllOperating.disponibilidadInversion)}
          </div>
          <div className="font-mono-num text-xs text-slate-500 mt-1">
            Reserva: {formatCompactCOP(consolidatedAllOperating.reservaPresupuestal)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#4d4d4d]">
              Saldo Fondos de Inversión
            </span>
            <span className="text-xs font-semibold text-[#6ea6f3]">3 Fondos</span>
          </div>
          <div className="font-mono-num text-2xl font-bold text-[#003b70] mt-2">
            {formatCompactCOP(totalFundsBalance)}
          </div>
          <div className="font-mono-num text-xs text-slate-500 mt-1">
            {formatCOP(totalFundsBalance)}
          </div>
        </div>
      </div>

      {/* Distribución por Nivel + Resumen Semaforizado */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#003b70] mb-4">
            Ingresos y Utilidad Operacional por Nivel Académico y Categoría
          </h2>
          <div className="space-y-3.5">
            {levelSummary.map((item) => {
              const widthPct = Math.max(4, Math.round((item.ingresos / maxLevelIngresos) * 100));
              return (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 font-semibold text-[#1e293b]">
                      <span
                        className="w-2.5 h-2.5 rounded-xs inline-block shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span>{item.label}</span>
                    </div>
                    <div className="font-mono-num text-[#4d4d4d]">
                      Ingresos: <strong className="text-[#003b70]">{formatCompactCOP(item.ingresos)}</strong> ·
                      Utilidad Op.: <strong className="text-[#003b70]">{formatCompactCOP(item.utilidad)}</strong>
                    </div>
                  </div>
                  <div className="h-2.5 w-full bg-slate-100 rounded-xs overflow-hidden">
                    <div
                      className="h-full transition-all"
                      style={{ width: `${widthPct}%`, backgroundColor: item.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#003b70] mb-3">
              Estado Semaforizado del Portafolio
            </h2>
            <div className="grid grid-cols-3 gap-2.5 mb-4">
              <button
                type="button"
                onClick={() => setSemaforoFilter(semaforoFilter === 'OPTIMO' ? 'TODOS' : 'OPTIMO')}
                className={`border rounded-md p-3 text-left transition-colors ${
                  semaforoFilter === 'OPTIMO'
                    ? 'border-emerald-500 bg-emerald-50'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-1.5 text-emerald-700 text-xs font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Óptimo
                </div>
                <div className="font-mono-num text-2xl font-bold text-[#003b70] mt-1">
                  {counts.OPTIMO}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSemaforoFilter(semaforoFilter === 'ATENCION' ? 'TODOS' : 'ATENCION')}
                className={`border rounded-md p-3 text-left transition-colors ${
                  semaforoFilter === 'ATENCION'
                    ? 'border-amber-500 bg-amber-50'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-1.5 text-amber-700 text-xs font-semibold">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Atención
                </div>
                <div className="font-mono-num text-2xl font-bold text-[#003b70] mt-1">
                  {counts.ATENCION}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSemaforoFilter(semaforoFilter === 'CRITICO' ? 'TODOS' : 'CRITICO')}
                className={`border rounded-md p-3 text-left transition-colors ${
                  semaforoFilter === 'CRITICO'
                    ? 'border-red-500 bg-red-50'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-1.5 text-red-700 text-xs font-semibold">
                  <AlertCircle className="w-3.5 h-3.5" />
                  Crítico
                </div>
                <div className="font-mono-num text-2xl font-bold text-[#003b70] mt-1">
                  {counts.CRITICO}
                </div>
              </button>
            </div>
          </div>

          {selectedStatement && (
            <div className="border-t border-slate-200 pt-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#e1753a]">
                Proyecto Seleccionado
              </div>
              <div className="text-sm font-bold text-[#003b70] mt-0.5 line-clamp-1">
                {selectedStatement.project.displayName}
              </div>
              <p className="text-xs text-[#4d4d4d] mt-1">{selectedStatement.semaforoReason}</p>
              <div className="flex items-center gap-2 mt-3">
                <button
                  type="button"
                  onClick={() => onInspectProgram(selectedStatement.project.code, 'informes')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#003b70] hover:text-[#e1753a]"
                >
                  Ver Estado de Resultados <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
                {selectedStatement.project.category === 'PROGRAMA_ACADEMICO' && (
                  <button
                    type="button"
                    onClick={() => onInspectProgram(selectedStatement.project.code, 'equilibrio')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#003b70] hover:text-[#e1753a] ml-3"
                  >
                    Ver Punto de Equilibrio <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Tabla Semaforizada por Proyecto (Solo Nombre de Proyecto, sin códigos prefijo) */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#003b70]">
              Tablero Semaforizado por Programa y Proyecto Específico
            </h2>
            <p className="text-xs text-[#4d4d4d]">
              Haga clic en una fila para inspeccionar su diagnóstico y acceder al estado de resultados o punto de equilibrio.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar proyecto..."
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:border-[#003b70]"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as 'TODOS' | 'PROGRAMA_ACADEMICO' | 'PROYECTO_ESPECIFICO')
              }
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-[#1e293b] focus:outline-none focus:border-[#003b70]"
            >
              <option value="TODOS">Todas las categorías</option>
              <option value="PROGRAMA_ACADEMICO">Programas Académicos</option>
              <option value="PROYECTO_ESPECIFICO">Proyectos Específicos</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#003b70] text-white">
                <th className="py-2.5 px-3 font-semibold">Nombre del Programa / Proyecto</th>
                <th className="py-2.5 px-3 font-semibold">Clasificación</th>
                <th className="py-2.5 px-3 font-semibold text-right">Total Ingresos</th>
                <th className="py-2.5 px-3 font-semibold text-right">Utilidad Operacional</th>
                <th className="py-2.5 px-3 font-semibold text-right">Margen Op.</th>
                <th className="py-2.5 px-3 font-semibold text-right">Disp. Inversión</th>
                <th className="py-2.5 px-3 font-semibold">Semaforización</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredStatements.map((s) => {
                const sem = SEMAFORO_META[s.semaforo];
                const Icon = sem.Icon;
                const isSelected = selectedStatement?.project.code === s.project.code;
                return (
                  <tr
                    key={s.project.code}
                    onClick={() => setSelectedCode(s.project.code)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-[#6ea6f3]/10' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2.5 px-3 font-semibold text-[#003b70]">
                      {s.project.displayName}
                    </td>
                    <td className="py-2.5 px-3 text-[#4d4d4d] whitespace-nowrap">
                      {s.project.category === 'PROGRAMA_ACADEMICO'
                        ? 'Programa Académico'
                        : 'Proyecto Específico'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num text-[#1e293b] whitespace-nowrap">
                      {formatCOP(s.totalIngresos)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-[#003b70] whitespace-nowrap">
                      {formatCOP(s.utilidadOperacional)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num text-[#4d4d4d] whitespace-nowrap">
                      {s.margenOperacionalPct.toFixed(1)}%
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono-num font-semibold whitespace-nowrap ${
                        s.disponibilidadInversion < 0 ? 'text-[#f14634]' : 'text-[#003b70]'
                      }`}
                    >
                      {formatCOP(s.disponibilidadInversion)}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[11px] font-semibold ${sem.badgeBg} ${sem.badgeText}`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        {sem.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {filteredStatements.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    No se encontraron proyectos con los filtros seleccionados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
