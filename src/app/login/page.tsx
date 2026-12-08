"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";

import {
  User,
  Lock,
  Eye,
  EyeOff,
  ChevronRight,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  Bus,
  Shield,
  Users,
  MapPin,
  UserPlus,
} from "lucide-react";
import { useAuth } from "@/lib/firebase/AuthContext";
import { getFriendlyAuthErrorMessage } from "@/lib/firebase/auth";
import {
  IsoBusIcon,
  IsoShieldIcon,
  IsoUsersIcon,
  IsoMapPinIcon,
} from "@/components/icons/IsometricIcons";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { signIn, signUp, signOut, user } = useAuth();

  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const urlError = searchParams.get("error");
  const isSwitch = searchParams.get("switch") === "true";
  const initialError =
    urlError === "Unauthorized"
      ? "You are not authorized to view that page. Please log in with an authorized account."
      : urlError
      ? "Authentication failed. Please log in."
      : "";

  const [userId, setUserId] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState(initialError);
  const [successMessage, setSuccessMessage] = useState("");
  const [isRegisterMode, setIsRegisterMode] = useState(false);

  const callbackUrl = searchParams.get("callbackUrl") || "/travel/trips";
  const resolvedDestination =
    callbackUrl.startsWith("/travel/") &&
    !callbackUrl.startsWith("//") &&
    !callbackUrl.includes("\\") &&
    !callbackUrl.includes("://") &&
    !callbackUrl.startsWith("/travel/cashbook") &&
    !callbackUrl.startsWith("/travel/reports")
      ? callbackUrl
      : "/travel/trips";

  useEffect(() => {
    if (isSwitch) {
      signOut().catch(() => {});
      return;
    }

    // Auto-redirect if already authenticated and not currently processing a form submission
    if (user && !loading) {
      window.location.replace(resolvedDestination);
    }
  }, [user, loading, resolvedDestination, isSwitch, signOut]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUsername = userId.trim().replace(/@gmail\.com$/i, "").replace(/@.*$/, "").trim().toUpperCase();
    if (!cleanUsername) {
      setError("Please enter your username.");
      return;
    }
    if (!password) {
      setError("Please enter your password.");
      return;
    }

    setLoading(true);
    setError("");
    setSuccessMessage("");

    try {
      if (typeof window !== "undefined") {
        localStorage.setItem("rk_login_username", cleanUsername);
      }
      await signIn(cleanUsername, password);
      window.location.replace(resolvedDestination);
    } catch (err: unknown) {
      console.error("Login error:", err);
      setError(getFriendlyAuthErrorMessage(err));
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUsername = userId.trim().replace(/@gmail\.com$/i, "").replace(/@.*$/, "").trim().toUpperCase();
    if (!cleanUsername) {
      setError("Please enter a username.");
      return;
    }
    setLoading(true);
    setError("");
    setSuccessMessage("");

    try {
      if (typeof window !== "undefined") {
        localStorage.setItem("rk_login_username", cleanUsername);
      }
      const email = `${cleanUsername.toLowerCase()}@gmail.com`;
      const name = displayName.trim() || cleanUsername;

      await signUp(email, password, name, "staff", cleanUsername);

      window.location.replace(resolvedDestination);
    } catch (err: unknown) {
      console.error("Registration error:", err);
      setError(getFriendlyAuthErrorMessage(err));
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-[100dvh] lg:h-screen lg:max-h-screen w-full flex items-center justify-center overflow-x-hidden lg:overflow-hidden selection:bg-blue-600/30 selection:text-white font-sans">
      {/* ─── 1. Cinematic Alpine Mountain Highway Background with Force Traveller ─── */}
      <div
        className="fixed inset-0 z-0 pointer-events-none bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: "url('/images/login-scenic-bg.jpg')" }}
      >
        <Image
          src="/images/login-scenic-bg.jpg"
          alt="RK Travel Alpine Highway with Force Traveller"
          fill
          priority
          unoptimized
          className="object-cover object-center scale-[1.01]"
        />
        {/* Directional gradient overlay for maximum readability on the left */}
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/80 via-slate-950/40 to-slate-950/20 lg:from-slate-950/75 lg:via-slate-950/30 lg:to-transparent" />
      </div>

      {/* ─── 2. Responsive Canvas (Desktop Split & Mobile Stack) ─── */}
      <div className="relative z-10 w-full max-w-[1440px] min-h-[100dvh] lg:h-full lg:max-h-screen mx-auto px-4 py-4 sm:px-6 sm:py-5 lg:px-10 lg:py-6 xl:px-14 xl:py-8 2xl:px-16 2xl:py-10 flex flex-col justify-center">
        {/* Mobile Header Bar (Boxless & Highlighted) */}
        <div className="lg:hidden flex items-center justify-center pb-2 shrink-0">
          <div className="flex items-center gap-3">
            <div className="relative w-10 h-10 shrink-0 flex items-center justify-center">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full bg-sky-400/40 blur-lg scale-125"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-1 rounded-full bg-white/20 blur-sm"
              />
              <Image
                src="/images/rk-logo.png"
                alt="RK Logo"
                fill
                className="relative object-contain drop-shadow-[0_0_14px_rgba(96,165,250,0.85)]"
              />
            </div>
            <div>
              <p className="text-sm font-black text-white tracking-wider uppercase [text-shadow:_0_2px_10px_rgba(2,6,23,0.95)]">
                RK TRAVEL HUB
              </p>
              <p className="text-[9px] font-bold text-sky-200 tracking-[0.22em] uppercase [text-shadow:_0_1px_6px_rgba(2,6,23,0.95)]">
                TRAVEL BEYOND BORDERS
              </p>
            </div>
          </div>
        </div>

        {/* Mobile Hero Attraction */}
        <div className="lg:hidden relative text-center py-2 px-2 mb-2">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-4 -inset-y-1 rounded-full bg-slate-950/60 blur-2xl"
          />
          <div className="relative space-y-1">
            <h2 className="text-[32px] sm:text-[40px] font-black italic tracking-tight leading-[1.02] text-white [text-shadow:_0_4px_20px_rgba(2,6,23,0.95)]">
              Safe Journeys
              <span className="block">Stronger</span>
              <span className="block pr-2 bg-gradient-to-r from-sky-300 via-blue-400 to-indigo-300 bg-clip-text text-transparent drop-shadow-[0_0_20px_rgba(96,165,250,0.6)]">
                Connections
              </span>
            </h2>
            <div className="flex items-center justify-center gap-2 pt-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400 shadow-[0_0_8px_#38BDF8]" />
              <p className="text-[10px] sm:text-[11px] font-extrabold tracking-[0.22em] text-white uppercase [text-shadow:_0_2px_8px_rgba(2,6,23,0.95)]">
                COMFORT <span className="text-sky-400 mx-1">|</span> SAFETY{" "}
                <span className="text-sky-400 mx-1">|</span> RELIABILITY
              </p>
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400 shadow-[0_0_8px_#38BDF8]" />
            </div>
          </div>
        </div>

        {/* Center Grid */}
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 xl:gap-12 items-center my-auto">
          {/* ══════════════ LEFT COLUMN: BRANDING & SHOWCASE (DESKTOP) ══════════════ */}
          <div className="hidden lg:flex lg:col-span-7 flex-col justify-between gap-7 xl:gap-9 2xl:gap-11 pr-2 xl:pr-6">
            {/* Top Left: Highlighted Boxless 3D Emblem & Wordmark */}
            <div className="flex items-center gap-4 xl:gap-5">
              <div className="relative w-14 h-14 xl:w-16 xl:h-16 2xl:w-[72px] 2xl:h-[72px] shrink-0 flex items-center justify-center group">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-full bg-sky-400/40 blur-xl scale-125 group-hover:bg-sky-300/60 group-hover:scale-150 transition-all duration-300"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-1.5 rounded-full bg-white/25 blur-md"
                />
                <Image
                  src="/images/rk-logo.png"
                  alt="RK Monogram"
                  fill
                  priority
                  className="relative object-contain drop-shadow-[0_0_20px_rgba(96,165,250,0.85)] group-hover:scale-105 transition-transform duration-300"
                />
              </div>

              <div>
                <h1 className="text-xl xl:text-2xl 2xl:text-[26px] font-black tracking-wider text-white uppercase [text-shadow:_0_2px_14px_rgba(2,6,23,0.95)] drop-shadow-[0_0_14px_rgba(96,165,250,0.45)]">
                  RK TRAVEL HUB
                </h1>
                <p className="text-[10px] xl:text-[11px] font-bold tracking-[0.28em] text-sky-200 uppercase [text-shadow:_0_2px_10px_rgba(2,6,23,0.95)] mt-0.5">
                  TRAVEL BEYOND BORDERS
                </p>
              </div>
            </div>

            {/* Middle: Main Attraction — Hero Headline & Slogan */}
            <div className="relative py-1 xl:py-2">
              {/* Ambient Cinematic Spotlight Behind Hero Text */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-x-8 -inset-y-4 rounded-full bg-slate-950/60 blur-3xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-8 top-1/2 -translate-y-1/2 w-72 h-44 rounded-full bg-blue-500/20 blur-3xl"
              />

              <div className="relative pl-5 xl:pl-6 border-l-[3px] border-sky-400/90 space-y-4 xl:space-y-5">
                <div className="space-y-0.5 xl:space-y-1">
                  <h2 className="lg:text-[54px] xl:text-[66px] 2xl:text-[78px] font-black italic text-white tracking-[-0.025em] [text-shadow:_0_6px_28px_rgba(2,6,23,0.92),_0_2px_8px_rgba(2,6,23,1)] leading-[0.98]">
                    Safe Journeys
                  </h2>
                  <h2 className="lg:text-[54px] xl:text-[66px] 2xl:text-[78px] font-black italic text-white tracking-[-0.025em] [text-shadow:_0_6px_28px_rgba(2,6,23,0.92),_0_2px_8px_rgba(2,6,23,1)] leading-[0.98]">
                    Stronger
                  </h2>
                  <h2 className="lg:text-[56px] xl:text-[68px] 2xl:text-[82px] pr-3 font-black italic tracking-[-0.025em] leading-[1.02] bg-gradient-to-r from-sky-300 via-blue-400 to-indigo-300 bg-clip-text text-transparent drop-shadow-[0_0_28px_rgba(96,165,250,0.65)]">
                    Connections
                  </h2>
                </div>

                {/* Highlighted Tagline Divider */}
                <div className="flex items-center gap-3.5 pt-1">
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-sky-400 shadow-[0_0_12px_#38BDF8] ring-4 ring-sky-400/20" />
                    <span className="w-10 xl:w-14 h-[2px] bg-gradient-to-r from-sky-400 to-blue-500/20 rounded-full" />
                  </div>
                  <p className="text-xs xl:text-sm font-extrabold tracking-[0.28em] text-white uppercase [text-shadow:_0_2px_10px_rgba(2,6,23,0.98)]">
                    COMFORT <span className="text-sky-400 mx-1.5">|</span> SAFETY{" "}
                    <span className="text-sky-400 mx-1.5">|</span> RELIABILITY
                  </p>
                </div>
              </div>
            </div>

            {/* Bottom: 4 Key Value Features (Clean Floating 3D Icons + Seamless Contrast Scrim) */}
            <div className="relative pt-1 xl:pt-2">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-x-6 -inset-y-3 rounded-full bg-slate-950/65 blur-2xl"
              />
              <div className="relative grid grid-cols-2 xl:grid-cols-4 gap-5 xl:gap-6">
                <div className="flex items-center gap-3 group">
                  <div className="relative flex items-center justify-center shrink-0">
                    <span className="absolute inset-0 rounded-full bg-blue-500/45 blur-xl scale-125 group-hover:bg-blue-400/65 group-hover:scale-150 transition-all duration-300 pointer-events-none" />
                    <IsoBusIcon className="relative w-10 h-10 xl:w-12 xl:h-12 drop-shadow-[0_0_16px_rgba(96,165,250,0.85)] group-hover:scale-110 transition-transform duration-300" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs xl:text-sm font-extrabold text-white tracking-tight [text-shadow:_0_2px_10px_rgba(2,6,23,0.98),_0_1px_3px_rgba(2,6,23,1)] drop-shadow-[0_0_10px_rgba(96,165,250,0.55)] truncate">
                      Modern Fleet
                    </p>
                    <p className="text-[11px] xl:text-xs font-semibold text-blue-100 [text-shadow:_0_2px_8px_rgba(2,6,23,0.98),_0_1px_2px_rgba(2,6,23,1)] truncate">
                      Well maintained
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 group">
                  <div className="relative flex items-center justify-center shrink-0">
                    <span className="absolute inset-0 rounded-full bg-emerald-500/45 blur-xl scale-125 group-hover:bg-emerald-400/65 group-hover:scale-150 transition-all duration-300 pointer-events-none" />
                    <IsoShieldIcon className="relative w-10 h-10 xl:w-12 xl:h-12 drop-shadow-[0_0_16px_rgba(52,211,153,0.85)] group-hover:scale-110 transition-transform duration-300" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs xl:text-sm font-extrabold text-white tracking-tight [text-shadow:_0_2px_10px_rgba(2,6,23,0.98),_0_1px_3px_rgba(2,6,23,1)] drop-shadow-[0_0_10px_rgba(52,211,153,0.55)] truncate">
                      Safe Travel
                    </p>
                    <p className="text-[11px] xl:text-xs font-semibold text-emerald-100 [text-shadow:_0_2px_8px_rgba(2,6,23,0.98),_0_1px_2px_rgba(2,6,23,1)] truncate">
                      Safety priority
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 group">
                  <div className="relative flex items-center justify-center shrink-0">
                    <span className="absolute inset-0 rounded-full bg-purple-500/45 blur-xl scale-125 group-hover:bg-purple-400/65 group-hover:scale-150 transition-all duration-300 pointer-events-none" />
                    <IsoUsersIcon className="relative w-10 h-10 xl:w-12 xl:h-12 drop-shadow-[0_0_16px_rgba(192,132,252,0.85)] group-hover:scale-110 transition-transform duration-300" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs xl:text-sm font-extrabold text-white tracking-tight [text-shadow:_0_2px_10px_rgba(2,6,23,0.98),_0_1px_3px_rgba(2,6,23,1)] drop-shadow-[0_0_10px_rgba(192,132,252,0.55)] truncate">
                      Reliable Service
                    </p>
                    <p className="text-[11px] xl:text-xs font-semibold text-purple-100 [text-shadow:_0_2px_8px_rgba(2,6,23,0.98),_0_1px_2px_rgba(2,6,23,1)] truncate">
                      Trusted by many
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 group">
                  <div className="relative flex items-center justify-center shrink-0">
                    <span className="absolute inset-0 rounded-full bg-sky-400/45 blur-xl scale-125 group-hover:bg-sky-300/65 group-hover:scale-150 transition-all duration-300 pointer-events-none" />
                    <IsoMapPinIcon className="relative w-10 h-10 xl:w-12 xl:h-12 drop-shadow-[0_0_16px_rgba(56,189,248,0.85)] group-hover:scale-110 transition-transform duration-300" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs xl:text-sm font-extrabold text-white tracking-tight [text-shadow:_0_2px_10px_rgba(2,6,23,0.98),_0_1px_3px_rgba(2,6,23,1)] drop-shadow-[0_0_10px_rgba(56,189,248,0.55)] truncate">
                      Pan India
                    </p>
                    <p className="text-[11px] xl:text-xs font-semibold text-sky-100 [text-shadow:_0_2px_8px_rgba(2,6,23,0.98),_0_1px_2px_rgba(2,6,23,1)] truncate">
                      Beyond borders
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ══════════════ RIGHT COLUMN: TRANSLUCENT FROSTED GLASS LOGIN CARD ══════════════ */}
          <div className="lg:col-span-5 flex justify-center lg:justify-end">
            <div className="w-full max-w-[390px] lg:max-w-[400px] xl:max-w-[430px] bg-white/85 sm:bg-white/90 backdrop-blur-2xl p-4 sm:p-6 lg:p-5 xl:p-7 2xl:p-8 rounded-[24px] sm:rounded-[30px] xl:rounded-[36px] border border-white/90 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.4)] relative overflow-hidden transition-all">
              {/* Card Header with User's Official RK Logo */}
              <div className="mb-3 lg:mb-3 xl:mb-4 text-center">
                <div className="relative w-12 h-12 xl:w-14 xl:h-14 mx-auto mb-2 flex items-center justify-center">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-full bg-blue-400/20 blur-md scale-110"
                  />
                  <Image
                    src="/images/rk-logo.png"
                    alt="RK Travel Hub Logo"
                    fill
                    priority
                    className="relative object-contain drop-shadow-[0_4px_12px_rgba(37,99,235,0.25)]"
                  />
                </div>

                <p className="text-[11px] font-bold tracking-widest text-slate-900 uppercase">
                  RK TRAVEL HUB
                </p>
                <p className="text-[8.5px] font-bold tracking-[0.2em] text-slate-500 uppercase mt-0.5">
                  TRAVEL BEYOND BORDERS
                </p>

                <h2 className="text-xl sm:text-[22px] xl:text-[24px] font-black tracking-tight text-slate-900 mt-1.5 lg:mt-2">
                  {isRegisterMode ? "Create Account" : "Travel Portal"}
                </h2>
                <p className="text-[11px] xl:text-xs text-slate-500 mt-0.5 max-w-xs mx-auto leading-snug">
                  {isRegisterMode
                    ? "Create a staff account for RK Travel Hub"
                    : "Enter your credentials to access the management portal"}
                </p>
              </div>

              {/* Feedback Alerts */}
              {successMessage && (
                <div className="p-2.5 mb-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2 text-xs font-semibold text-emerald-800 animate-in fade-in duration-200">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <p className="leading-tight">{successMessage}</p>
                </div>
              )}

              {error && (
                <div className="p-2.5 mb-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs font-semibold text-rose-800 animate-in fade-in duration-200">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <p className="leading-tight">{error}</p>
                </div>
              )}

              {isRegisterMode ? (
                /* Register Form */
                <form onSubmit={handleRegister} className="space-y-2.5">
                  <div>
                    <label className="block text-[11px] xl:text-xs font-bold text-slate-700 mb-1">
                      Full Name
                    </label>
                    <div className="relative group">
                      <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 group-focus-within:text-blue-600 transition-colors" />
                      <input
                        type="text"
                        required
                        placeholder="John Doe"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        className="w-full h-9.5 lg:h-9.5 xl:h-10 pl-10 pr-3.5 bg-[#EEF4FB] hover:bg-[#E5EEF8] border border-slate-200/80 rounded-xl text-xs sm:text-sm font-semibold text-slate-900 placeholder:text-slate-400 outline-none focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/15 transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] xl:text-xs font-bold text-slate-700 mb-1">
                      Username
                    </label>
                    <div className="relative group">
                      <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 group-focus-within:text-blue-600 transition-colors" />
                      <input
                        type="text"
                        required
                        placeholder="Enter username"
                        value={userId}
                        onChange={(e) => {
                          const val = e.target.value.replace(/@gmail\.com$/i, "").replace(/@.*$/, "").toUpperCase();
                          setUserId(val);
                        }}
                        className="w-full h-9.5 lg:h-9.5 xl:h-10 pl-10 pr-24 bg-[#EEF4FB] hover:bg-[#E5EEF8] border border-slate-200/80 rounded-xl text-xs sm:text-sm font-semibold text-slate-900 placeholder:text-slate-400 outline-none focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/15 uppercase transition-all"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-slate-400 pointer-events-none select-none">
                        @gmail.com
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] xl:text-xs font-bold text-slate-700 mb-1">
                      Password
                    </label>
                    <div className="relative group">
                      <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 group-focus-within:text-blue-600 transition-colors" />
                      <input
                        type={showPassword ? "text" : "password"}
                        required
                        placeholder="Minimum 6 characters"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full h-9.5 lg:h-9.5 xl:h-10 pl-10 pr-10 bg-[#EEF4FB] hover:bg-[#E5EEF8] border border-slate-200/80 rounded-xl text-xs sm:text-sm font-semibold text-slate-900 placeholder:text-slate-400 outline-none focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/15 transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] xl:text-xs font-bold text-slate-700 mb-1">
                      Assigned Role
                    </label>
                    <div className="relative flex items-center justify-between px-3 h-9.5 lg:h-9.5 xl:h-10 bg-[#EEF4FB] border border-slate-200/80 rounded-xl select-none">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                        <span className="text-xs sm:text-sm font-bold text-slate-900">
                          Staff
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 text-[9px] font-black uppercase tracking-wider">
                        Role: Staff
                      </span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-10 lg:h-10 xl:h-11 bg-[#1565D8] hover:bg-[#0D57C5] active:scale-[0.99] text-white rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 mt-1 shadow-lg shadow-blue-600/30 transition-all cursor-pointer disabled:opacity-50"
                  >
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <span>Create Account</span>
                        <UserPlus className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>

                  <div className="text-center pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsRegisterMode(false);
                        setError("");
                      }}
                      className="text-xs text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
                    >
                      Already have an account?{" "}
                      <span className="font-bold text-blue-600 hover:underline">
                        Sign In
                      </span>
                    </button>
                  </div>
                </form>
              ) : (
                /* Main Sign In Form */
                <form onSubmit={handleLogin} className="space-y-2.5 lg:space-y-2.5 xl:space-y-3">
                  {/* Username */}
                  <div>
                    <label className="block text-[11px] xl:text-xs font-bold text-slate-700 mb-1">
                      Username
                    </label>
                    <div className="relative group">
                      <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 group-focus-within:text-blue-600 transition-colors" />
                      <input
                        type="text"
                        name="username"
                        id="portal_login_user"
                        autoComplete="username"
                        required
                        placeholder="Enter username"
                        value={userId}
                        onChange={(e) => {
                          const val = e.target.value.replace(/@gmail\.com$/i, "").replace(/@.*$/, "").toUpperCase();
                          setUserId(val);
                        }}
                        className="w-full h-9.5 lg:h-9.5 xl:h-10 pl-10 pr-24 bg-[#EEF4FB] hover:bg-[#E5EEF8] border border-slate-200/80 rounded-xl text-xs sm:text-sm font-semibold text-slate-900 placeholder:text-slate-400 outline-none focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/15 uppercase transition-all"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-slate-400 pointer-events-none select-none">
                        @gmail.com
                      </span>
                    </div>
                  </div>

                  {/* Password */}
                  <div>
                    <label className="block text-[11px] xl:text-xs font-bold text-slate-700 mb-1">
                      Password
                    </label>
                    <div className="relative group">
                      <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 group-focus-within:text-blue-600 transition-colors" />
                      <input
                        type={showPassword ? "text" : "password"}
                        name="password"
                        id="portal_login_secret"
                        autoComplete="current-password"
                        required
                        placeholder="••••••••"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full h-9.5 lg:h-9.5 xl:h-10 pl-10 pr-10 bg-[#EEF4FB] hover:bg-[#E5EEF8] border border-slate-200/80 rounded-xl text-xs sm:text-sm font-semibold text-slate-900 placeholder:text-slate-400 outline-none focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/15 transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Sign In Button */}
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-10 lg:h-10 xl:h-11 bg-[#1565D8] hover:bg-[#0D57C5] active:scale-[0.99] text-white rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 mt-1 shadow-lg shadow-blue-600/30 transition-all cursor-pointer disabled:opacity-50"
                  >
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <span>Sign In</span>
                        <ChevronRight className="w-4 h-4 stroke-[2.75]" />
                      </>
                    )}
                  </button>

                  {/* Need to set up access? Create Account */}
                  <div className="text-center pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setIsRegisterMode(true);
                        setError("");
                      }}
                      className="text-xs text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                    >
                      Need to set up access?{" "}
                      <span className="font-bold text-blue-600 hover:underline">
                        Create Account
                      </span>
                    </button>
                  </div>
                </form>
              )}

              {/* Admin Portal Link */}
              <div className="mt-2.5 lg:mt-2.5 xl:mt-3 pt-2.5 lg:pt-2.5 xl:pt-3 border-t border-slate-200/80">
                <Link
                  href="/admin/login"
                  className="w-full h-8.5 lg:h-8.5 xl:h-9.5 flex items-center justify-between px-3 bg-[#EEF4FB] hover:bg-[#E5EEF8] border border-slate-200/80 rounded-xl text-[11px] xl:text-xs font-bold text-slate-800 hover:text-blue-600 transition-all cursor-pointer group shadow-2xs"
                  title="Switch to Admin Portal"
                >
                  <div className="flex items-center gap-2">
                    <div className="w-5 h-5 rounded-md bg-blue-100 text-blue-600 flex items-center justify-center shrink-0 group-hover:bg-blue-600 group-hover:text-white transition-colors">
                      <Shield className="w-3 h-3" />
                    </div>
                    <span>Admin Portal Access</span>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all shrink-0" />
                </Link>
              </div>

              {/* Enterprise Security Badge */}
              <div className="mt-2 lg:mt-2 xl:mt-2.5 text-center flex items-center justify-center">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-white/90 border border-slate-200/80 rounded-full shadow-2xs">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="text-[9.5px] xl:text-[10.5px] font-bold text-slate-700">
                    Enterprise Fleet &amp; Operations Access Only
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Mobile Bottom Value Badges */}
        <div className="lg:hidden grid grid-cols-2 gap-2 pt-3 pb-2 shrink-0">
          <div className="bg-slate-950/60 backdrop-blur-md border border-white/15 rounded-xl p-2.5 flex items-center gap-2">
            <Bus className="w-4 h-4 text-blue-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-white truncate">Modern Fleet</p>
              <p className="text-[9px] text-slate-300 truncate">Well maintained vehicles</p>
            </div>
          </div>
          <div className="bg-slate-950/60 backdrop-blur-md border border-white/15 rounded-xl p-2.5 flex items-center gap-2">
            <Shield className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-white truncate">Safe Travel</p>
              <p className="text-[9px] text-slate-300 truncate">Your safety, our priority</p>
            </div>
          </div>
          <div className="bg-slate-950/60 backdrop-blur-md border border-white/15 rounded-xl p-2.5 flex items-center gap-2">
            <Users className="w-4 h-4 text-purple-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-white truncate">Reliable Service</p>
              <p className="text-[9px] text-slate-300 truncate">Trusted by many</p>
            </div>
          </div>
          <div className="bg-slate-950/60 backdrop-blur-md border border-white/15 rounded-xl p-2.5 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-sky-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-white truncate">Pan India</p>
              <p className="text-[9px] text-slate-300 truncate">Travel beyond borders</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-900">
          <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
