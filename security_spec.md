# Especificación de Seguridad Firestore — Control Financiero FAIA

## 1. Invariantes de Datos (Data Invariants)
1. **Aislamiento de Espacio de Trabajo**: Toda tabla maestra, reclasificación, gasto fijo e inversión pertenece obligatoriamente a un `workspaceId` existente y verificado (`workspaces/{workspaceId}`), validado mediante `exists()` en creación/actualización y `get()` en lectura individual.
2. **Consulta Pública Segura (Sin PII)**: Los informes, tableros y tablas financieras de la Facultad no almacenan PII (teléfonos, direcciones ni correos personales) y permiten `get`/`list` únicamente sobre documentos cuyo `isPublicRead == true` o `workspaceId == workspaceId` explícito, evitando lecturas indiscriminadas o fugas de colección.
3. **Escrituras Exclusivas para Usuarios Verificados**: Ningún usuario anónimo ni sin `request.auth.token.email_verified == true` puede crear, modificar o eliminar documentos.
4. **Integridad de Identidad y Campos Inmutables**: Todo registro manual (`reclassifications`, `fixedExpenses`, `investments`) y tabla (`tables`) exige `createdByUid == request.auth.uid` (o `updatedByUid == request.auth.uid`) al crearse, y bloquea mutaciones sobre `workspaceId`, `createdByUid` y `createdAt` en actualizaciones.
5. **Integridad Temporal de Servidor**: Todo `createdAt` al crear y `updatedAt` al crear/actualizar debe coincidir estrictamente con `request.time`.
6. **Bloqueo de Campos Fantasma y Límites de Tamaño**: Toda creación valida `keys().hasAll(...) && keys().hasOnly(...)`; toda actualización valida `affectedKeys().hasOnly(...)` y re-evalúa el helper completo `isValid[Entity](incoming())`.

## 2. "Dirty Dozen" Payloads de Prueba (Deben devolver PERMISSION_DENIED)
1. **Unauthenticated Create on Workspace**: Usuario sin autenticar intenta crear `/workspaces/faia-ucaldas`.
2. **Unverified Email Spoof**: Usuario con `email: 'fabian.toro@ucaldas.edu.co'` pero `email_verified: false` intenta crear o actualizar `/workspaces/faia-ucaldas/tables/proyectos`.
3. **Ghost / Shadow Field Injection**: Usuario autenticado envía `isAdmin: true` o `extraShadow: 123` en `/workspaces/faia-ucaldas/reclassifications/entry1`.
4. **ID Poisoning**: Intento de escritura con ID inválido de 200 caracteres o con caracteres prohibidos (`../bad$id`).
5. **Identity Spoofing on Create**: Usuario A intenta crear una inversión con `createdByUid: 'usuario-B'`.
6. **Orphan Subcollection Write**: Creación de una tabla en `/workspaces/inexistente-999/tables/proyectos` sin documento padre existente.
7. **Client-Spoofed Timestamp**: Creación de gasto fijo con `createdAt` arbitrario del cliente distinto de `request.time`.
8. **Immutable Field Tampering**: Actualización de `/workspaces/faia-ucaldas/investments/inv1` intentando cambiar `createdByUid` o `workspaceId`.
9. **TableKey Allowlist Bypass**: Creación de `/workspaces/faia-ucaldas/tables/hacked_table` con `tableKey` fuera de la lista permitida.
10. **Denial of Wallet Oversized Array/String**: Tabla con `rows.size() > 500` o string `concept` mayor a 240 caracteres.
11. **Unauthorized Delete by Non-Owner Non-Admin**: Usuario B (no propietario y no admin) intenta eliminar gasto fijo creado por Usuario A.
12. **Privilege Escalation on `/admins/{uid}`**: Usuario estándar intenta escribir su propio documento en `/admins/uid-atacante`.
