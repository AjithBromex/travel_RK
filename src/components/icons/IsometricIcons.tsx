import React from 'react';

interface IsoIconProps {
  className?: string;
}

export function IsoBusIcon({ className = 'w-6 h-6' }: IsoIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="isoVehRoof" x1="10" y1="10" x2="34" y2="24" gradientUnits="userSpaceOnUse">
          <stop stopColor="#BFDBFE" />
          <stop offset="1" stopColor="#60A5FA" />
        </linearGradient>
        <linearGradient id="isoVehSide" x1="6" y1="18" x2="26" y2="38" gradientUnits="userSpaceOnUse">
          <stop stopColor="#2563EB" />
          <stop offset="1" stopColor="#1E3A8A" />
        </linearGradient>
        <linearGradient id="isoVehFront" x1="25" y1="22" x2="42" y2="36" gradientUnits="userSpaceOnUse">
          <stop stopColor="#60A5FA" />
          <stop offset="1" stopColor="#1D4ED8" />
        </linearGradient>
      </defs>
      {/* Ground shadow */}
      <ellipse cx="24" cy="40.5" rx="17" ry="4" fill="#0F172A" fillOpacity="0.32" />
      {/* Left side body (long van/SUV silhouette) */}
      <path d="M6 21L13 15L26 22L28 26L28 36L6 25V21Z" fill="url(#isoVehSide)" />
      {/* Roof */}
      <path d="M13 15L24 10L34 15L25 21L13 15Z" fill="url(#isoVehRoof)" />
      {/* Sloped front hood */}
      <path d="M25 21L34 15L39 21L28 27L25 21Z" fill="#93C5FD" />
      {/* Front grille & bumper face */}
      <path d="M28 27L39 21L41 24V31L28 38V27Z" fill="url(#isoVehFront)" />
      {/* Windshield */}
      <path d="M25.5 20.5L33.8 15.6L37.5 20.5L28 25.8L25.5 20.5Z" fill="#E0F2FE" />
      {/* Side windows */}
      <path d="M9.5 20.5L13.5 17.2L19 20V24.5L9.5 20.5Z" fill="#DBEAFE" fillOpacity="0.92" />
      <path d="M20 20.5L24.5 22.8L26.2 26.5L20 23.8V20.5Z" fill="#DBEAFE" fillOpacity="0.92" />
      {/* Grille */}
      <path d="M31.5 29.5L38 26V29L31.5 32.5V29.5Z" fill="#1E3A8A" />
      {/* Headlights */}
      <circle cx="30" cy="31" r="1.4" fill="#FDE047" />
      <circle cx="39.2" cy="26" r="1.4" fill="#FDE047" />
      {/* Wheels with rims */}
      <ellipse cx="11.5" cy="30" rx="3" ry="3.8" fill="#0F172A" />
      <ellipse cx="11.5" cy="30" rx="1.3" ry="1.8" fill="#94A3B8" />
      <ellipse cx="22.5" cy="35.5" rx="3" ry="3.8" fill="#0F172A" />
      <ellipse cx="22.5" cy="35.5" rx="1.3" ry="1.8" fill="#94A3B8" />
    </svg>
  );
}

export function IsoShieldIcon({ className = 'w-6 h-6' }: IsoIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="isoShieldL" x1="10" y1="8" x2="24" y2="42" gradientUnits="userSpaceOnUse">
          <stop stopColor="#34D399" />
          <stop offset="1" stopColor="#047857" />
        </linearGradient>
        <linearGradient id="isoShieldR" x1="24" y1="8" x2="38" y2="42" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6EE7B7" />
          <stop offset="1" stopColor="#059669" />
        </linearGradient>
      </defs>
      <ellipse cx="24" cy="43" rx="12" ry="3.2" fill="#0F172A" fillOpacity="0.28" />
      {/* 3D depth rim */}
      <path d="M24 6L39 12.5V24.5C39 33 32.5 39 24 42.5C15.5 39 9 33 9 24.5V12.5L24 6Z" fill="#064E3B" transform="translate(1.5, 2)" />
      {/* Left 3D facet */}
      <path d="M24 6L9 12.5V24.5C9 33 15.5 39 24 42.5V6Z" fill="url(#isoShieldL)" />
      {/* Right 3D facet */}
      <path d="M24 6L39 12.5V24.5C39 33 32.5 39 24 42.5V6Z" fill="url(#isoShieldR)" />
      {/* Highlight edge */}
      <path d="M24 7.5L10.5 13.4V24.2C10.5 31.8 16.3 37.3 24 40.6" stroke="#A7F3D0" strokeWidth="1.2" strokeOpacity="0.65" />
      {/* Checkmark */}
      <path d="M18 24.5L22.2 28.8L31 19.5" stroke="#ECFDF5" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IsoUsersIcon({ className = 'w-6 h-6' }: IsoIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="isoUserBase" x1="8" y1="28" x2="40" y2="42" gradientUnits="userSpaceOnUse">
          <stop stopColor="#C084FC" />
          <stop offset="1" stopColor="#6D28D9" />
        </linearGradient>
        <linearGradient id="isoUserHead1" x1="16" y1="10" x2="26" y2="22" gradientUnits="userSpaceOnUse">
          <stop stopColor="#E9D5FF" />
          <stop offset="1" stopColor="#9333EA" />
        </linearGradient>
        <linearGradient id="isoUserHead2" x1="26" y1="13" x2="36" y2="24" gradientUnits="userSpaceOnUse">
          <stop stopColor="#DDD6FE" />
          <stop offset="1" stopColor="#7C3AED" />
        </linearGradient>
      </defs>
      {/* Isometric pedestal */}
      <path d="M24 27L40 34L24 41L8 34L24 27Z" fill="url(#isoUserBase)" />
      <path d="M8 34L24 41V44L8 37V34Z" fill="#4C1D95" />
      <path d="M24 41L40 34V37L24 44V41Z" fill="#5B21B6" />
      {/* Back user */}
      <circle cx="30" cy="18" r="4.5" fill="url(#isoUserHead2)" />
      <path d="M23 30C23 26.5 26 24 30 24C34 24 37 26.5 37 30V32.5L30 35.5L23 32.5V30Z" fill="#7C3AED" />
      {/* Front user */}
      <circle cx="20" cy="15.5" r="5.5" fill="url(#isoUserHead1)" />
      <path d="M12 29.5C12 25.2 15.5 22.5 20 22.5C24.5 22.5 28 25.2 28 29.5V33L20 36.5L12 33V29.5Z" fill="#A855F7" />
      <path d="M20 22.5C24.5 22.5 28 25.2 28 29.5V33L20 36.5V22.5Z" fill="#9333EA" />
    </svg>
  );
}

export function IsoMapPinIcon({ className = 'w-6 h-6' }: IsoIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="isoMapPlane" x1="8" y1="28" x2="40" y2="42" gradientUnits="userSpaceOnUse">
          <stop stopColor="#7DD3FC" />
          <stop offset="1" stopColor="#0284C7" />
        </linearGradient>
        <linearGradient id="isoPinBody" x1="16" y1="6" x2="32" y2="30" gradientUnits="userSpaceOnUse">
          <stop stopColor="#38BDF8" />
          <stop offset="1" stopColor="#0369A1" />
        </linearGradient>
      </defs>
      {/* Isometric map tile */}
      <path d="M24 27L41 34.5L24 42L7 34.5L24 27Z" fill="url(#isoMapPlane)" />
      <path d="M7 34.5L24 42V44.5L7 37V34.5Z" fill="#075985" />
      <path d="M24 42L41 34.5V37L24 44.5V42Z" fill="#0369A1" />
      {/* Pin shadow */}
      <ellipse cx="24" cy="34.5" rx="5.5" ry="2.2" fill="#0C4A6E" fillOpacity="0.45" />
      {/* 3D pin */}
      <path d="M24 6C17.9 6 13 10.9 13 17C13 24.5 24 34 24 34C24 34 35 24.5 35 17C35 10.9 30.1 6 24 6Z" fill="url(#isoPinBody)" />
      <path d="M24 6C30.1 6 35 10.9 35 17C35 24.5 24 34 24 34V6Z" fill="#0284C7" fillOpacity="0.6" />
      <circle cx="24" cy="16.8" r="4.5" fill="#E0F2FE" />
    </svg>
  );
}

export function IsoKeyIcon({ className = 'w-6 h-6' }: IsoIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="isoKeyGold" x1="8" y1="8" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop stopColor="#93C5FD" />
          <stop offset="1" stopColor="#2563EB" />
        </linearGradient>
      </defs>
      <ellipse cx="24" cy="42" rx="14" ry="3.2" fill="#0F172A" fillOpacity="0.28" />
      {/* 3D key depth */}
      <path d="M18 11C13 11 9 15 9 20C9 25 13 29 18 29C20.3 29 22.4 28.1 24 26.7L36.5 35L40 31.5L36.5 28L39 25.5L35 22L26.8 22.3C26.9 21.5 27 20.8 27 20C27 15 23 11 18 11Z" fill="#1E3A8A" transform="translate(1.5, 2.5)" />
      {/* Key face */}
      <path d="M18 11C13 11 9 15 9 20C9 25 13 29 18 29C20.3 29 22.4 28.1 24 26.7L36.5 35L40 31.5L36.5 28L39 25.5L35 22L26.8 22.3C26.9 21.5 27 20.8 27 20C27 15 23 11 18 11Z" fill="url(#isoKeyGold)" />
      <circle cx="17.5" cy="19.5" r="3.5" fill="#EFF6FF" />
    </svg>
  );
}

export function IsoActivityIcon({ className = 'w-6 h-6' }: IsoIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <ellipse cx="24" cy="42" rx="15" ry="3.2" fill="#0F172A" fillOpacity="0.25" />
      {/* 3 isometric bars */}
      <path d="M10 26L16 23V37L10 40V26Z" fill="#059669" />
      <path d="M16 23L22 26V40L16 37V23Z" fill="#34D399" />
      <path d="M16 20L22 23L16 26L10 23L16 20Z" fill="#A7F3D0" />

      <path d="M18 18L24 15V37L18 40V18Z" fill="#047857" />
      <path d="M24 15L30 18V40L24 37V15Z" fill="#10B981" />
      <path d="M24 12L30 15L24 18L18 15L24 12Z" fill="#6EE7B7" />

      <path d="M26 11L32 8V37L26 40V11Z" fill="#065F46" />
      <path d="M32 8L38 11V40L32 37V8Z" fill="#34D399" />
      <path d="M32 5L38 8L32 11L26 8L32 5Z" fill="#A7F3D0" />
    </svg>
  );
}

export function IsoDatabaseIcon({ className = 'w-6 h-6' }: IsoIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <ellipse cx="24" cy="42" rx="14" ry="4" fill="#0F172A" fillOpacity="0.25" />
      {/* Bottom cylinder */}
      <path d="M10 30V36C10 39.3 16.3 42 24 42C31.7 42 38 39.3 38 36V30H10Z" fill="#3730A3" />
      <ellipse cx="24" cy="30" rx="14" ry="5" fill="#6366F1" />
      {/* Middle cylinder */}
      <path d="M10 21V27C10 30.3 16.3 33 24 33C31.7 33 38 30.3 38 27V21H10Z" fill="#4338CA" />
      <ellipse cx="24" cy="21" rx="14" ry="5" fill="#818CF8" />
      {/* Top cylinder */}
      <path d="M10 12V18C10 21.3 16.3 24 24 24C31.7 24 38 21.3 38 18V12H10Z" fill="#4F46E5" />
      <ellipse cx="24" cy="12" rx="14" ry="5" fill="#C7D2FE" />
    </svg>
  );
}

export function IsoServerIcon({ className = 'w-6 h-6' }: IsoIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <ellipse cx="24" cy="42" rx="15" ry="3.5" fill="#0F172A" fillOpacity="0.25" />
      <path d="M24 8L40 16V33L24 41L8 33V16L24 8Z" fill="#0284C7" />
      <path d="M24 8L40 16L24 24L8 16L24 8Z" fill="#7DD3FC" />
      <path d="M8 16L24 24V41L8 33V16Z" fill="#0369A1" />
      <path d="M24 24L40 16V33L24 41V24Z" fill="#0EA5E9" />
      {/* Server LEDs */}
      <circle cx="13" cy="24" r="1.4" fill="#34D399" />
      <circle cx="13" cy="30" r="1.4" fill="#38BDF8" />
      <path d="M28 27L36 23" stroke="#E0F2FE" strokeWidth="2" strokeLinecap="round" />
      <path d="M28 33L36 29" stroke="#E0F2FE" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function IsoWalletIcon({ className = 'w-6 h-6' }: IsoIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <ellipse cx="24" cy="42" rx="15" ry="3.5" fill="#0F172A" fillOpacity="0.2" />
      {/* Back card */}
      <path d="M12 14L30 7L39 14L21 21L12 14Z" fill="#34D399" />
      {/* Wallet body */}
      <path d="M8 18L24 26V40L8 32V18Z" fill="#1D4ED8" />
      <path d="M24 26L40 18V32L24 40V26Z" fill="#3B82F6" />
      <path d="M24 12L40 18L24 26L8 18L24 12Z" fill="#93C5FD" />
      {/* Clasp */}
      <path d="M28 26L38 21V27L28 32V26Z" fill="#1E3A8A" />
      <circle cx="31.5" cy="27" r="1.6" fill="#FDE047" />
    </svg>
  );
}

export function IsoReceiptIcon({ className = 'w-6 h-6' }: IsoIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <ellipse cx="24" cy="42" rx="13" ry="3.2" fill="#0F172A" fillOpacity="0.2" />
      <path d="M12 12L28 6L38 14V36L22 42L12 34V12Z" fill="#FB7185" />
      <path d="M12 12L22 20V42L12 34V12Z" fill="#E11D48" />
      <path d="M22 20L38 14V36L22 42V20Z" fill="#F43F5E" />
      <path d="M22 20L12 12L28 6L38 14L22 20Z" fill="#FECDD3" />
      <path d="M25 24L34 20.5" stroke="#FFF1F2" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M25 29.5L34 26" stroke="#FFF1F2" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function IsoBellIcon({ className = 'w-6 h-6' }: IsoIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <ellipse cx="24" cy="42" rx="13" ry="3.2" fill="#0F172A" fillOpacity="0.2" />
      <circle cx="24" cy="36" r="4" fill="#D97706" />
      <path d="M24 8C17.5 8 13 13 13 20V28L9 33H39L35 28V20C35 13 30.5 8 24 8Z" fill="#F59E0B" />
      <path d="M24 8C30.5 8 35 13 35 20V28L39 33H24V8Z" fill="#FBBF24" />
      <circle cx="24" cy="8" r="2.5" fill="#FDE68A" />
    </svg>
  );
}

export function IsoSettingsIcon({ className = 'w-6 h-6' }: IsoIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <ellipse cx="24" cy="42" rx="14" ry="3.5" fill="#0F172A" fillOpacity="0.2" />
      <path d="M24 8L39 16.5V31.5L24 40L9 31.5V16.5L24 8Z" fill="#475569" />
      <path d="M24 8L39 16.5L24 25L9 16.5L24 8Z" fill="#94A3B8" />
      <path d="M9 16.5L24 25V40L9 31.5V16.5Z" fill="#334155" />
      <path d="M24 25L39 16.5V31.5L24 40V25Z" fill="#64748B" />
      <ellipse cx="24" cy="16.5" rx="5.5" ry="3.2" fill="#E2E8F0" />
    </svg>
  );
}

export function IsoDashboardIcon({ className = 'w-6 h-6' }: IsoIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <ellipse cx="24" cy="42" rx="15" ry="3.5" fill="#0F172A" fillOpacity="0.2" />
      {/* 4 isometric cubes */}
      <path d="M24 7L32 11.5L24 16L16 11.5L24 7Z" fill="#93C5FD" />
      <path d="M16 11.5L24 16V24L16 19.5V11.5Z" fill="#2563EB" />
      <path d="M24 16L32 11.5V19.5L24 24V16Z" fill="#3B82F6" />

      <path d="M14 19L22 23.5L14 28L6 23.5L14 19Z" fill="#BFDBFE" />
      <path d="M6 23.5L14 28V36L6 31.5V23.5Z" fill="#1D4ED8" />
      <path d="M14 28L22 23.5V31.5L14 36V28Z" fill="#60A5FA" />

      <path d="M34 19L42 23.5L34 28L26 23.5L34 19Z" fill="#BFDBFE" />
      <path d="M26 23.5L34 28V36L26 31.5V23.5Z" fill="#1E40AF" />
      <path d="M34 28L42 23.5V31.5L34 36V28Z" fill="#3B82F6" />

      <path d="M24 25L32 29.5L24 34L16 29.5L24 25Z" fill="#93C5FD" />
      <path d="M16 29.5L24 34V41L16 36.5V29.5Z" fill="#1D4ED8" />
      <path d="M24 34L32 29.5V36.5L24 41V34Z" fill="#60A5FA" />
    </svg>
  );
}

export function IsoTrashIcon({ className = 'w-6 h-6' }: IsoIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <ellipse cx="24" cy="42" rx="13" ry="3.2" fill="#0F172A" fillOpacity="0.2" />
      <path d="M13 17H35L33 39H15L13 17Z" fill="#F43F5E" />
      <path d="M13 17H24V39H15L13 17Z" fill="#E11D48" />
      <path d="M11 13L24 9L37 13L24 17L11 13Z" fill="#FDA4AF" />
      <path d="M20 10V7H28V10" stroke="#9F1239" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function IsoMessageIcon({ className = 'w-6 h-6' }: IsoIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <ellipse cx="24" cy="42" rx="14" ry="3.2" fill="#0F172A" fillOpacity="0.2" />
      <path d="M24 9L40 17V31L24 39L15 34.5L9 38L11 32.5L8 31V17L24 9Z" fill="#10B981" />
      <path d="M24 9L40 17L24 25L8 17L24 9Z" fill="#6EE7B7" />
      <path d="M8 17L24 25V39L15 34.5L9 38L11 32.5L8 31V17Z" fill="#059669" />
      <circle cx="28" cy="27" r="1.5" fill="#ECFDF5" />
      <circle cx="32.5" cy="24.8" r="1.5" fill="#ECFDF5" />
      <circle cx="36.5" cy="22.8" r="1.5" fill="#ECFDF5" />
    </svg>
  );
}

export function IsoBookIcon({ className = 'w-6 h-6' }: IsoIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <ellipse cx="24" cy="42" rx="15" ry="3.2" fill="#0F172A" fillOpacity="0.2" />
      <path d="M24 9L40 16V34L24 41L8 34V16L24 9Z" fill="#0D9488" />
      <path d="M24 9L40 16L24 23L8 16L24 9Z" fill="#5EEAD4" />
      <path d="M8 16L24 23V41L8 34V16Z" fill="#0F766E" />
      <path d="M24 23L40 16V34L24 41V23Z" fill="#14B8A6" />
      <path d="M12 22L20 25.5" stroke="#CCFBF1" strokeWidth="2" strokeLinecap="round" />
      <path d="M12 27L20 30.5" stroke="#CCFBF1" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
