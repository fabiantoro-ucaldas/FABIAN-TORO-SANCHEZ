import React, { useMemo, useState } from 'react';
import { BreakEvenAnalysis, IncomeStatementResult } from '../types/financial';
import {
  computeBreakEvenAnalysis,
  formatCompactCOP,
  formatCOP,
} from '../utils/financialEngine';

interface BreakEvenViewProps {
  allStatements: IncomeStatementResult[];
  initialSelectedCode?: string | null;
}

interface BreakEvenChartProps {
  analysis: BreakEvenAnalysis;
  compact?: boolean;
}

const BreakEvenSvgChart: React.FC<BreakEvenChartProps> = ({ analysis, compact = false }) => {
  const [hoverPct, setHoverPct] = useState<number | null>(null);

  const width = 760;
  const height = compact ? 310 : 410;
  const padLeft = 86;
  const padRight = 32;
  const padTop = 30;
  const padBottom = 56;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxPct = analysis.series[analysis.series.length - 1]?.capacityPct || 160;
  const maxY = Math.max(
    1,
    ...analysis.series.map((pt) => Math.max(pt.ingresoTotal, pt.costoTotal, pt.costoFijo))
  ) * 1.1;

  const toX = (pct: number) => padLeft + (pct / maxPct) * plotW;
  const toY = (val: number) => padTop + plotH - (val / maxY) * plotH;

  const pePct = analysis.puntoEquilibrioCapacidadPct;
  const peVal = analysis.puntoEquilibrioMonetario;
  const hasVisiblePE =
    analysis.alcanzaEquilibrio &&
    pePct !== null &&
    peVal !== null &&
    pePct >= 0 &&
    pePct <= maxPct;

  const peX = hasVisiblePE && pePct !== null ? toX(pePct) : padLeft + plotW * 0.45;
  const peY = hasVisiblePE && peVal !== null ? toY(peVal) : toY(analysis.costoFijo);

  const ingresoEndVal = analysis.ingresosTotales * (maxPct / 100);
  const costoTotalEndVal =
    analysis.costoFijo + analysis.costoVariableDirecto * (maxPct / 100);

  const hoverRatio = hoverPct !== null ? hoverPct / 100 : null;
  const hoverIngreso = hoverRatio !== null ? analysis.ingresosTotales * hoverRatio : 0;
  const hoverCosto =
    hoverRatio !== null
      ? analysis.costoFijo + analysis.costoVariableDirecto * hoverRatio
      : 0;

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto select-none"
        onMouseLeave={() => setHoverPct(null)}
        onMouseMove={(e) => {
          if (compact) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = ((e.clientX - rect.left) / rect.width) * width;
          const clamped = Math.max(padLeft, Math.min(padLeft + plotW, relX));
          const pct = Math.round(((clamped - padLeft) / plotW) * maxPct);
          setHoverPct(pct);
        }}
      >
        {/* Fondo Zonas Pérdidas y Utilidades (siguiendo esquema de ejemplo) */}
        {hasVisiblePE && (
          <>
            <polygon
              points={`${padLeft},${toY(analysis.costoFijo)} ${peX},${peY} ${padLeft},${toY(0)}`}
              fill="#f14634"
              fillOpacity="0.10"
            />
            <polygon
              points={`${peX},${peY} ${padLeft + plotW},${toY(ingresoEndVal)} ${padLeft + plotW},${toY(costoTotalEndVal)}`}
              fill="#6ea6f3"
              fillOpacity="0.16"
            />
          </>
        )}

        {/* Grilla horizontal */}
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const val = maxY * f;
          const y = toY(val);
          return (
            <g key={f}>
              <line
                x1={padLeft}
                y1={y}
                x2={padLeft + plotW}
                y2={y}
                stroke="#e2e8f0"
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fontSize="10.5"
                fill="#4d4d4d"
                fontFamily="IBM Plex Mono, monospace"
              >
                {formatCompactCOP(val)}
              </text>
            </g>
          );
        })}

        {/* Ejes */}
        <line
          x1={padLeft}
          y1={padTop}
          x2={padLeft}
          y2={padTop + plotH}
          stroke="#003b70"
          strokeWidth="1.8"
        />
        <line
          x1={padLeft}
          y1={padTop + plotH}
          x2={padLeft + plotW}
          y2={padTop + plotH}
          stroke="#003b70"
          strokeWidth="1.8"
        />

        {/* Línea 100% Capacidad Actual */}
        <line
          x1={toX(100)}
          y1={padTop}
          x2={toX(100)}
          y2={padTop + plotH}
          stroke="#cbd5e1"
          strokeDasharray="4 4"
          strokeWidth="1.2"
        />
        <text
          x={toX(100)}
          y={padTop + 12}
          textAnchor="middle"
          fontSize="10"
          fontWeight="700"
          fill="#4d4d4d"
        >
          100% Operación Actual
        </text>

        {/* Ticks eje X */}
        {[0, 25, 50, 75, 100, 125, 150, 175, 200]
          .filter((p) => p <= maxPct)
          .map((pct) => (
            <text
              key={pct}
              x={toX(pct)}
              y={padTop + plotH + 18}
              textAnchor="middle"
              fontSize="10.5"
              fill="#4d4d4d"
              fontFamily="IBM Plex Mono, monospace"
            >
              {pct}%
            </text>
          ))}

        {/* Etiquetas de ejes */}
        <text
          x={padLeft + plotW / 2}
          y={height - 10}
          textAnchor="middle"
          fontSize="11"
          fontWeight="700"
          fill="#003b70"
        >
          UNIDADES A PRODUCIR Y VENDER (% CAPACIDAD PRESUPUESTAL)
        </text>
        <text
          x={16}
          y={padTop + plotH / 2}
          textAnchor="middle"
          fontSize="11"
          fontWeight="700"
          fill="#003b70"
          transform={`rotate(-90, 16, ${padTop + plotH / 2})`}
        >
          UNIDADES MONETARIAS (COP)
        </text>

        {/* Línea COSTO FIJO */}
        <line
          x1={padLeft}
          y1={toY(analysis.costoFijo)}
          x2={padLeft + plotW}
          y2={toY(analysis.costoFijo)}
          stroke="#4d4d4d"
          strokeWidth="2"
          strokeDasharray="6 4"
        />
        <text
          x={padLeft + plotW - 6}
          y={toY(analysis.costoFijo) - 6}
          textAnchor="end"
          fontSize="10.5"
          fontWeight="700"
          fill="#4d4d4d"
        >
          COSTO FIJO
        </text>

        {/* Línea COSTO TOTAL */}
        <line
          x1={padLeft}
          y1={toY(analysis.costoFijo)}
          x2={padLeft + plotW}
          y2={toY(costoTotalEndVal)}
          stroke="#e1753a"
          strokeWidth="2.8"
        />
        <text
          x={padLeft + plotW - 6}
          y={Math.max(padTop + 14, toY(costoTotalEndVal) + 14)}
          textAnchor="end"
          fontSize="10.5"
          fontWeight="700"
          fill="#e1753a"
        >
          COSTO TOTAL
        </text>

        {/* Línea INGRESO TOTAL */}
        <line
          x1={padLeft}
          y1={toY(0)}
          x2={padLeft + plotW}
          y2={toY(ingresoEndVal)}
          stroke="#003b70"
          strokeWidth="3"
        />
        <text
          x={padLeft + plotW - 6}
          y={Math.max(padTop + 14, toY(ingresoEndVal) - 8)}
          textAnchor="end"
          fontSize="10.5"
          fontWeight="700"
          fill="#003b70"
        >
          INGRESO TOTAL
        </text>

        {/* Etiquetas ZONA DE PÉRDIDAS y ZONA DE UTILIDADES */}
        {hasVisiblePE && !compact && (
          <>
            <text
              x={(padLeft + peX) / 2}
              y={toY(analysis.costoFijo * 0.45)}
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              fill="#f14634"
            >
              ZONA DE PÉRDIDAS
            </text>
            <text
              x={(peX + padLeft + plotW) / 2}
              y={Math.max(padTop + 26, (peY + toY((ingresoEndVal + costoTotalEndVal) / 2)) / 2)}
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              fill="#003b70"
            >
              ZONA DE UTILIDADES
            </text>
          </>
        )}

        {/* Marcador PUNTO DE EQUILIBRIO */}
        {hasVisiblePE && pePct !== null && peVal !== null && (
          <g>
            <line
              x1={peX}
              y1={peY}
              x2={peX}
              y2={padTop + plotH}
              stroke="#003b70"
              strokeDasharray="3 3"
              strokeWidth="1.2"
            />
            <line
              x1={padLeft}
              y1={peY}
              x2={peX}
              y2={peY}
              stroke="#003b70"
              strokeDasharray="3 3"
              strokeWidth="1.2"
            />
            <circle
              cx={peX}
              cy={peY}
              r="14"
              fill="none"
              stroke="#003b70"
              strokeWidth="1.8"
              strokeDasharray="3 2"
            />
            <circle cx={peX} cy={peY} r="5.5" fill="#e1753a" stroke="#ffffff" strokeWidth="1.5" />

            <rect
              x={Math.min(padLeft + plotW - 190, Math.max(padLeft + 10, peX - 85))}
              y={Math.max(padTop + 4, peY - 50)}
              width="180"
              height="34"
              rx="4"
              fill="#003b70"
            />
            <text
              x={Math.min(padLeft + plotW - 190, Math.max(padLeft + 10, peX - 85)) + 90}
              y={Math.max(padTop + 4, peY - 50) + 14}
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="#fbb847"
            >
              PUNTO DE EQUILIBRIO ({pePct.toFixed(1)}%)
            </text>
            <text
              x={Math.min(padLeft + plotW - 190, Math.max(padLeft + 10, peX - 85)) + 90}
              y={Math.max(padTop + 4, peY - 50) + 27}
              textAnchor="middle"
              fontSize="10.5"
              fontWeight="600"
              fill="#ffffff"
              fontFamily="IBM Plex Mono, monospace"
            >
              {formatCOP(peVal)}
            </text>
          </g>
        )}

        {/* Scrubber interactivo */}
        {hoverPct !== null && !compact && (
          <g>
            <line
              x1={toX(hoverPct)}
              y1={padTop}
              x2={toX(hoverPct)}
              y2={padTop + plotH}
              stroke="#6ea6f3"
              strokeWidth="1.5"
            />
            <circle cx={toX(hoverPct)} cy={toY(hoverIngreso)} r="4" fill="#003b70" />
            <circle cx={toX(hoverPct)} cy={toY(hoverCosto)} r="4" fill="#e1753a" />
          </g>
        )}
      </svg>

      {hoverPct !== null && !compact && (
        <div className="mt-2 px-3 py-2 rounded border border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-4 text-xs">
          <span className="font-bold text-[#003b70]">Simulación al {hoverPct}% de operación:</span>
          <span className="font-mono-num">
            Ingreso: <strong className="text-[#003b70]">{formatCOP(hoverIngreso)}</strong>
          </span>
          <span className="font-mono-num">
            Costo Total: <strong className="text-[#e1753a]">{formatCOP(hoverCosto)}</strong>
          </span>
          <span className="font-mono-num">
            Utilidad Operacional:{' '}
            <strong className={hoverIngreso - hoverCosto >= 0 ? 'text-emerald-700' : 'text-[#f14634]'}>
              {formatCOP(hoverIngreso - hoverCosto)}
            </strong>
          </span>
        </div>
      )}
    </div>
  );
};

export const BreakEvenView: React.FC<BreakEvenViewProps> = ({
  allStatements,
  initialSelectedCode,
}) => {
  const programStatements = useMemo(
    () => allStatements.filter((s) => s.project.category === 'PROGRAMA_ACADEMICO'),
    [allStatements]
  );

  const [viewMode, setViewMode] = useState<'INDIVIDUAL' | 'TODOS'>('INDIVIDUAL');
  const [selectedCode, setSelectedCode] = useState<string>(
    initialSelectedCode && programStatements.some((s) => s.project.code === initialSelectedCode)
      ? initialSelectedCode
      : programStatements[0]?.project.code || ''
  );

  const analyses = useMemo(
    () => programStatements.map((s) => computeBreakEvenAnalysis(s)),
    [programStatements]
  );

  const activeAnalysis =
    analyses.find((a) => a.project.code === selectedCode) || analyses[0];

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#e1753a]">
            Análisis Costo · Volumen · Utilidad Operacional
          </p>
          <h1 className="font-display text-2xl font-bold text-[#003b70] uppercase tracking-tight">
            Punto de Equilibrio por Programa Académico
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode('INDIVIDUAL')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
              viewMode === 'INDIVIDUAL'
                ? 'bg-[#003b70] text-white'
                : 'bg-slate-100 text-[#4d4d4d] hover:bg-slate-200'
            }`}
          >
            Gráfica Detallada
          </button>
          <button
            type="button"
            onClick={() => setViewMode('TODOS')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
              viewMode === 'TODOS'
                ? 'bg-[#003b70] text-white'
                : 'bg-slate-100 text-[#4d4d4d] hover:bg-slate-200'
            }`}
          >
            Todos los Programas ({analyses.length})
          </button>
        </div>
      </div>

      {viewMode === 'INDIVIDUAL' && activeAnalysis && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#4d4d4d] mb-1">
                Seleccione el Programa Académico
              </label>
              <select
                value={activeAnalysis.project.code}
                onChange={(e) => setSelectedCode(e.target.value)}
                className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-md bg-white text-[#003b70] min-w-[300px]"
              >
                {analyses.map((a) => (
                  <option key={a.project.code} value={a.project.code}>
                    {a.project.displayName}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="border border-slate-200 rounded px-3 py-2 bg-slate-50">
                <div className="text-[#4d4d4d] font-medium">Ingreso Actual (100%)</div>
                <div className="font-mono-num font-bold text-[#003b70] mt-0.5">
                  {formatCompactCOP(activeAnalysis.ingresosTotales)}
                </div>
              </div>
              <div className="border border-slate-200 rounded px-3 py-2 bg-slate-50">
                <div className="text-[#4d4d4d] font-medium">Costo Fijo + Fondo 10%</div>
                <div className="font-mono-num font-bold text-[#003b70] mt-0.5">
                  {formatCompactCOP(activeAnalysis.costoFijo)}
                </div>
              </div>
              <div className="border border-slate-200 rounded px-3 py-2 bg-slate-50">
                <div className="text-[#4d4d4d] font-medium">Punto de Equilibrio</div>
                <div className="font-mono-num font-bold text-[#e1753a] mt-0.5">
                  {activeAnalysis.puntoEquilibrioMonetario !== null
                    ? `${formatCompactCOP(activeAnalysis.puntoEquilibrioMonetario)} (${activeAnalysis.puntoEquilibrioCapacidadPct?.toFixed(1)}%)`
                    : 'No alcanza equilibrio'}
                </div>
              </div>
              <div className="border border-slate-200 rounded px-3 py-2 bg-slate-50">
                <div className="text-[#4d4d4d] font-medium">Margen de Contribución</div>
                <div className="font-mono-num font-bold text-[#003b70] mt-0.5">
                  {activeAnalysis.margenContribucionPct.toFixed(1)}%
                </div>
              </div>
            </div>
          </div>

          <BreakEvenSvgChart analysis={activeAnalysis} />
        </div>
      )}

      {viewMode === 'TODOS' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {analyses.map((analysis) => (
            <div
              key={analysis.project.code}
              className="bg-white border border-slate-200 rounded-lg p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-2.5">
                <div>
                  <h3 className="text-sm font-bold text-[#003b70]">
                    {analysis.project.displayName}
                  </h3>
                  <div className="text-xs text-[#4d4d4d] mt-0.5 font-mono-num">
                    Equilibrio:{' '}
                    <strong className="text-[#e1753a]">
                      {analysis.puntoEquilibrioMonetario !== null
                        ? `${formatCompactCOP(analysis.puntoEquilibrioMonetario)} (${analysis.puntoEquilibrioCapacidadPct?.toFixed(1)}%)`
                        : 'No alcanza equilibrio'}
                    </strong>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCode(analysis.project.code);
                    setViewMode('INDIVIDUAL');
                  }}
                  className="text-xs font-semibold text-[#003b70] hover:text-[#e1753a] whitespace-nowrap"
                >
                  Ampliar
                </button>
              </div>
              <BreakEvenSvgChart analysis={analysis} compact />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
