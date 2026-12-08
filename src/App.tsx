import React, { useEffect, useMemo, useState } from 'react';
import {
  CloudUpload,
  FileText,
  Landmark,
  LayoutDashboard,
  LineChart,
  LogIn,
  LogOut,
  SlidersHorizontal,
} from 'lucide-react';
import {
  auth,
  googleProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from './firebase';
import { INITIAL_SEED_DATASET } from './data/seedData';
import {
  ExcelTableKey,
  FinancialDataset,
  FixedExpenseEntry,
  PlannedInvestmentEntry,
  ProjectAmountRow,
  ProjectRecord,
  ReclassifiedIncomeEntry,
} from './types/financial';
import {
  computeInvestmentFundsBalance,
  computeProjectIncomeStatement,
  consolidateStatements,
} from './utils/financialEngine';
import { exportFinancialWorkbook } from './utils/excelParser';
import { exportStandaloneHtmlReport } from './utils/htmlExporter';
import {
  deleteInvestmentFromCloud,
  deleteManualFixedExpense,
  deleteManualReclassified,
  loadWorkspaceFromFirestore,
  publishFullDatasetToCloud,
  syncInvestment,
  syncManualFixedExpense,
  syncManualReclassified,
  syncPreviousYearToCloud,
  syncTableToCloud,
} from './services/firestoreSync';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InstitutionalBrand } from './components/InstitutionalBrand';
import { DashboardView } from './components/DashboardView';
import { IncomeStatementView } from './components/IncomeStatementView';
import { BreakEvenView } from './components/BreakEvenView';
import { FundsAndInvestmentsView } from './components/FundsAndInvestmentsView';
import { ParametersView } from './components/ParametersView';

type ActiveTab = 'dashboard' | 'informes' | 'equilibrio' | 'fondos' | 'parametros';

const LOCAL_CACHE_KEY = 'faia_ucaldas_financial_dataset_v1';

function loadInitialLocalDataset(): FinancialDataset {
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return INITIAL_SEED_DATASET;
    const parsed = JSON.parse(raw) as Partial<FinancialDataset>;
    return {
      ...INITIAL_SEED_DATASET,
      ...parsed,
      tableMeta: {
        ...INITIAL_SEED_DATASET.tableMeta,
        ...(parsed.tableMeta || {}),
      },
    };
  } catch {
    return INITIAL_SEED_DATASET;
  }
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`;
}

const NAV_ITEMS: { id: ActiveTab; label: string; Icon: React.FC<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Tablero Ejecutivo', Icon: LayoutDashboard },
  { id: 'informes', label: 'Estados de Resultados', Icon: FileText },
  { id: 'equilibrio', label: 'Punto de Equilibrio', Icon: LineChart },
  { id: 'fondos', label: 'Fondos e Inversiones', Icon: Landmark },
  { id: 'parametros', label: 'Parámetros y Excel', Icon: SlidersHorizontal },
];

function FinancialWorkspace() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [inspectProjectCode, setInspectProjectCode] = useState<string | null>(null);
  const [dataset, setDataset] = useState<FinancialDataset>(loadInitialLocalDataset);
  const [user, setUser] = useState<User | null>(null);
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);

  // Persiste copia local inmediata
  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(dataset));
    } catch {
      // Sin almacenamiento local disponible
    }
  }, [dataset]);

  // Suscripción de autenticación y carga única de datos públicos compartidos desde Firestore
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });

    void loadWorkspaceFromFirestore().then((remote) => {
      if (remote) {
        setDataset((prev) => ({
          ...prev,
          ...remote,
          tableMeta: {
            ...prev.tableMeta,
            ...(remote.tableMeta || {}),
          },
        }));
      }
    });

    return () => unsub();
  }, []);

  const allStatements = useMemo(
    () => dataset.projects.map((project) => computeProjectIncomeStatement(project, dataset)),
    [dataset]
  );

  const programStatements = useMemo(
    () => allStatements.filter((s) => s.project.category === 'PROGRAMA_ACADEMICO'),
    [allStatements]
  );

  const specificStatements = useMemo(
    () => allStatements.filter((s) => s.project.category === 'PROYECTO_ESPECIFICO'),
    [allStatements]
  );

  const consolidatedPrograms = useMemo(
    () => consolidateStatements(programStatements, 'CONSOLIDADO PROGRAMAS ACADÉMICOS'),
    [programStatements]
  );

  const consolidatedAllOperating = useMemo(
    () =>
      consolidateStatements(
        [...programStatements, ...specificStatements],
        'CONSOLIDADO GENERAL FACULTAD'
      ),
    [programStatements, specificStatements]
  );

  const funds = useMemo(
    () => computeInvestmentFundsBalance(dataset, allStatements),
    [dataset, allStatements]
  );

  const handleSignIn = async () => {
    setCloudNotice(null);
    try {
      await signInWithPopup(auth, googleProvider);
      setCloudNotice('Sesión iniciada. Los cambios en parámetros e inversiones se sincronizarán en la nube.');
    } catch {
      setCloudNotice('No se completó el inicio de sesión con Google.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setCloudNotice(null);
  };

  const handlePublishSnapshot = async () => {
    if (!user) {
      await handleSignIn();
      return;
    }
    setIsPublishing(true);
    setCloudNotice(null);
    try {
      await publishFullDatasetToCloud(dataset);
      setCloudNotice('Datos publicados en Firestore y disponibles para consulta abierta.');
    } finally {
      setIsPublishing(false);
    }
  };

  const handleUpdatePreviousYear = async (year: number) => {
    setDataset((prev) => ({ ...prev, previousYear: year }));
    if (user?.emailVerified) {
      await syncPreviousYearToCloud(year);
    }
  };

  const handleReplaceExcelTable = async (
    tableKey: ExcelTableKey,
    fileName: string,
    payload: { projects?: ProjectRecord[]; amountRows?: ProjectAmountRow[] }
  ) => {
    const today = new Date().toISOString().slice(0, 10);
    const rowsForCloud =
      tableKey === 'proyectos'
        ? (payload.projects || []).map((p) => ({
            rawCode: p.rawCode,
            code: p.code,
            displayName: p.displayName,
            category: p.category,
            academicLevel: p.academicLevel,
            isTecnicoProfesional: p.isTecnicoProfesional,
          }))
        : (payload.amountRows || []).map((r) => {
            const clean: Record<string, string | number> = {
              projectCode: r.projectCode,
              amount: r.amount,
            };
            if (r.resourceCode) clean.resourceCode = r.resourceCode;
            if (r.month) clean.month = r.month;
            return clean;
          });

    setDataset((prev) => {
      const next = { ...prev };
      if (tableKey === 'proyectos' && payload.projects) next.projects = payload.projects;
      if (tableKey === 'saldo_anterior' && payload.amountRows) next.saldoAnterior = payload.amountRows;
      if (tableKey === 'ingresos_periodo' && payload.amountRows) next.ingresosPeriodo = payload.amountRows;
      if (tableKey === 'ingresos_gratuidad' && payload.amountRows) next.ingresosGratuidad = payload.amountRows;
      if (tableKey === 'mod' && payload.amountRows) next.mod = payload.amountRows;
      if (tableKey === 'cd_periodo' && payload.amountRows) next.cdPeriodo = payload.amountRows;
      if (tableKey === 'cd_gratuidad' && payload.amountRows) next.cdGratuidad = payload.amountRows;

      next.tableMeta = {
        ...prev.tableMeta,
        [tableKey]: {
          fileName,
          updatedAt: today,
          rowCount: rowsForCloud.length,
        },
      };
      return next;
    });

    if (user?.emailVerified) {
      await syncTableToCloud(tableKey, fileName, rowsForCloud, dataset.previousYear);
    }
  };

  const handleAddReclassified = async (entry: Omit<ReclassifiedIncomeEntry, 'id'>) => {
    const created: ReclassifiedIncomeEntry = { ...entry, id: makeDocId('rec') };
    setDataset((prev) => ({
      ...prev,
      reclassifiedIncomes: [created, ...prev.reclassifiedIncomes],
    }));
    if (user?.emailVerified) {
      await syncManualReclassified(created, true, dataset.previousYear);
    }
  };

  const handleUpdateReclassified = async (entry: ReclassifiedIncomeEntry) => {
    setDataset((prev) => ({
      ...prev,
      reclassifiedIncomes: prev.reclassifiedIncomes.map((r) => (r.id === entry.id ? entry : r)),
    }));
    if (user?.emailVerified) {
      await syncManualReclassified(entry, false, dataset.previousYear);
    }
  };

  const handleDeleteReclassified = async (id: string) => {
    setDataset((prev) => ({
      ...prev,
      reclassifiedIncomes: prev.reclassifiedIncomes.filter((r) => r.id !== id),
    }));
    if (user?.emailVerified) {
      await deleteManualReclassified(id);
    }
  };

  const handleAddFixedExpense = async (entry: Omit<FixedExpenseEntry, 'id'>) => {
    const created: FixedExpenseEntry = { ...entry, id: makeDocId('fx') };
    setDataset((prev) => ({
      ...prev,
      fixedExpenses: [created, ...prev.fixedExpenses],
    }));
    if (user?.emailVerified) {
      await syncManualFixedExpense(created, true, dataset.previousYear);
    }
  };

  const handleUpdateFixedExpense = async (entry: FixedExpenseEntry) => {
    setDataset((prev) => ({
      ...prev,
      fixedExpenses: prev.fixedExpenses.map((f) => (f.id === entry.id ? entry : f)),
    }));
    if (user?.emailVerified) {
      await syncManualFixedExpense(entry, false, dataset.previousYear);
    }
  };

  const handleDeleteFixedExpense = async (id: string) => {
    setDataset((prev) => ({
      ...prev,
      fixedExpenses: prev.fixedExpenses.filter((f) => f.id !== id),
    }));
    if (user?.emailVerified) {
      await deleteManualFixedExpense(id);
    }
  };

  const handleAddInvestment = async (entry: Omit<PlannedInvestmentEntry, 'id'>) => {
    const created: PlannedInvestmentEntry = { ...entry, id: makeDocId('inv') };
    setDataset((prev) => ({
      ...prev,
      investments: [created, ...prev.investments],
    }));
    if (user?.emailVerified) {
      await syncInvestment(created, true, dataset.previousYear);
    }
  };

  const handleUpdateInvestment = async (entry: PlannedInvestmentEntry) => {
    setDataset((prev) => ({
      ...prev,
      investments: prev.investments.map((i) => (i.id === entry.id ? entry : i)),
    }));
    if (user?.emailVerified) {
      await syncInvestment(entry, false, dataset.previousYear);
    }
  };

  const handleDeleteInvestment = async (id: string) => {
    setDataset((prev) => ({
      ...prev,
      investments: prev.investments.filter((i) => i.id !== id),
    }));
    if (user?.emailVerified) {
      await deleteInvestmentFromCloud(id);
    }
  };

  const handleResetToSeed = async () => {
    setDataset(INITIAL_SEED_DATASET);
    if (user?.emailVerified) {
      await publishFullDatasetToCloud(INITIAL_SEED_DATASET);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F8FAFC] text-[#1E293B]">
      {/* Barra Lateral Institucional */}
      <aside className="lg:w-64 bg-[#003b70] text-white shrink-0 flex flex-col justify-between no-print">
        <div>
          <div className="p-5 border-b border-white/15">
            <InstitutionalBrand variant="dark" compact />
          </div>

          <nav className="p-3 space-y-1">
            {NAV_ITEMS.map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#e1753a] text-white'
                      : 'text-white/85 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Control de Sesión y Publicación Compartida */}
        <div className="p-4 border-t border-white/15 space-y-2.5 text-xs">
          {user ? (
            <>
              <div className="text-white/80 truncate" title={user.email || ''}>
                {user.email}
              </div>
              <button
                type="button"
                disabled={isPublishing}
                onClick={() => void handlePublishSnapshot()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-white text-[#003b70] font-semibold hover:bg-slate-100 disabled:opacity-60 whitespace-nowrap"
              >
                <CloudUpload className="w-3.5 h-3.5" />
                {isPublishing ? 'Sincronizando...' : 'Publicar en la Nube'}
              </button>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md border border-white/25 text-white/90 hover:bg-white/10 whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                Cerrar sesión
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => void handleSignIn()}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-white text-[#003b70] font-semibold hover:bg-slate-100 whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5" />
              Iniciar sesión para guardar
            </button>
          )}
        </div>
      </aside>

      {/* Área Principal de Contenido */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Encabezado Superior Limpio */}
        <header className="bg-white border-b border-slate-200 px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold uppercase tracking-wider text-[#003b70]">
              Sistema de Control y Análisis Financiero
            </span>
            <span className="text-slate-300">|</span>
            <span className="text-xs font-medium text-[#4d4d4d]">
              Año Anterior Base: <strong className="font-mono-num text-[#003b70]">{dataset.previousYear}</strong>
            </span>
          </div>

          <div className="text-xs text-[#4d4d4d]">
            Consulta abierta institucional · {dataset.projects.length} proyectos cargados
          </div>
        </header>

        {cloudNotice && (
          <div className="mx-6 mt-4 px-4 py-2.5 rounded-md border border-[#6ea6f3] bg-[#6ea6f3]/10 text-xs font-medium text-[#003b70] flex items-center justify-between no-print">
            <span>{cloudNotice}</span>
            <button
              type="button"
              onClick={() => setCloudNotice(null)}
              className="text-[#003b70] font-bold ml-4"
            >
              Cerrar
            </button>
          </div>
        )}

        <main className="flex-1 p-5 lg:p-6 max-w-[1440px] w-full mx-auto">
          {activeTab === 'dashboard' && (
            <DashboardView
              dataset={dataset}
              allStatements={allStatements}
              consolidatedPrograms={consolidatedPrograms}
              consolidatedAllOperating={consolidatedAllOperating}
              funds={funds}
              onInspectProgram={(code, targetTab) => {
                setInspectProjectCode(code);
                setActiveTab(targetTab);
              }}
              onExportExcel={() => exportFinancialWorkbook(dataset, allStatements, funds)}
              onExportHtml={() =>
                exportStandaloneHtmlReport(
                  dataset,
                  consolidatedPrograms,
                  programStatements,
                  specificStatements,
                  funds
                )
              }
            />
          )}

          {activeTab === 'informes' && (
            <IncomeStatementView
              dataset={dataset}
              allStatements={allStatements}
              initialSelectedCode={inspectProjectCode}
              onExportExcel={() => exportFinancialWorkbook(dataset, allStatements, funds)}
            />
          )}

          {activeTab === 'equilibrio' && (
            <BreakEvenView
              allStatements={allStatements}
              initialSelectedCode={inspectProjectCode}
            />
          )}

          {activeTab === 'fondos' && (
            <FundsAndInvestmentsView
              dataset={dataset}
              allStatements={allStatements}
              funds={funds}
              onAddInvestment={handleAddInvestment}
              onUpdateInvestment={handleUpdateInvestment}
              onDeleteInvestment={handleDeleteInvestment}
            />
          )}

          {activeTab === 'parametros' && (
            <ParametersView
              dataset={dataset}
              onUpdatePreviousYear={handleUpdatePreviousYear}
              onReplaceExcelTable={handleReplaceExcelTable}
              onAddReclassified={handleAddReclassified}
              onUpdateReclassified={handleUpdateReclassified}
              onDeleteReclassified={handleDeleteReclassified}
              onAddFixedExpense={handleAddFixedExpense}
              onUpdateFixedExpense={handleUpdateFixedExpense}
              onDeleteFixedExpense={handleDeleteFixedExpense}
              onResetToSeed={handleResetToSeed}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <FinancialWorkspace />
    </ErrorBoundary>
  );
}
