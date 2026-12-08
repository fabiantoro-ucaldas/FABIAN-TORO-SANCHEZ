import { updateDoc } from 'firebase/firestore';
import {
  auth,
  collection,
  db,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  handleFirestoreError,
  limit,
  OperationType,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  WORKSPACE_ID,
} from '../firebase';
import {
  ExcelTableKey,
  FinancialDataset,
  FixedExpenseEntry,
  PlannedInvestmentEntry,
  ProjectAmountRow,
  ProjectRecord,
  ReclassifiedIncomeEntry,
} from '../types/financial';
import { classifyProject } from '../utils/financialEngine';

function sanitizeProjectForFirestore(p: ProjectRecord) {
  return {
    rawCode: p.rawCode,
    code: p.code,
    displayName: p.displayName,
    category: p.category,
    academicLevel: p.academicLevel,
    isTecnicoProfesional: p.isTecnicoProfesional,
  };
}

function sanitizeAmountRowForFirestore(r: ProjectAmountRow) {
  const obj: Record<string, string | number> = {
    projectCode: r.projectCode,
    amount: Number(r.amount) || 0,
  };
  if (r.resourceCode) obj.resourceCode = r.resourceCode;
  if (r.month) obj.month = r.month;
  return obj;
}

export async function loadWorkspaceFromFirestore(): Promise<Partial<FinancialDataset> | null> {
  const wsPath = `workspaces/${WORKSPACE_ID}`;
  let wsSnap;
  try {
    wsSnap = await getDoc(doc(db, 'workspaces', WORKSPACE_ID));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, wsPath);
  }

  if (!wsSnap || !wsSnap.exists()) {
    return null;
  }

  const wsData = wsSnap.data();
  const partial: Partial<FinancialDataset> = {
    previousYear: Number(wsData.previousYear) || 2026,
  };

  try {
    const tablesSnap = await getDocs(
      query(
        collection(db, 'workspaces', WORKSPACE_ID, 'tables'),
        where('workspaceId', '==', WORKSPACE_ID),
        limit(20)
      )
    );

    const tableMetaUpdate: Partial<FinancialDataset['tableMeta']> = {};
    tablesSnap.forEach((docSnap) => {
      const d = docSnap.data();
      const key = d.tableKey as ExcelTableKey;
      const rows = Array.isArray(d.rows) ? d.rows : [];
      const updatedStr =
        d.updatedAt instanceof Timestamp
          ? d.updatedAt.toDate().toISOString().slice(0, 10)
          : new Date().toISOString().slice(0, 10);

      tableMetaUpdate[key] = {
        fileName: String(d.fileName || `${key}.xlsx`),
        updatedAt: updatedStr,
        rowCount: Number(d.rowCount ?? rows.length),
      };

      if (key === 'proyectos') {
        partial.projects = rows.map((r: Record<string, unknown>) =>
          classifyProject(String(r.rawCode || r.code || ''), String(r.displayName || ''))
        );
      } else if (key === 'saldo_anterior') {
        partial.saldoAnterior = rows as ProjectAmountRow[];
      } else if (key === 'ingresos_periodo') {
        partial.ingresosPeriodo = rows as ProjectAmountRow[];
      } else if (key === 'ingresos_gratuidad') {
        partial.ingresosGratuidad = rows as ProjectAmountRow[];
      } else if (key === 'mod') {
        partial.mod = rows as ProjectAmountRow[];
      } else if (key === 'cd_periodo') {
        partial.cdPeriodo = rows as ProjectAmountRow[];
      } else if (key === 'cd_gratuidad') {
        partial.cdGratuidad = rows as ProjectAmountRow[];
      }
    });

    if (Object.keys(tableMetaUpdate).length > 0) {
      partial.tableMeta = tableMetaUpdate as FinancialDataset['tableMeta'];
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `${wsPath}/tables`);
  }

  try {
    const recSnap = await getDocs(
      query(
        collection(db, 'workspaces', WORKSPACE_ID, 'reclassifications'),
        where('workspaceId', '==', WORKSPACE_ID),
        limit(200)
      )
    );
    partial.reclassifiedIncomes = recSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        projectCode: String(data.projectCode),
        amount: Number(data.amount) || 0,
        note: String(data.note || ''),
        createdByUid: String(data.createdByUid || ''),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `${wsPath}/reclassifications`);
  }

  try {
    const fxSnap = await getDocs(
      query(
        collection(db, 'workspaces', WORKSPACE_ID, 'fixedExpenses'),
        where('workspaceId', '==', WORKSPACE_ID),
        limit(200)
      )
    );
    partial.fixedExpenses = fxSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        projectCode: String(data.projectCode),
        amount: Number(data.amount) || 0,
        notes: String(data.notes || ''),
        createdByUid: String(data.createdByUid || ''),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `${wsPath}/fixedExpenses`);
  }

  try {
    const invSnap = await getDocs(
      query(
        collection(db, 'workspaces', WORKSPACE_ID, 'investments'),
        where('workspaceId', '==', WORKSPACE_ID),
        limit(200)
      )
    );
    partial.investments = invSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        projectCode: String(data.projectCode),
        concept: String(data.concept || ''),
        estimatedValue: Number(data.estimatedValue) || 0,
        targetYear: Number(data.targetYear) || 2027,
        createdByUid: String(data.createdByUid || ''),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `${wsPath}/investments`);
  }

  return partial;
}

export async function ensureWorkspaceDoc(previousYear: number): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const wsRef = doc(db, 'workspaces', WORKSPACE_ID);
  const wsPath = `workspaces/${WORKSPACE_ID}`;
  try {
    const snap = await getDoc(wsRef);
    if (!snap.exists()) {
      await setDoc(wsRef, {
        workspaceId: WORKSPACE_ID,
        previousYear,
        isPublicRead: true,
        ownerId: uid,
        updatedByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, wsPath);
  }
}

export async function syncPreviousYearToCloud(previousYear: number): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  await ensureWorkspaceDoc(previousYear);
  const wsRef = doc(db, 'workspaces', WORKSPACE_ID);
  try {
    await updateDoc(wsRef, {
      previousYear,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}`);
  }
}

export async function syncTableToCloud(
  tableKey: ExcelTableKey,
  fileName: string,
  rows: Record<string, unknown>[],
  previousYear: number
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  await ensureWorkspaceDoc(previousYear);
  const path = `workspaces/${WORKSPACE_ID}/tables/${tableKey}`;
  const tableRef = doc(db, 'workspaces', WORKSPACE_ID, 'tables', tableKey);
  const clipped = rows.slice(0, 500);

  try {
    const existingSnap = await getDoc(tableRef);
    if (!existingSnap.exists()) {
      await setDoc(tableRef, {
        workspaceId: WORKSPACE_ID,
        tableKey,
        fileName: fileName.slice(0, 160),
        rows: clipped,
        rowCount: clipped.length,
        updatedByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(tableRef, {
        fileName: fileName.slice(0, 160),
        rows: clipped,
        rowCount: clipped.length,
        updatedByUid: uid,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncManualReclassified(
  entry: ReclassifiedIncomeEntry,
  isNew: boolean,
  previousYear: number
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  await ensureWorkspaceDoc(previousYear);
  const path = `workspaces/${WORKSPACE_ID}/reclassifications/${entry.id}`;
  const ref = doc(db, 'workspaces', WORKSPACE_ID, 'reclassifications', entry.id);

  try {
    if (isNew) {
      await setDoc(ref, {
        workspaceId: WORKSPACE_ID,
        projectCode: entry.projectCode,
        amount: entry.amount,
        note: entry.note.slice(0, 240),
        createdByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          workspaceId: WORKSPACE_ID,
          projectCode: entry.projectCode,
          amount: entry.amount,
          note: entry.note.slice(0, 240),
          createdByUid: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          projectCode: entry.projectCode,
          amount: entry.amount,
          note: entry.note.slice(0, 240),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteManualReclassified(id: string): Promise<void> {
  if (!auth.currentUser?.uid) return;
  const path = `workspaces/${WORKSPACE_ID}/reclassifications/${id}`;
  try {
    const snap = await getDoc(doc(db, 'workspaces', WORKSPACE_ID, 'reclassifications', id));
    if (snap.exists()) {
      await deleteDoc(doc(db, 'workspaces', WORKSPACE_ID, 'reclassifications', id));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncManualFixedExpense(
  entry: FixedExpenseEntry,
  isNew: boolean,
  previousYear: number
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  await ensureWorkspaceDoc(previousYear);
  const path = `workspaces/${WORKSPACE_ID}/fixedExpenses/${entry.id}`;
  const ref = doc(db, 'workspaces', WORKSPACE_ID, 'fixedExpenses', entry.id);

  try {
    if (isNew) {
      await setDoc(ref, {
        workspaceId: WORKSPACE_ID,
        projectCode: entry.projectCode,
        amount: entry.amount,
        notes: entry.notes.slice(0, 240),
        createdByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          workspaceId: WORKSPACE_ID,
          projectCode: entry.projectCode,
          amount: entry.amount,
          notes: entry.notes.slice(0, 240),
          createdByUid: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          projectCode: entry.projectCode,
          amount: entry.amount,
          notes: entry.notes.slice(0, 240),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteManualFixedExpense(id: string): Promise<void> {
  if (!auth.currentUser?.uid) return;
  const path = `workspaces/${WORKSPACE_ID}/fixedExpenses/${id}`;
  try {
    const snap = await getDoc(doc(db, 'workspaces', WORKSPACE_ID, 'fixedExpenses', id));
    if (snap.exists()) {
      await deleteDoc(doc(db, 'workspaces', WORKSPACE_ID, 'fixedExpenses', id));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncInvestment(
  entry: PlannedInvestmentEntry,
  isNew: boolean,
  previousYear: number
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  await ensureWorkspaceDoc(previousYear);
  const path = `workspaces/${WORKSPACE_ID}/investments/${entry.id}`;
  const ref = doc(db, 'workspaces', WORKSPACE_ID, 'investments', entry.id);

  try {
    if (isNew) {
      await setDoc(ref, {
        workspaceId: WORKSPACE_ID,
        projectCode: entry.projectCode,
        concept: entry.concept.slice(0, 240),
        estimatedValue: entry.estimatedValue,
        targetYear: entry.targetYear,
        createdByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          workspaceId: WORKSPACE_ID,
          projectCode: entry.projectCode,
          concept: entry.concept.slice(0, 240),
          estimatedValue: entry.estimatedValue,
          targetYear: entry.targetYear,
          createdByUid: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          projectCode: entry.projectCode,
          concept: entry.concept.slice(0, 240),
          estimatedValue: entry.estimatedValue,
          targetYear: entry.targetYear,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteInvestmentFromCloud(id: string): Promise<void> {
  if (!auth.currentUser?.uid) return;
  const path = `workspaces/${WORKSPACE_ID}/investments/${id}`;
  try {
    const snap = await getDoc(doc(db, 'workspaces', WORKSPACE_ID, 'investments', id));
    if (snap.exists()) {
      await deleteDoc(doc(db, 'workspaces', WORKSPACE_ID, 'investments', id));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function publishFullDatasetToCloud(dataset: FinancialDataset): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  await ensureWorkspaceDoc(dataset.previousYear);
  await syncPreviousYearToCloud(dataset.previousYear);

  await syncTableToCloud(
    'proyectos',
    dataset.tableMeta.proyectos.fileName,
    dataset.projects.map(sanitizeProjectForFirestore),
    dataset.previousYear
  );
  await syncTableToCloud(
    'saldo_anterior',
    dataset.tableMeta.saldo_anterior.fileName,
    dataset.saldoAnterior.map(sanitizeAmountRowForFirestore),
    dataset.previousYear
  );
  await syncTableToCloud(
    'ingresos_periodo',
    dataset.tableMeta.ingresos_periodo.fileName,
    dataset.ingresosPeriodo.map(sanitizeAmountRowForFirestore),
    dataset.previousYear
  );
  await syncTableToCloud(
    'ingresos_gratuidad',
    dataset.tableMeta.ingresos_gratuidad.fileName,
    dataset.ingresosGratuidad.map(sanitizeAmountRowForFirestore),
    dataset.previousYear
  );
  await syncTableToCloud(
    'mod',
    dataset.tableMeta.mod.fileName,
    dataset.mod.map(sanitizeAmountRowForFirestore),
    dataset.previousYear
  );
  await syncTableToCloud(
    'cd_periodo',
    dataset.tableMeta.cd_periodo.fileName,
    dataset.cdPeriodo.map(sanitizeAmountRowForFirestore),
    dataset.previousYear
  );
  await syncTableToCloud(
    'cd_gratuidad',
    dataset.tableMeta.cd_gratuidad.fileName,
    dataset.cdGratuidad.map(sanitizeAmountRowForFirestore),
    dataset.previousYear
  );

  for (const r of dataset.reclassifiedIncomes) {
    await syncManualReclassified(r, false, dataset.previousYear);
  }
  for (const f of dataset.fixedExpenses) {
    await syncManualFixedExpense(f, false, dataset.previousYear);
  }
  for (const inv of dataset.investments) {
    await syncInvestment(inv, false, dataset.previousYear);
  }
}
