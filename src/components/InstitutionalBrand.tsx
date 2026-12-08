import React from 'react';

interface InstitutionalBrandProps {
  variant?: 'light' | 'dark';
  compact?: boolean;
}

/**
 * Emblema institucional Universidad de Caldas + Facultad de Inteligencia Artificial e Ingenierías.
 * Respeta la regla de precedencia: el escudo circular siempre va primero, sin alterar su geometría,
 * coloreado estrictamente con la paleta institucional (#003b70, #ffffff, #e1753a).
 */
export const InstitutionalBrand: React.FC<InstitutionalBrandProps> = ({
  variant = 'light',
  compact = false,
}) => {
  const isDark = variant === 'dark';
  const sealColor = isDark ? '#ffffff' : '#003b70';
  const titleColor = isDark ? '#ffffff' : '#003b70';
  const dividerColor = isDark ? 'rgba(255,255,255,0.28)' : '#cbd5e1';

  return (
    <div className="flex items-center gap-3 select-none">
      {/* 1. Logo original Universidad de Caldas (siempre primero) */}
      <svg
        viewBox="0 0 120 120"
        className={compact ? 'w-11 h-11 shrink-0' : 'w-14 h-14 shrink-0'}
        aria-label="Universidad de Caldas - Lumina Spargo"
      >
        <defs>
          <path id="ucTopArc" d="M 18,60 A 42,42 0 1,1 102,60" />
          <path id="ucBottomArc" d="M 16,64 A 44,44 0 0,0 104,64" />
        </defs>

        {/* Anillo exterior e interior */}
        <circle cx="60" cy="60" r="56" fill="none" stroke={sealColor} strokeWidth="2.5" />
        <circle cx="60" cy="60" r="35" fill="none" stroke={sealColor} strokeWidth="1.8" />

        {/* Texto circular superior e inferior */}
        <text
          fill={sealColor}
          fontSize="8.6"
          fontWeight="700"
          letterSpacing="1.2"
          fontFamily="Barlow Condensed, Plus Jakarta Sans, sans-serif"
        >
          <textPath href="#ucTopArc" startOffset="50%" textAnchor="middle">
            UNIVERSIDAD DE CALDAS
          </textPath>
        </text>
        <text
          fill={sealColor}
          fontSize="7.4"
          fontWeight="700"
          letterSpacing="1.1"
          fontFamily="Barlow Condensed, Plus Jakarta Sans, sans-serif"
        >
          <textPath href="#ucBottomArc" startOffset="50%" textAnchor="middle">
            LUMINA SPARGO ®
          </textPath>
        </text>

        {/* Sol central con rayos alternos fiel al escudo */}
        <g transform="translate(60,60)">
          {Array.from({ length: 16 }).map((_, idx) => {
            const angle = idx * 22.5;
            const isPrimary = idx % 2 === 0;
            return (
              <polygon
                key={idx}
                points={isPrimary ? '0,-31 2.4,-14 -2.4,-14' : '0,-25 1.8,-14 -1.8,-14'}
                fill={sealColor}
                transform={`rotate(${angle})`}
              />
            );
          })}
          <circle cx="0" cy="0" r="12.5" fill={sealColor} />
          <circle
            cx="0"
            cy="0"
            r="9.2"
            fill="none"
            stroke={isDark ? '#003b70' : '#ffffff'}
            strokeWidth="1.5"
          />
        </g>
      </svg>

      {/* Separador vertical institucional */}
      <div
        className={compact ? 'h-9 w-px shrink-0' : 'h-11 w-px shrink-0'}
        style={{ backgroundColor: dividerColor }}
      />

      {/* 2. Co-branding Facultad de Inteligencia Artificial e Ingenierías */}
      <div className="flex flex-col items-start leading-none">
        <span
          className="inline-block px-1.5 py-0.5 text-[10px] font-bold tracking-[0.09em] text-white uppercase"
          style={{ backgroundColor: '#e1753a' }}
        >
          FACULTAD DE
        </span>
        <span
          className={`font-display font-bold uppercase tracking-tight mt-1 ${
            compact ? 'text-[14px] leading-[1.05]' : 'text-[17px] leading-[1.05]'
          }`}
          style={{ color: titleColor }}
        >
          INTELIGENCIA ARTIFICIAL
          <br />E INGENIERÍAS
        </span>
      </div>
    </div>
  );
};
