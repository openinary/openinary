"use client";

import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

/*
 * "Wind" from designs.here (free licence, used in our own site): fine bent
 * lines with gusts running along them, drawn by a WebGL shader in the brand
 * blue. Paused off screen and still for reduced motion.
 */
const FRAGMENT = `precision highp float;
uniform vec2 u_size;
uniform float u_time;
uniform vec3 u_colour;
#define PX (1.0 / u_size.y)

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

float lanes(vec2 p, float t) {
  vec2 bend = vec2(noise(p * 1.1 + t * 0.04), noise(p * 1.1 + 7.0 - t * 0.03));
  return p.y * 15.0 + (noise((p + bend * 0.4) * 1.3) - 0.5) * 9.0;
}

float scene(vec2 uv, float aspect, float t) {
  vec2 p = vec2(uv.x * aspect, uv.y);
  float lane = lanes(p, t);
  float slope = length(vec2(lanes(p + vec2(PX, 0.0), t), lanes(p + vec2(0.0, PX), t)) - lane);
  float line = 1.0 - smoothstep(0.5, 1.5, abs(fract(lane) - 0.5) / max(slope, 0.0001));
  float which = floor(lane);
  float gust = noise(vec2(p.x * 2.2 - t * (0.25 + 0.5 * hash(vec2(which, 3.0))), which * 7.3));
  return line * (0.1 + 0.7 * smoothstep(0.42, 0.75, gust));
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_size;
  float ink = clamp(scene(uv, u_size.x / u_size.y, u_time), 0.0, 1.0);
  gl_FragColor = vec4(u_colour * ink, ink);
}`;

// Brand blue, #4d6cf3.
const COLOUR = [0x4d / 255, 0x6c / 255, 0xf3 / 255];

function WindCanvas({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const gl = canvas?.getContext("webgl", { antialias: false, premultipliedAlpha: true });
    if (!canvas || !gl) return;
    const compile = (type: number, source: string) => {
      const part = gl.createShader(type)!;
      gl.shaderSource(part, source);
      gl.compileShader(part);
      return part;
    };
    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl.VERTEX_SHADER, "attribute vec2 corner; void main() { gl_Position = vec4(corner, 0.0, 1.0); }"));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, "corner");
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    const size = gl.getUniformLocation(program, "u_size");
    const time = gl.getUniformLocation(program, "u_time");
    gl.uniform3fv(gl.getUniformLocation(program, "u_colour"), COLOUR);

    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let seen = true;
    const draw = (now: number) => {
      frame = 0;
      gl.uniform2f(size, canvas.width, canvas.height);
      gl.uniform1f(time, still ? 8 : now / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (seen && !still) frame = requestAnimationFrame(draw);
    };
    const start = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const sized = new ResizeObserver(() => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = canvas.clientWidth * dpr;
      canvas.height = canvas.clientHeight * dpr;
      gl.viewport(0, 0, canvas.width, canvas.height);
      start();
    });
    const watched = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
      if (seen) start();
    });
    sized.observe(canvas);
    watched.observe(canvas);
    return () => {
      cancelAnimationFrame(frame);
      sized.disconnect();
      watched.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden
      className={cn("size-full [mask-image:radial-gradient(ellipse_80%_90%_at_50%_50%,#000_45%,transparent_100%)]", className)}
    />
  );
}

/** The page's backdrop behind the hero, faded into the page. */
export function WindBackdrop() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[900px] opacity-20 [mask-image:linear-gradient(to_bottom,#000_50%,transparent)] [body:has(.hero-compact)_&]:h-[720px]"
    >
      <WindCanvas />
    </div>
  );
}
