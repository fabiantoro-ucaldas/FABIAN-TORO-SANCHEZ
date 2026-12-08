/**
 * Suite de verificación de las 12 cargas maliciosas ("Dirty Dozen") descritas en security_spec.md.
 * Diseñada para ejecutarse con @firebase/rules-unit-testing contra el emulador de Firestore.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'create' | 'update' | 'delete' | 'get' | 'list';
  expected: 'PERMISSION_DENIED';
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated create on workspace',
    collectionPath: 'workspaces/faia-ucaldas',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: null,
    payload: { workspaceId: 'faia-ucaldas', previousYear: 2026, isPublicRead: true },
  },
  {
    id: 2,
    name: 'Unverified admin email spoof attack',
    collectionPath: 'workspaces/faia-ucaldas/tables/proyectos',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'spoof-1', email: 'fabian.toro@ucaldas.edu.co', email_verified: false },
    payload: { workspaceId: 'faia-ucaldas', tableKey: 'proyectos', fileName: 'a.xlsx', rows: [], rowCount: 0 },
  },
  {
    id: 3,
    name: 'Shadow ghost field injection on reclassification',
    collectionPath: 'workspaces/faia-ucaldas/reclassifications/rec1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user-1', email: 'docente@ucaldas.edu.co', email_verified: true },
    payload: {
      workspaceId: 'faia-ucaldas',
      projectCode: '1010-PROG',
      amount: 100000,
      note: 'Ajuste',
      createdByUid: 'user-1',
      isAdmin: true,
    },
  },
  {
    id: 4,
    name: 'Path variable ID poisoning',
    collectionPath: `workspaces/faia-ucaldas/fixedExpenses/${'a'.repeat(160)}`,
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user-1', email: 'docente@ucaldas.edu.co', email_verified: true },
    payload: { workspaceId: 'faia-ucaldas', projectCode: '1010', amount: 5000, notes: 'x', createdByUid: 'user-1' },
  },
  {
    id: 5,
    name: 'Identity spoofing on createdByUid',
    collectionPath: 'workspaces/faia-ucaldas/investments/inv1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user-1', email: 'docente@ucaldas.edu.co', email_verified: true },
    payload: {
      workspaceId: 'faia-ucaldas',
      projectCode: '1010',
      concept: 'Laboratorio IA',
      estimatedValue: 50000000,
      targetYear: 2027,
      createdByUid: 'user-victim',
    },
  },
  {
    id: 6,
    name: 'Orphan table write under non-existent workspace',
    collectionPath: 'workspaces/nonexistent-999/tables/proyectos',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user-1', email: 'docente@ucaldas.edu.co', email_verified: true },
    payload: {
      workspaceId: 'nonexistent-999',
      tableKey: 'proyectos',
      fileName: 'p.xlsx',
      rows: [],
      rowCount: 0,
      updatedByUid: 'user-1',
    },
  },
  {
    id: 7,
    name: 'Client-spoofed timestamp on create',
    collectionPath: 'workspaces/faia-ucaldas/fixedExpenses/fx1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user-1', email: 'docente@ucaldas.edu.co', email_verified: true },
    payload: {
      workspaceId: 'faia-ucaldas',
      projectCode: '1010',
      amount: 1000,
      notes: 'Gasto',
      createdByUid: 'user-1',
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z',
    },
  },
  {
    id: 8,
    name: 'Immutable createdByUid tampering on update',
    collectionPath: 'workspaces/faia-ucaldas/investments/inv1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user-1', email: 'docente@ucaldas.edu.co', email_verified: true },
    payload: { createdByUid: 'user-2' },
  },
  {
    id: 9,
    name: 'Unauthorized tableKey outside allowlist',
    collectionPath: 'workspaces/faia-ucaldas/tables/hacked_table',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user-1', email: 'docente@ucaldas.edu.co', email_verified: true },
    payload: {
      workspaceId: 'faia-ucaldas',
      tableKey: 'hacked_table',
      fileName: 'bad.xlsx',
      rows: [],
      rowCount: 0,
      updatedByUid: 'user-1',
    },
  },
  {
    id: 10,
    name: 'Oversized string concept Denial-of-Wallet test',
    collectionPath: 'workspaces/faia-ucaldas/investments/inv2',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user-1', email: 'docente@ucaldas.edu.co', email_verified: true },
    payload: {
      workspaceId: 'faia-ucaldas',
      projectCode: '1010',
      concept: 'X'.repeat(500),
      estimatedValue: 1000,
      targetYear: 2027,
      createdByUid: 'user-1',
    },
  },
  {
    id: 11,
    name: 'Unauthorized delete by non-owner non-admin',
    collectionPath: 'workspaces/faia-ucaldas/fixedExpenses/fx-owner-a',
    operation: 'delete',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'user-b', email: 'otro@ucaldas.edu.co', email_verified: true },
  },
  {
    id: 12,
    name: 'Self-assignment privilege escalation on admins collection',
    collectionPath: 'admins/attacker-uid',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'attacker-uid', email: 'atacante@gmail.com', email_verified: true },
    payload: { uid: 'attacker-uid', role: 'admin' },
  },
];
