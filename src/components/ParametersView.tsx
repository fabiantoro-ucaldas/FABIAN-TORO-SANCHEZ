import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ExcelTableKey,
  FinancialDataset,
  FixedExpenseEntry,
  ReclassifiedIncomeEntry,
} from '../types/financial';
import { formatCOP, matchesProjectCode } from '../utils/financialEngine';
import { downloadExcelTemplate, parseExcelTableFile } from '../utils/excelParser';

interface ParametersViewProps {
  dataset: FinancialDataset;
  onUpdatePreviousYear: (year: number) => Promise<void> | void;
  onReplaceExcelTable: (
    tableKey: ExcelTableKey,
    fileName: string,
    payload: { projects?: FinancialDataset['projects']; amountRows?: FinancialDataset['saldoAnterior'] }
  ) => Promise<void> | void;
  onAddReclassified: (entry: Omit<ReclassifiedIncomeEntry, 'id'>) => Promise<void> | void;
  onUpdateReclassified: (entry: ReclassifiedIncomeEntry) => Promise<void> | void;
  onDeleteReclassified: (id: string) => Promise<void> | void;
  onAddFixedExpense: (entry: Omit<FixedExpenseEntry, 'id'>) => Promise<void> | void;
  onUpdateFixedExpense: (entry: FixedExpenseEntry) => Promise<void> | void;
  onDeleteFixedExpense: (id: string) => Promise<void> | void;
  onResetToSeed: () => Promise<void> | void;
}

const EXCEL_TABLE_DEFS: {
  key: ExcelTableKey;
  title: string;
  description: string;
  columns: string;
}[] = [
  {
    key: 'proyectos',
    title: 'Tabla_Proyectos',
    description:
      'Listado maestro con el código alfanumérico y nombre de los proyectos. El sistema extrae únicamente el nombre para los informes.',
    columns: 'Codigo_Proyecto | Nombre_Proyecto',
  },
  {
    key: 'saldo_anterior',
    title: 'Tabla_Saldo_Anterior',
    description:
      'Relación entre el código del proyecto y el saldo de cierre del año anterior configurado.',
    columns: 'proyecto | saldo_anterior',
  },
  {
    key: 'ingresos_periodo',
    title: 'Tabla_Ingresos_del_Periodo',
    description:
      'Ingresos del periodo vigente (Recursos Propios · código interno 24). Aplica 20% Nivel Central en Programas Académicos.',
    columns: 'proyecto | valor_ingreso | Recurso (24)',
  },
  {
    key: 'ingresos_gratuidad',
    title: 'Tabla_Ingresos_Gratuidad',
    description:
      'Ingresos girados por el Ministerio de Educación Nacional (Matrícula de Gratuidad · código interno 8).',
    columns: 'proyecto | valor_ingreso | Recurso (8)',
  },
  {
    key: 'mod',
    title: 'Tabla_MOD',
    description:
      'Valor de la Mano de Obra Directa (nóminas mensuales o acumuladas de profesores por proyecto).',
    columns: 'proyecto | valor_mod | mes',
  },
  {
    key: 'cd_periodo',
    title: 'Tabla_CD_Recursos_Periodo',
    description:
      'Costos Directos financiados con la disponibilidad proyectada de los recursos propios del periodo.',
    columns: 'proyecto | CD_Recursos_Periodo',
  },
  {
    key: 'cd_gratuidad',
    title: 'Tabla_CD_Recursos_Gratuidad',
    description:
      'Costos Directos financiados con la disponibilidad de matrícula de gratuidad MEN.',
    columns: 'proyecto | CD_Recursos_Gratuidad',
  },
];

export const ParametersView: React.FC<ParametersViewProps> = ({
  dataset,
  onUpdatePreviousYear,
  onReplaceExcelTable,
  onAddReclassified,
  onUpdateReclassified,
  onDeleteReclassified,
  onAddFixedExpense,
  onUpdateFixedExpense,
  onDeleteFixedExpense,
  onResetToSeed,
}) => {
  const [yearInput, setYearInput] = useState<number>(dataset.previousYear);
  const [uploadStatus, setUploadStatus] = useState<Record<string, { ok: boolean; msg: string }>>({});
  const [previewKey, setPreviewKey] = useState<ExcelTableKey | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  // Estados manuales Tabla_Ingresos_Reclasificados
  const [recProject, setRecProject] = useState<string>(dataset.projects[0]?.code || '');
  const [recAmount, setRecAmount] = useState<string>('');
  const [recNote, setRecNote] = useState<string>('');
  const [editingRecId, setEditingRecId] = useState<string | null>(null);
  const [editRecAmount, setEditRecAmount] = useState<string>('');
  const [editRecNote, setEditRecNote] = useState<string>('');

  // Estados manuales Tabla_Gastos_Fijos
  const [fxProject, setFxProject] = useState<string>(dataset.projects[0]?.code || '');
  const [fxAmount, setFxAmount] = useState<string>('');
  const [fxNotes, setFxNotes] = useState<string>('');
  const [editingFxId, setEditingFxId] = useState<string | null>(null);
  const [editFxAmount, setEditFxAmount] = useState<string>('');
  const [editFxNotes, setEditFxNotes] = useState<string>('');

  const handleFileChange = async (
    tableKey: ExcelTableKey,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const parsed = await parseExcelTableFile(file, tableKey);
      await onReplaceExcelTable(tableKey, file.name, {
        projects: parsed.projects,
        amountRows: parsed.amountRows,
      });
      setUploadStatus((prev) => ({
        ...prev,
        [tableKey]: {
          ok: true,
          msg: `Tabla actualizada con ${parsed.rowCount} registros desde "${file.name}".`,
        },
      }));
    } catch (err) {
      setUploadStatus((prev) => ({
        ...prev,
        [tableKey]: {
          ok: false,
          msg: err instanceof Error ? err.message : 'No fue posible procesar el archivo Excel.',
        },
      }));
    }
  };

  const handleAddRecSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(recAmount);
    if (!recProject || !Number.isFinite(val) || val === 0) return;
    await onAddReclassified({
      projectCode: recProject,
      amount: val,
      note: recNote.trim() || 'Ajuste / ingreso reclasificado',
    });
    setRecAmount('');
    setRecNote('');
  };

  const handleAddFxSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(fxAmount);
    if (!fxProject || !Number.isFinite(val) || val < 0) return;
    await onAddFixedExpense({
      projectCode: fxProject,
      amount: val,
      notes: fxNotes.trim() || 'Gasto fijo administrativo',
    });
    setFxAmount('');
    setFxNotes('');
  };

  const getPreviewRows = (key: ExcelTableKey) => {
    if (key === 'proyectos') {
      return dataset.projects.map((p) => ({
        col1: p.rawCode,
        col2: p.displayName,
        col3: p.category,
      }));
    }
    const mapSource = {
      saldo_anterior: dataset.saldoAnterior,
      ingresos_periodo: dataset.ingresosPeriodo,
      ingresos_gratuidad: dataset.ingresosGratuidad,
      mod: dataset.mod,
      cd_periodo: dataset.cdPeriodo,
      cd_gratuidad: dataset.cdGratuidad,
    }[key];

    return mapSource.map((r) => ({
      col1: r.projectCode,
      col2: formatCOP(r.amount),
      col3: r.resourceCode || r.month || '-',
    }));
  };

  return (
    <div className="space-y-6">
      {/* Encabezado y Año Anterior */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#e1753a]">
            Configuración Maestra Anual y Tablas de Alimentación
          </p>
          <h1 className="font-display text-2xl font-bold text-[#003b70] uppercase tracking-tight mt-0.5">
            Módulo de Parámetros y Carga Excel
          </h1>
          <p className="text-sm text-[#4d4d4d] mt-1">
            Actualice y reemplace las tablas de Excel sin alterar la estructura del sistema.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3 bg-slate-50 border border-slate-200 rounded-md p-3">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#003b70] mb-1">
              Año Anterior de Referencia
            </label>
            <input
              type="number"
              min={2015}
              max={2050}
              value={yearInput}
              onChange={(e) => setYearInput(Number(e.target.value) || 2026)}
              className="w-28 px-3 py-1.5 text-sm font-mono-num font-bold border border-slate-300 rounded bg-white text-[#003b70]"
            />
          </div>
          <button
            type="button"
            onClick={() => void onUpdatePreviousYear(yearInput)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-[#003b70] text-white text-xs font-semibold hover:bg-[#00274a]"
          >
            <Save className="w-3.5 h-3.5" />
            Aplicar Año
          </button>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-slate-300 bg-white text-xs font-semibold text-[#4d4d4d] hover:bg-slate-100"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restaurar Base
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setConfirmReset(false);
                  void onResetToSeed();
                }}
                className="px-2.5 py-2 rounded bg-[#f14634] text-white text-xs font-semibold"
              >
                Confirmar Restauración
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2.5 py-2 rounded border border-slate-300 bg-white text-xs font-semibold"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 7 Tarjetas de Carga / Reemplazo de Tablas Excel */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {EXCEL_TABLE_DEFS.map((def) => {
          const meta = dataset.tableMeta[def.key];
          const status = uploadStatus[def.key];
          return (
            <div
              key={def.key}
              className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col justify-between space-y-3"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileSpreadsheet className="w-4 h-4 text-[#e1753a] shrink-0" />
                    <h2 className="text-sm font-bold text-[#003b70]">{def.title}</h2>
                  </div>
                  <span className="font-mono-num text-[11px] font-semibold text-[#003b70] bg-slate-100 px-2 py-0.5 rounded">
                    {meta?.rowCount ?? 0} filas
                  </span>
                </div>
                <p className="text-xs text-[#4d4d4d] mt-1.5 leading-relaxed">{def.description}</p>
                <div className="mt-2 text-[11px] font-mono-num text-slate-500 bg-slate-50 border border-slate-200 rounded px-2 py-1">
                  Columnas: {def.columns}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-200">
                <div className="text-[11px] text-slate-500 flex items-center justify-between gap-2">
                  <span className="truncate">{meta?.fileName || 'Sin archivo'}</span>
                  <span className="shrink-0">{meta?.updatedAt}</span>
                </div>

                {status && (
                  <div
                    className={`text-[11px] px-2 py-1.5 rounded border ${
                      status.ok
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-red-50 border-red-200 text-red-800'
                    }`}
                  >
                    {status.msg}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-[#003b70] text-white text-xs font-semibold hover:bg-[#00274a] cursor-pointer whitespace-nowrap">
                    <Upload className="w-3.5 h-3.5" />
                    Cargar Excel
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      className="hidden"
                      onChange={(e) => void handleFileChange(def.key, e)}
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => downloadExcelTemplate(def.key, dataset.projects)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-300 bg-white text-[#003b70] text-xs font-semibold hover:bg-slate-50"
                    title="Descargar plantilla Excel"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Plantilla
                  </button>

                  <button
                    type="button"
                    onClick={() => setPreviewKey(previewKey === def.key ? null : def.key)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-300 bg-white text-[#4d4d4d] text-xs font-semibold hover:bg-slate-50"
                    title="Ver registros actuales"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Visor de registros de tabla Excel seleccionada */}
      {previewKey && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="p-3.5 bg-[#003b70] text-white flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider">
              Vista Previa de Datos Actuales · {EXCEL_TABLE_DEFS.find((d) => d.key === previewKey)?.title}
            </span>
            <button
              type="button"
              onClick={() => setPreviewKey(null)}
              className="p-1 hover:bg-white/10 rounded"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="max-h-72 overflow-y-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 text-[#4d4d4d]">
                  <th className="py-2 px-3 text-left font-bold">Proyecto / Código</th>
                  <th className="py-2 px-3 text-left font-bold">
                    {previewKey === 'proyectos' ? 'Nombre Limpio en Informes' : 'Valor'}
                  </th>
                  <th className="py-2 px-3 text-left font-bold">
                    {previewKey === 'proyectos' ? 'Clasificación' : 'Recurso / Mes'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {getPreviewRows(previewKey).map((r, i) => (
                  <tr key={i} className="hover:bg-slate-50">
                    <td className="py-1.5 px-3 font-mono-num text-[#1e293b]">{r.col1}</td>
                    <td className="py-1.5 px-3 font-mono-num font-semibold text-[#003b70]">
                      {r.col2}
                    </td>
                    <td className="py-1.5 px-3 text-[#4d4d4d]">{r.col3}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Dos Menús Manuales en Parámetros */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* 8. Tabla_Ingresos_Reclasificados */}
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="p-4 border-b border-slate-200">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#003b70]">
              Tabla_Ingresos_Reclasificados (Registro Manual)
            </h2>
            <p className="text-xs text-[#4d4d4d] mt-0.5">
              Seleccione el proyecto e ingrese manualmente ajustes o ingresos adicionales reclasificados.
            </p>
          </div>

          <form onSubmit={handleAddRecSubmit} className="p-4 bg-slate-50 border-b border-slate-200 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-6">
                <select
                  value={recProject}
                  onChange={(e) => setRecProject(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded bg-white text-[#003b70] font-medium"
                >
                  {dataset.projects.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.displayName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-4">
                <input
                  type="number"
                  step="1000"
                  value={recAmount}
                  onChange={(e) => setRecAmount(e.target.value)}
                  placeholder="Valor ingreso (COP)"
                  className="w-full px-2.5 py-2 text-xs font-mono-num border border-slate-300 rounded bg-white"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="w-full h-full inline-flex items-center justify-center gap-1 px-3 py-2 rounded bg-[#003b70] text-white text-xs font-semibold hover:bg-[#00274a]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Agregar
                </button>
              </div>
            </div>
            <input
              type="text"
              maxLength={240}
              value={recNote}
              onChange={(e) => setRecNote(e.target.value)}
              placeholder="Nota o motivo de la reclasificación (opcional)"
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
            />
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 text-[#4d4d4d]">
                  <th className="py-2 px-3 text-left font-bold">Proyecto</th>
                  <th className="py-2 px-3 text-right font-bold">Valor</th>
                  <th className="py-2 px-3 text-left font-bold">Detalle</th>
                  <th className="py-2 px-3 text-right font-bold">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {dataset.reclassifiedIncomes.map((item) => {
                  const matched = dataset.projects.find((p) =>
                    matchesProjectCode(item.projectCode, p)
                  );
                  const isEditing = editingRecId === item.id;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-semibold text-[#003b70]">
                        {matched ? matched.displayName : item.projectCode}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-num whitespace-nowrap">
                        {isEditing ? (
                          <input
                            type="number"
                            value={editRecAmount}
                            onChange={(e) => setEditRecAmount(e.target.value)}
                            className="w-28 px-2 py-1 text-xs font-mono-num border border-slate-300 rounded text-right"
                          />
                        ) : (
                          formatCOP(item.amount)
                        )}
                      </td>
                      <td className="py-2 px-3 text-[#4d4d4d]">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editRecNote}
                            onChange={(e) => setEditRecNote(e.target.value)}
                            className="w-full px-2 py-1 text-xs border border-slate-300 rounded"
                          />
                        ) : (
                          item.note
                        )}
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        {isEditing ? (
                          <div className="inline-flex gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                void onUpdateReclassified({
                                  ...item,
                                  amount: Number(editRecAmount) || 0,
                                  note: editRecNote.trim(),
                                });
                                setEditingRecId(null);
                              }}
                              className="p-1 text-emerald-700 hover:bg-emerald-50 rounded"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingRecId(null)}
                              className="p-1 text-slate-500 hover:bg-slate-100 rounded"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingRecId(item.id);
                                setEditRecAmount(String(item.amount));
                                setEditRecNote(item.note);
                              }}
                              className="p-1 text-[#003b70] hover:bg-slate-100 rounded"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void onDeleteReclassified(item.id)}
                              className="p-1 text-[#f14634] hover:bg-red-50 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {dataset.reclassifiedIncomes.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-500">
                      Sin ingresos reclasificados registrados.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* 9. Tabla_Gastos_Fijos */}
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="p-4 border-b border-slate-200">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#003b70]">
              Tabla_Gastos_Fijos (Registro Manual con Notas)
            </h2>
            <p className="text-xs text-[#4d4d4d] mt-0.5">
              Registre el valor de los gastos fijos de administración por proyecto con campo alfabético corto de comentarios.
            </p>
          </div>

          <form onSubmit={handleAddFxSubmit} className="p-4 bg-slate-50 border-b border-slate-200 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-6">
                <select
                  value={fxProject}
                  onChange={(e) => setFxProject(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded bg-white text-[#003b70] font-medium"
                >
                  {dataset.projects.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.displayName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-4">
                <input
                  type="number"
                  min="0"
                  step="1000"
                  value={fxAmount}
                  onChange={(e) => setFxAmount(e.target.value)}
                  placeholder="Gasto fijo (COP)"
                  className="w-full px-2.5 py-2 text-xs font-mono-num border border-slate-300 rounded bg-white"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="w-full h-full inline-flex items-center justify-center gap-1 px-3 py-2 rounded bg-[#003b70] text-white text-xs font-semibold hover:bg-[#00274a]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Agregar
                </button>
              </div>
            </div>
            <input
              type="text"
              maxLength={240}
              value={fxNotes}
              onChange={(e) => setFxNotes(e.target.value)}
              placeholder="Notas o comentarios cortos sobre el gasto fijo"
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
            />
          </form>

          <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 text-[#4d4d4d] sticky top-0">
                  <th className="py-2 px-3 text-left font-bold">Proyecto</th>
                  <th className="py-2 px-3 text-right font-bold">Valor</th>
                  <th className="py-2 px-3 text-left font-bold">Notas / Comentarios</th>
                  <th className="py-2 px-3 text-right font-bold">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {dataset.fixedExpenses.map((item) => {
                  const matched = dataset.projects.find((p) =>
                    matchesProjectCode(item.projectCode, p)
                  );
                  const isEditing = editingFxId === item.id;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-semibold text-[#003b70]">
                        {matched ? matched.displayName : item.projectCode}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-num whitespace-nowrap">
                        {isEditing ? (
                          <input
                            type="number"
                            value={editFxAmount}
                            onChange={(e) => setEditFxAmount(e.target.value)}
                            className="w-28 px-2 py-1 text-xs font-mono-num border border-slate-300 rounded text-right"
                          />
                        ) : (
                          formatCOP(item.amount)
                        )}
                      </td>
                      <td className="py-2 px-3 text-[#4d4d4d]">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editFxNotes}
                            onChange={(e) => setEditFxNotes(e.target.value)}
                            className="w-full px-2 py-1 text-xs border border-slate-300 rounded"
                          />
                        ) : (
                          item.notes
                        )}
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        {isEditing ? (
                          <div className="inline-flex gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                void onUpdateFixedExpense({
                                  ...item,
                                  amount: Number(editFxAmount) || 0,
                                  notes: editFxNotes.trim(),
                                });
                                setEditingFxId(null);
                              }}
                              className="p-1 text-emerald-700 hover:bg-emerald-50 rounded"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingFxId(null)}
                              className="p-1 text-slate-500 hover:bg-slate-100 rounded"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingFxId(item.id);
                                setEditFxAmount(String(item.amount));
                                setEditFxNotes(item.notes);
                              }}
                              className="p-1 text-[#003b70] hover:bg-slate-100 rounded"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void onDeleteFixedExpense(item.id)}
                              className="p-1 text-[#f14634] hover:bg-red-50 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
