import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Edit3, Landmark, Plus, Save, Trash2, X } from 'lucide-react';
import {
  FinancialDataset,
  IncomeStatementResult,
  InvestmentFundBalance,
  PlannedInvestmentEntry,
} from '../types/financial';
import {
  computeInvestmentProjections,
  formatCompactCOP,
  formatCOP,
  matchesProjectCode,
} from '../utils/financialEngine';

interface FundsAndInvestmentsViewProps {
  dataset: FinancialDataset;
  allStatements: IncomeStatementResult[];
  funds: InvestmentFundBalance[];
  onAddInvestment: (entry: Omit<PlannedInvestmentEntry, 'id'>) => Promise<void> | void;
  onUpdateInvestment: (entry: PlannedInvestmentEntry) => Promise<void> | void;
  onDeleteInvestment: (id: string) => Promise<void> | void;
}

export const FundsAndInvestmentsView: React.FC<FundsAndInvestmentsViewProps> = ({
  dataset,
  allStatements,
  funds,
  onAddInvestment,
  onUpdateInvestment,
  onDeleteInvestment,
}) => {
  const [projectCode, setProjectCode] = useState<string>(dataset.projects[0]?.code || '');
  const [concept, setConcept] = useState<string>('');
  const [estimatedValue, setEstimatedValue] = useState<string>('');
  const [targetYear, setTargetYear] = useState<number>(dataset.previousYear + 1);
  const [formError, setFormError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editConcept, setEditConcept] = useState<string>('');
  const [editValue, setEditValue] = useState<string>('');

  const projections = useMemo(
    () => computeInvestmentProjections(dataset, allStatements, funds),
    [dataset, allStatements, funds]
  );

  const techPrograms = useMemo(
    () => allStatements.filter((s) => s.project.isTecnicoProfesional),
    [allStatements]
  );

  const selectedProjection = useMemo(
    () => projections.find((p) => p.project.code === projectCode) || projections[0],
    [projections, projectCode]
  );

  const parsedInputAmount = Number(estimatedValue) || 0;
  const previewNuevoSaldo = selectedProjection
    ? selectedProjection.nuevoSaldo - parsedInputAmount
    : 0;
  const previewBreachesReserve = Boolean(
    selectedProjection &&
      selectedProjection.project.category === 'PROGRAMA_ACADEMICO' &&
      previewNuevoSaldo < selectedProjection.reservaPresupuestal
  );
  const previewNegativeBalance = Boolean(
    selectedProjection &&
      selectedProjection.project.category !== 'PROGRAMA_ACADEMICO' &&
      previewNuevoSaldo < 0
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!projectCode) {
      setFormError('Seleccione un proyecto o fondo válido.');
      return;
    }
    if (!concept.trim()) {
      setFormError('Ingrese el concepto de la inversión.');
      return;
    }
    if (parsedInputAmount <= 0) {
      setFormError('El valor estimado de inversión debe ser mayor a cero.');
      return;
    }
    if (previewBreachesReserve && selectedProjection) {
      const maxDisponible = Math.max(
        0,
        selectedProjection.nuevoSaldo - selectedProjection.reservaPresupuestal
      );
      setFormError(
        `No es posible registrar esta inversión: compromete la Reserva Presupuestal exigida (${formatCOP(
          selectedProjection.reservaPresupuestal
        )}). Monto máximo disponible para este programa: ${formatCOP(maxDisponible)}.`
      );
      return;
    }
    if (previewNegativeBalance && selectedProjection) {
      setFormError(
        `El valor estimado supera el saldo disponible actual (${formatCOP(
          selectedProjection.nuevoSaldo
        )}).`
      );
      return;
    }

    await onAddInvestment({
      projectCode,
      concept: concept.trim(),
      estimatedValue: parsedInputAmount,
      targetYear,
    });

    setConcept('');
    setEstimatedValue('');
  };

  const startEdit = (item: PlannedInvestmentEntry) => {
    setEditingId(item.id);
    setEditConcept(item.concept);
    setEditValue(String(item.estimatedValue));
  };

  const saveEdit = async (item: PlannedInvestmentEntry) => {
    const numVal = Number(editValue) || 0;
    if (!editConcept.trim() || numVal <= 0) return;

    const proj = projections.find((p) => matchesProjectCode(item.projectCode, p.project));
    if (proj) {
      const delta = numVal - item.estimatedValue;
      const candidateNuevoSaldo = proj.nuevoSaldo - delta;
      if (
        proj.project.category === 'PROGRAMA_ACADEMICO' &&
        candidateNuevoSaldo < proj.reservaPresupuestal
      ) {
        setFormError(
          `La edición supera la Reserva Presupuestal del programa (${formatCOP(
            proj.reservaPresupuestal
          )}).`
        );
        return;
      }
      if (proj.project.category !== 'PROGRAMA_ACADEMICO' && candidateNuevoSaldo < 0) {
        setFormError('La edición supera el saldo disponible del proyecto o fondo.');
        return;
      }
    }

    setFormError(null);
    await onUpdateInvestment({
      ...item,
      concept: editConcept.trim(),
      estimatedValue: numVal,
    });
    setEditingId(null);
  };

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#e1753a]">
          Fondos Institucionales y Proyección Próximo Año ({dataset.previousYear + 1})
        </p>
        <h1 className="font-display text-2xl font-bold text-[#003b70] uppercase tracking-tight mt-0.5">
          Balance General de Fondos de Inversión y Registro de Inversiones
        </h1>
        <p className="text-sm text-[#4d4d4d] mt-1">
          Fórmula de Balance: <span className="font-semibold text-[#003b70]">Saldo Año Anterior − Inversiones + Nuevos Ingresos = Nuevo Saldo</span>.
        </p>
      </div>

      {/* 3 Tarjetas Balance General de Fondos */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {funds.map((f) => (
          <div
            key={f.project.code}
            className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between space-y-4"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#e1753a]">
                  Fondo de Inversión
                </span>
                <Landmark className="w-4 h-4 text-[#003b70] shrink-0" />
              </div>
              <h2 className="text-sm font-bold text-[#003b70] mt-1 leading-snug">
                {f.project.displayName}
              </h2>
              <p className="text-xs text-[#4d4d4d] mt-1.5">{f.fuenteIngresosDetalle}</p>
            </div>

            <div className="border-t border-slate-200 pt-3 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#4d4d4d]">Saldo Año Anterior ({dataset.previousYear}):</span>
                <span className="font-mono-num font-semibold text-[#1e293b]">
                  {formatCOP(f.saldoAnioAnterior)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#4d4d4d]">(+) Nuevos Ingresos:</span>
                <span className="font-mono-num font-semibold text-emerald-700">
                  {formatCOP(f.nuevosIngresos)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#4d4d4d]">(-) Inversiones y Ejecución:</span>
                <span className="font-mono-num font-semibold text-[#f14634]">
                  {formatCOP(f.inversiones)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200 text-sm">
                <span className="font-bold text-[#003b70]">= Nuevo Saldo:</span>
                <span className="font-mono-num font-bold text-[#003b70]">
                  {formatCOP(f.nuevoSaldo)}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Detalle Aporte 40% EAD Técnicos Profesionales */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#003b70]">
              Detalle Aporte 40% al Fondo de Inversión EAD Ingenierías
            </h2>
            <p className="text-xs text-[#4d4d4d]">
              Calculado exclusivamente sobre la Disponibilidad de Inversión de los Programas Técnicos Profesionales.
            </p>
          </div>
          <div className="font-mono-num text-xs font-bold text-[#003b70] bg-slate-100 px-3 py-1.5 rounded">
            Aporte Total 40%: {formatCOP(techPrograms.reduce((acc, s) => acc + Math.max(0, s.disponibilidadInversion) * 0.4, 0))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-[#003b70] text-white">
                <th className="py-2 px-3 text-left font-semibold">Programa Técnico Profesional</th>
                <th className="py-2 px-3 text-right font-semibold">Disponibilidad Inversión</th>
                <th className="py-2 px-3 text-right font-semibold">Porcentaje EAD</th>
                <th className="py-2 px-3 text-right font-semibold">Aporte Transferido</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {techPrograms.map((s) => (
                <tr key={s.project.code} className="hover:bg-slate-50">
                  <td className="py-2 px-3 font-semibold text-[#003b70]">{s.project.displayName}</td>
                  <td className="py-2 px-3 text-right font-mono-num">
                    {formatCOP(s.disponibilidadInversion)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono-num">40.0%</td>
                  <td className="py-2 px-3 text-right font-mono-num font-bold text-[#e1753a]">
                    {formatCOP(Math.max(0, s.disponibilidadInversion) * 0.4)}
                  </td>
                </tr>
              ))}
              {techPrograms.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-4 text-center text-slate-500">
                    No hay programas clasificados como Técnico Profesional en Tabla_Proyectos.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Módulo de Registro de Inversiones (Próximo Año) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#003b70] mb-1">
            Registrar Inversión Proyectada (Próximo Año)
          </h2>
          <p className="text-xs text-[#4d4d4d] mb-4">
            Valida automáticamente que los Programas Académicos conserven su Reserva Presupuestal.
          </p>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#1e293b] mb-1">
                Código / Proyecto o Fondo
              </label>
              <select
                value={projectCode}
                onChange={(e) => {
                  setProjectCode(e.target.value);
                  setFormError(null);
                }}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white text-[#003b70] font-medium"
              >
                {dataset.projects.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.code} — {p.displayName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1e293b] mb-1">
                Concepto de Inversión
              </label>
              <input
                type="text"
                value={concept}
                onChange={(e) => setConcept(e.target.value)}
                maxLength={240}
                placeholder="Ej. Dotación laboratorio de robótica e IA"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:outline-none focus:border-[#003b70]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#1e293b] mb-1">
                  Valor Estimado (COP)
                </label>
                <input
                  type="number"
                  min="1"
                  step="1000"
                  value={estimatedValue}
                  onChange={(e) => setEstimatedValue(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 text-xs font-mono-num border border-slate-300 rounded-md focus:outline-none focus:border-[#003b70]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1e293b] mb-1">
                  Año de Ejecución
                </label>
                <input
                  type="number"
                  min={2024}
                  max={2040}
                  value={targetYear}
                  onChange={(e) => setTargetYear(Number(e.target.value) || dataset.previousYear + 1)}
                  className="w-full px-3 py-2 text-xs font-mono-num border border-slate-300 rounded-md focus:outline-none focus:border-[#003b70]"
                />
              </div>
            </div>

            {selectedProjection && (
              <div className="p-3 rounded-md border border-slate-200 bg-slate-50 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#4d4d4d]">Saldo Actual Disponible:</span>
                  <span className="font-mono-num font-semibold text-[#003b70]">
                    {formatCOP(selectedProjection.saldoActual)}
                  </span>
                </div>
                {selectedProjection.project.category === 'PROGRAMA_ACADEMICO' && (
                  <div className="flex justify-between">
                    <span className="text-[#4d4d4d]">Reserva Presupuestal Exigida:</span>
                    <span className="font-mono-num font-semibold text-[#e1753a]">
                      {formatCOP(selectedProjection.reservaPresupuestal)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-[#4d4d4d]">Inversiones ya registradas:</span>
                  <span className="font-mono-num font-semibold text-[#4d4d4d]">
                    {formatCOP(selectedProjection.inversionEstimada)}
                  </span>
                </div>
                <div className="flex justify-between pt-1.5 border-t border-slate-200 font-bold">
                  <span className="text-[#003b70]">Nuevo Saldo tras esta inversión:</span>
                  <span
                    className={`font-mono-num ${
                      previewBreachesReserve || previewNegativeBalance
                        ? 'text-[#f14634]'
                        : 'text-emerald-700'
                    }`}
                  >
                    {formatCOP(previewNuevoSaldo)}
                  </span>
                </div>
              </div>
            )}

            {formError && (
              <div className="p-2.5 rounded border border-red-200 bg-red-50 text-xs text-red-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-[#003b70] text-white text-xs font-semibold hover:bg-[#00274a] transition-colors"
            >
              <Plus className="w-4 h-4" />
              Registrar Inversión Proyectada
            </button>
          </form>
        </div>

        {/* Lista de inversiones registradas */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#003b70]">
                Inversiones Registradas para el Próximo Año
              </h2>
              <p className="text-xs text-[#4d4d4d]">
                Puede editar o eliminar registros; el impacto en el Nuevo Saldo se recalcula al instante.
              </p>
            </div>
            <span className="font-mono-num text-xs font-bold text-[#003b70]">
              Total: {formatCompactCOP(dataset.investments.reduce((a, b) => a + b.estimatedValue, 0))}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 text-[#4d4d4d]">
                  <th className="py-2 px-3 text-left font-bold">Proyecto / Fondo</th>
                  <th className="py-2 px-3 text-left font-bold">Concepto</th>
                  <th className="py-2 px-3 text-right font-bold">Valor Estimado</th>
                  <th className="py-2 px-3 text-center font-bold">Año</th>
                  <th className="py-2 px-3 text-right font-bold">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {dataset.investments.map((inv) => {
                  const matchedProject = dataset.projects.find((p) =>
                    matchesProjectCode(inv.projectCode, p)
                  );
                  const isEditing = editingId === inv.id;
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-semibold text-[#003b70]">
                        {matchedProject ? matchedProject.displayName : inv.projectCode}
                      </td>
                      <td className="py-2.5 px-3 text-[#1e293b]">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editConcept}
                            onChange={(e) => setEditConcept(e.target.value)}
                            className="w-full px-2 py-1 text-xs border border-slate-300 rounded"
                          />
                        ) : (
                          inv.concept
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num whitespace-nowrap">
                        {isEditing ? (
                          <input
                            type="number"
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            className="w-28 px-2 py-1 text-xs font-mono-num border border-slate-300 rounded text-right"
                          />
                        ) : (
                          formatCOP(inv.estimatedValue)
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono-num">{inv.targetYear}</td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void saveEdit(inv)}
                              className="p-1 text-emerald-700 hover:bg-emerald-50 rounded"
                              title="Guardar"
                            >
                              <Save className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="p-1 text-slate-500 hover:bg-slate-100 rounded"
                              title="Cancelar"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => startEdit(inv)}
                              className="p-1 text-[#003b70] hover:bg-slate-100 rounded"
                              title="Editar"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void onDeleteInvestment(inv.id)}
                              className="p-1 text-[#f14634] hover:bg-red-50 rounded"
                              title="Eliminar"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {dataset.investments.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      No hay inversiones proyectadas registradas aún.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Control de Saldos y Reserva Presupuestal por Proyecto */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#003b70]">
            Control de Reserva Presupuestal y Nuevo Saldo por Proyecto
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-[#003b70] text-white">
                <th className="py-2 px-3 text-left font-semibold">Proyecto / Fondo</th>
                <th className="py-2 px-3 text-right font-semibold">Saldo Actual</th>
                <th className="py-2 px-3 text-right font-semibold">Inversión Estimada</th>
                <th className="py-2 px-3 text-right font-semibold">Nuevo Saldo</th>
                <th className="py-2 px-3 text-right font-semibold">Reserva Presupuestal</th>
                <th className="py-2 px-3 text-left font-semibold">Validación</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {projections.map((row) => (
                <tr key={row.project.code} className="hover:bg-slate-50">
                  <td className="py-2 px-3 font-semibold text-[#003b70]">{row.project.displayName}</td>
                  <td className="py-2 px-3 text-right font-mono-num">{formatCOP(row.saldoActual)}</td>
                  <td className="py-2 px-3 text-right font-mono-num text-[#e1753a]">
                    {formatCOP(row.inversionEstimada)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono-num font-bold text-[#003b70]">
                    {formatCOP(row.nuevoSaldo)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono-num">
                    {row.project.category === 'PROGRAMA_ACADEMICO'
                      ? formatCOP(row.reservaPresupuestal)
                      : 'N/A'}
                  </td>
                  <td className="py-2 px-3">
                    {row.respetaReserva ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Reserva garantizada
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[#f14634] font-semibold">
                        <AlertCircle className="w-3.5 h-3.5" />
                        Excede reserva
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
