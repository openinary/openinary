"use client";

/**
 * The signed-out frame (prototype L01-L05): the form on the left, the product
 * over the "Wind" lines on the right, and the small pieces every signed-out
 * page is built from. Shared by Cloud and self-hosted; each app owns its auth
 * client, so every handler comes in from the caller.
 */
import { MARK } from "@openinary/site";
import { forwardRef, useEffect, useId, useRef, useState } from "react";

import { useTabTitle } from "../../hooks/use-document-title";
import { cx, I, Spin } from "../primitives";

// ---------- backdrop: the marketing hero's "Wind", fainter, in the brand blue ----------
const WIND_FS = `precision highp float;
uniform vec2 u_size; uniform float u_time; uniform vec3 u_colour;
#define PX (1.0 / u_size.y)
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
float lanes(vec2 p, float t) { vec2 bend = vec2(noise(p * 1.1 + t * 0.04), noise(p * 1.1 + 7.0 - t * 0.03));
  return p.y * 15.0 + (noise((p + bend * 0.4) * 1.3) - 0.5) * 9.0; }
float scene(vec2 uv, float aspect, float t) {
  vec2 p = vec2(uv.x * aspect, uv.y); float lane = lanes(p, t);
  float slope = length(vec2(lanes(p + vec2(PX, 0.0), t), lanes(p + vec2(0.0, PX), t)) - lane);
  float line = 1.0 - smoothstep(0.5, 1.5, abs(fract(lane) - 0.5) / max(slope, 0.0001));
  float which = floor(lane);
  float gust = noise(vec2(p.x * 2.2 - t * (0.25 + 0.5 * hash(vec2(which, 3.0))), which * 7.3));
  return line * (0.1 + 0.7 * smoothstep(0.42, 0.75, gust)); }
void main() { vec2 uv = gl_FragCoord.xy / u_size;
  float ink = clamp(scene(uv, u_size.x / u_size.y, u_time), 0.0, 1.0);
  gl_FragColor = vec4(u_colour * ink, ink); }`;
const WIND_RGB = [0x4d / 255, 0x6c / 255, 0xf3 / 255];

/**
 * A WebGL canvas drawing the wind lines. One still frame under reduced
 * motion; without WebGL the canvas is marked `data-off` and CSS draws a
 * static wash instead. The GL context is released on unmount.
 */
export function Wind() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const gl = c?.getContext("webgl", { antialias: false, premultipliedAlpha: true });
    if (!c || !gl) {
      if (c) c.dataset.off = "";
      return;
    }
    const sh = (type: number, src: string) => {
      const o = gl.createShader(type)!;
      gl.shaderSource(o, src);
      gl.compileShader(o);
      return o;
    };
    const pr = gl.createProgram()!;
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, "attribute vec2 corner; void main() { gl_Position = vec4(corner, 0.0, 1.0); }"));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, WIND_FS));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) {
      c.dataset.off = "";
      return;
    }
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(pr, "corner");
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    gl.uniform3fv(gl.getUniformLocation(pr, "u_colour"), WIND_RGB);
    const size = gl.getUniformLocation(pr, "u_size");
    const time = gl.getUniformLocation(pr, "u_time");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");

    let raf = 0;
    const draw = (now: number) => {
      raf = 0;
      const still = reduce.matches;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(c.clientWidth * dpr);
      const h = Math.round(c.clientHeight * dpr);
      if (c.width !== w || c.height !== h) {
        c.width = w;
        c.height = h;
        gl.viewport(0, 0, w, h);
      }
      gl.uniform2f(size, w, h);
      gl.uniform1f(time, still ? 8 : now / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!still) raf = requestAnimationFrame(draw);
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(draw);
    };
    kick();
    // A still frame needs redrawing when the canvas is resized or motion is allowed again.
    const ro = new ResizeObserver(kick);
    ro.observe(c);
    reduce.addEventListener("change", kick);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      reduce.removeEventListener("change", kick);
      // Only once the canvas is really gone: a remount of the same canvas
      // (StrictMode) would get the lost context back.
      setTimeout(() => {
        if (!c.isConnected) gl.getExtension("WEBGL_lose_context")?.loseContext();
      });
    };
  }, []);
  return <canvas ref={ref} className="au-wind" aria-hidden />;
}

/** The Openinary mark in currentColor. */
export function Mark({ size = 18 }: { size?: number }) {
  return (
    <svg viewBox={`0 0 ${MARK.size} ${MARK.size}`} width={size} height={size} fill="currentColor" aria-hidden>
      {[MARK.body, ...MARK.rays].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/**
 * The signed-out page: brand, the form, a footer line; the product shot over
 * the wind on the right (hidden under 980 px).
 */
export function AuSplit({
  title,
  edition,
  version,
  brandHref,
  shot,
  foot,
  children,
}: {
  /** The tab title, "<title> · Openinary". */
  title: string;
  /** "Cloud" after the wordmark. */
  edition?: string;
  /** Self-hosted: this instance's version, as a badge on the right. */
  version?: string | null;
  brandHref?: string;
  /** The product capture, served from the app's public folder. */
  shot: string;
  foot: React.ReactNode;
  children: React.ReactNode;
}) {
  useTabTitle(`${title} · Openinary${edition ? ` ${edition}` : ""}`);
  const brand = (
    <>
      <Mark />
      Openinary
      {edition && <span className="au-ed">{edition}</span>}
    </>
  );
  return (
    <div className="au">
      <div className="au-l">
        <div className="au-top">
          {brandHref ? (
            <a className="au-brand" href={brandHref}>
              {brand}
            </a>
          ) : (
            <span className="au-brand">{brand}</span>
          )}
          {version && <span className="badge mono">{version.startsWith("v") || version === "latest" ? version : `v${version}`}</span>}
        </div>
        <main className="au-mid">
          <div className="au-form">{children}</div>
        </main>
        <div className="au-foot">{foot}</div>
      </div>
      <div className="au-r" aria-hidden>
        <Wind />
        <div className="au-shot" style={{ backgroundImage: `url(${shot})` }} />
      </div>
    </div>
  );
}

export function AuHead({ title, sub }: { title: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <>
      <h1 className="au-h">{title}</h1>
      {sub && <p className="au-sub">{sub}</p>}
    </>
  );
}

export const AuOr = () => (
  <div className="au-or" role="separator">
    <span>or</span>
  </div>
);

export function AuLink({
  children,
  href,
  onClick,
  disabled,
}: {
  children: React.ReactNode;
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
}) {
  return href ? (
    <a className="au-a" href={href}>
      {children}
    </a>
  ) : (
    <button type="button" className="au-a" onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

/** A field: label (with an optional link on its right), the input, its error. */
export const AuInput = forwardRef<
  HTMLInputElement,
  Omit<React.InputHTMLAttributes<HTMLInputElement>, "size"> & {
    label?: string;
    side?: React.ReactNode;
    /** true marks the field; a string is also said under it. */
    err?: string | boolean | null;
    icon?: string;
    /** Wraps the input, e.g. a "Last used" pill. */
    badge?: React.ReactNode;
  }
>(function AuInput({ label, side, err, icon, badge, className, id, ...rest }, ref) {
  const auto = useId();
  const fid = id ?? auto;
  const errId = `${fid}-err`;
  return (
    <div className="au-f">
      {(label || side) && (
        <span className="au-lbl">
          {label && <label htmlFor={fid}>{label}</label>}
          {side && <span className="au-side">{side}</span>}
        </span>
      )}
      <span className={cx("au-in", "au-rel", err && "err", className)}>
        {icon && <I n={icon} s="s" />}
        <input
          ref={ref}
          id={fid}
          aria-invalid={err ? true : undefined}
          aria-describedby={typeof err === "string" ? errId : undefined}
          {...rest}
        />
        {badge}
      </span>
      {typeof err === "string" && (
        <span id={errId} className="au-err" role="alert">
          {err}
        </span>
      )}
    </div>
  );
});

export function AuBtn({
  pri,
  loading,
  icon,
  children,
  className,
  type = "button",
  disabled,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { pri?: boolean; loading?: boolean; icon?: React.ReactNode }) {
  return (
    <button
      type={type}
      className={cx("au-btn", pri && "pri", className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Spin dark={!pri} /> : icon ? <span className="au-ic">{icon}</span> : null}
      {children}
    </button>
  );
}

export const LastUsed = () => <span className="au-last">Last used</span>;

/** A "Continue with <provider>" button, with the "Last used" pill on its edge. */
export function AuSocial({
  icon,
  label,
  lastUsed,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { icon: React.ReactNode; label: string; lastUsed?: boolean; loading?: boolean }) {
  return (
    <div className="au-rel">
      <AuBtn icon={icon} {...rest}>
        {label}
      </AuBtn>
      {lastUsed && <LastUsed />}
    </div>
  );
}

/** A workspace tile: its logo, or its initial on the brand blue. */
export function AuWs({ name, logo, size = 32 }: { name: string; logo?: string | null; size?: number }) {
  const style = {
    width: size,
    height: size,
    fontSize: Math.round(size * 0.42),
    borderRadius: Math.round(size * 0.28),
    background: "var(--acc)",
    color: "var(--on-acc)",
  };
  return logo ? (
    <img className="au-ws" src={logo} alt="" style={{ ...style, objectFit: "cover" }} />
  ) : (
    <span className="au-ws" style={style} aria-hidden>
      {Array.from(name.trim())[0]?.toUpperCase() ?? "?"}
    </span>
  );
}

/** The icon tile over a state page (expired invitation, forgot password). */
export const AuBig = ({ icon }: { icon: string }) => (
  <span className="au-big">
    <I n={icon} />
  </span>
);

/**
 * Six code boxes over one real input (so paste, autofill and the OS's
 * one-time-code suggestion all work). `onComplete` fires on the sixth digit.
 */
export function AuOtp({
  value,
  onChange,
  onComplete,
  err,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  onComplete?: (v: string) => void;
  err?: boolean;
  disabled?: boolean;
}) {
  const [focus, setFocus] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  // A refused code stays on screen, selected: the next digit typed starts over.
  useEffect(() => {
    if (err) ref.current?.select();
  }, [err]);
  return (
    <div className="au-otps au-otpw">
      <input
        ref={ref}
        className="au-otpin"
        aria-label="6-digit code"
        aria-invalid={err || undefined}
        inputMode="numeric"
        autoComplete="one-time-code"
        // biome-ignore lint/a11y/noAutofocus: the only field on this step, reached by an explicit submit
        autoFocus
        maxLength={6}
        disabled={disabled}
        value={value}
        onFocus={(e) => {
          setFocus(true);
          e.target.select();
        }}
        onBlur={() => setFocus(false)}
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, "").slice(0, 6);
          onChange(v);
          if (v.length === 6) onComplete?.(v);
        }}
      />
      {Array.from({ length: 6 }, (_, i) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: fixed boxes
          key={i}
          aria-hidden
          className={cx("au-otp", err && "err", focus && !err && i === Math.min(value.length, 5) && "focus")}
        >
          {value[i] ?? ""}
        </span>
      ))}
    </div>
  );
}

// ---------- provider marks ----------
export const GOOGLE_ICON = (
  <svg viewBox="0 0 24 24" aria-hidden>
    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
  </svg>
);
export const GITHUB_ICON = (
  <svg viewBox="0 0 16 16" aria-hidden>
    <path
      fill="currentColor"
      d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"
    />
  </svg>
);
const MICROSOFT_ICON = (
  <svg viewBox="0 0 24 24" aria-hidden>
    <path fill="#F25022" d="M2 2h9.5v9.5H2z" />
    <path fill="#7FBA00" d="M12.5 2H22v9.5h-9.5z" />
    <path fill="#00A4EF" d="M2 12.5h9.5V22H2z" />
    <path fill="#FFB900" d="M12.5 12.5H22V22h-9.5z" />
  </svg>
);

/** Known brands get their mark; any other OIDC provider a key. */
export function providerIcon(type: string): React.ReactNode {
  if (type === "google") return GOOGLE_ICON;
  if (type === "github") return GITHUB_ICON;
  if (type === "microsoft") return MICROSOFT_ICON;
  return <I n="key" />;
}
