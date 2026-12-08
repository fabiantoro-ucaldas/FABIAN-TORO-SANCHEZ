import {
  FinancialDataset,
  IncomeStatementResult,
  InvestmentFundBalance,
} from '../types/financial';
import { formatCOP } from './financialEngine';

export function exportStandaloneHtmlReport(
  dataset: FinancialDataset,
  consolidatedPrograms: IncomeStatementResult,
  programStatements: IncomeStatementResult[],
  specificStatements: IncomeStatementResult[],
  funds: InvestmentFundBalance[]
): void {
  const generatedAt = new Date().toLocaleDateString('es-CO', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const renderRows = (items: IncomeStatementResult[]) =>
    items
      .map(
        (s) => `
      <tr>
        <td style="font-weight:600;color:#003b70;">${s.project.displayName}</td>
        <td class="num">${formatCOP(s.ingresosPeriodo)}</td>
        <td class="num">${formatCOP(s.ingresosGratuidad)}</td>
        <td class="num bold">${formatCOP(s.totalIngresos)}</td>
        <td class="num">${formatCOP(s.costoMOD + s.costosDirectos)}</td>
        <td class="num bold">${formatCOP(s.utilidadOperacional)}</td>
        <td class="num">${formatCOP(s.reservaPresupuestal)}</td>
        <td class="num bold">${formatCOP(s.disponibilidadInversion)}</td>
        <td><span class="badge ${s.semaforo.toLowerCase()}">${s.semaforoLabel}</span></td>
      </tr>`
      )
      .join('');

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Informe Ejecutivo Financiero — Facultad de Inteligencia Artificial e Ingenierías</title>
  <style>
    body { font-family: 'Segoe UI', system-ui, sans-serif; margin: 0; padding: 32px; background: #f8fafc; color: #1e293b; }
    .container { max-width: 1200px; margin: 0 auto; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 10px; padding: 32px; }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #003b70; padding-bottom: 18px; margin-bottom: 24px; }
    .brand { display: flex; align-items: center; gap: 14px; }
    .tag { background: #e1753a; color: #fff; font-weight: 700; font-size: 11px; padding: 3px 8px; letter-spacing: 0.06em; }
    h1 { margin: 4px 0 0; font-size: 20px; color: #003b70; text-transform: uppercase; }
    h2 { font-size: 15px; color: #003b70; border-left: 4px solid #e1753a; padding-left: 10px; margin: 28px 0 12px; text-transform: uppercase; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; margin-bottom: 20px; }
    .kpi { border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px; background: #f8fafc; }
    .kpi-label { font-size: 11px; text-transform: uppercase; color: #4d4d4d; font-weight: 600; }
    .kpi-val { font-size: 20px; font-weight: 700; color: #003b70; margin-top: 6px; font-variant-numeric: tabular-nums; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 8px; }
    th { background: #003b70; color: #ffffff; text-align: left; padding: 9px 10px; font-weight: 600; }
    td { border-bottom: 1px solid #e2e8f0; padding: 8px 10px; }
    .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .bold { font-weight: 700; }
    .badge { padding: 3px 8px; border-radius: 4px; font-size: 11px; font-weight: 600; display: inline-block; }
    .optimo { background: #dcfce7; color: #166534; }
    .atencion { background: #fef3c7; color: #92400e; }
    .critico { background: #fee2e2; color: #991b1b; }
    .footer { margin-top: 28px; font-size: 11px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 12px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="brand">
        <div>
          <span class="tag">UNIVERSIDAD DE CALDAS · FACULTAD DE</span>
          <h1>Inteligencia Artificial e Ingenierías — Informe Financiero</h1>
        </div>
      </div>
      <div style="text-align:right;font-size:12px;color:#4d4d4d;">
        <div><strong>Año Base Anterior:</strong> ${dataset.previousYear}</div>
        <div><strong>Fecha de Corte:</strong> ${generatedAt}</div>
      </div>
    </div>

    <div class="kpis">
      <div class="kpi"><div class="kpi-label">Total Ingresos Programas</div><div class="kpi-val">${formatCOP(consolidatedPrograms.totalIngresos)}</div></div>
      <div class="kpi"><div class="kpi-label">Utilidad Operacional</div><div class="kpi-val">${formatCOP(consolidatedPrograms.utilidadOperacional)}</div></div>
      <div class="kpi"><div class="kpi-label">Reserva Presupuestal</div><div class="kpi-val">${formatCOP(consolidatedPrograms.reservaPresupuestal)}</div></div>
      <div class="kpi"><div class="kpi-label">Disponibilidad Inversión</div><div class="kpi-val">${formatCOP(consolidatedPrograms.disponibilidadInversion)}</div></div>
    </div>

    <h2>1. Programas Académicos (Con Transferencia Nivel Central 20%)</h2>
    <table>
      <thead>
        <tr>
          <th>Programa Académico</th><th class="num">Ing. Periodo</th><th class="num">Gratuidad</th>
          <th class="num">Total Ingresos</th><th class="num">MOD + CD</th><th class="num">Utilidad Operacional</th>
          <th class="num">Reserva Presupuestal</th><th class="num">Disp. Inversión</th><th>Semaforización</th>
        </tr>
      </thead>
      <tbody>${renderRows(programStatements)}</tbody>
    </table>

    <h2>2. Proyectos Específicos (Sin Transferencia Nivel Central 20%)</h2>
    <table>
      <thead>
        <tr>
          <th>Proyecto Específico</th><th class="num">Ing. Periodo</th><th class="num">Gratuidad</th>
          <th class="num">Total Ingresos</th><th class="num">MOD + CD</th><th class="num">Utilidad Operacional</th>
          <th class="num">Reserva Presupuestal</th><th class="num">Disp. Inversión</th><th>Semaforización</th>
        </tr>
      </thead>
      <tbody>${renderRows(specificStatements)}</tbody>
    </table>

    <h2>3. Balance General de Fondos de Inversión</h2>
    <table>
      <thead>
        <tr>
          <th>Fondo de Inversión</th><th class="num">Saldo Año Anterior</th><th class="num">Nuevos Ingresos</th>
          <th class="num">Inversiones</th><th class="num">Nuevo Saldo</th><th>Origen de Recursos</th>
        </tr>
      </thead>
      <tbody>
        ${funds
          .map(
            (f) => `
          <tr>
            <td style="font-weight:600;color:#003b70;">${f.project.displayName}</td>
            <td class="num">${formatCOP(f.saldoAnioAnterior)}</td>
            <td class="num">${formatCOP(f.nuevosIngresos)}</td>
            <td class="num">${formatCOP(f.inversiones)}</td>
            <td class="num bold">${formatCOP(f.nuevoSaldo)}</td>
            <td>${f.fuenteIngresosDetalle}</td>
          </tr>`
          )
          .join('')}
      </tbody>
    </table>

    <div class="footer">
      Universidad de Caldas · Facultad de Inteligencia Artificial e Ingenierías · Reporte ejecutivo descargable para consulta institucional abierta.
    </div>
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Informe_Ejecutivo_FAIA_${dataset.previousYear}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
