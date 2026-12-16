/* global WebGLUniformLocation, performance, PointerEvent, SubmitEvent */
import { useEffect, useRef, useState } from 'react';
import type { LivingColors } from '../../theme/theme-tokens';

// Port of Patina's Living backdrop: a WebGL2 shader of slowly flowing colour with
// GPU contour lines, a pool of light that trails the pointer and a ripple from
// any submitted form. Without WebGL2 the plain ground colour shows instead.

const FRAGMENT_SHADER = `#version 300 es
precision highp float;
uniform vec2 uRes;uniform float uT;uniform vec2 uP;uniform float uPool;uniform float uWork;uniform float uLight;uniform vec4 uRip[4];
uniform vec3 cWell,cGround,cSurf,cTeal,cLine,cGlass;out vec4 o;
float hs(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),u.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),u.x),u.y);}
float fbm(vec2 p){float v=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<4;i++){v+=a*ns(p);p=m*p;a*=.5;}return v;}
void main(){vec2 uv=gl_FragCoord.xy/uRes;vec2 p=(gl_FragCoord.xy-.5*uRes)/uRes.y;float t=uT*.018;float rip=0.;
for(int i=0;i<4;i++){vec4 r=uRip[i];float age=uT-r.z;if(r.w>0.&&age>0.){float d=length(p-r.xy);rip+=exp(-pow((d-age*.42)*10.,2.))*exp(-age*.75)*r.w;}}
vec2 s=p*1.35;vec2 q=vec2(fbm(s+vec2(0.,t)),fbm(s+vec2(5.2,1.3)-t*.8));
vec2 r2=vec2(fbm(s+2.*q+vec2(1.7,9.2)+t*.5),fbm(s+2.*q+vec2(8.3,2.8)-t*.3));float f=fbm(s+2.1*r2)+rip*.06;
vec3 col=mix(cWell,cGround,smoothstep(.18,.5,f));col=mix(col,cSurf,smoothstep(.45,.72,f));col=mix(col,cTeal,smoothstep(.6,.92,f)*(uLight>.5?.5:.32));
float k=f*16.;float g=abs(fract(k)-.5)/max(fwidth(k),1e-4);float ln=1.-clamp(g-.2,0.,1.);
float mk=1.-smoothstep(.15,1.05,length(uv*vec2(.95,1.25)));mk=clamp(mk*.9+rip*2.2+uWork*.15,0.,1.);
col=mix(col,cLine,ln*mk*(uLight>.5?.42:.48));float l=exp(-dot(p-uP,p-uP)*3.2)*uPool;col=mix(col,cGlass,l*(uLight>.5?.16:.11));
col+=cGlass*rip*(uLight>.5?.04:.07);float gl=smoothstep(.62,.9,fbm(p*5.+vec2(uT*.12,0.)));col=mix(col,cGlass,ln*uWork*gl*.75);
col+=(hs(gl_FragCoord.xy+fract(uT))-.5)/255.;o=vec4(col,1.);}`;

const VERTEX_SHADER = '#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';

const UNIFORMS = [
  'uRes',
  'uT',
  'uP',
  'uPool',
  'uWork',
  'uLight',
  'uRip',
  'cWell',
  'cGround',
  'cSurf',
  'cTeal',
  'cLine',
  'cGlass',
] as const;

type Uniform = (typeof UNIFORMS)[number];

const hexRGB = (hex: string): [number, number, number] => {
  let v = hex.trim().replace('#', '');
  if (v.length === 3) v = v.replace(/./g, '$&$&');
  if (v.length < 6) return [0, 0, 0];
  return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) / 255) as [number, number, number];
};

interface LivingEngine {
  setColors(colors: LivingColors, paper: boolean): void;
  setWorking(working: boolean): void;
  destroy(): void;
}

function startLiving(host: HTMLElement, canvas: HTMLCanvasElement): LivingEngine | null {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const gl = canvas.getContext('webgl2', {
    antialias: false,
    alpha: false,
    powerPreference: 'low-power',
  });
  if (!gl) return null;

  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type);
    if (!shader) throw new Error('createShader failed');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader) ?? 'shader compile failed');
    }
    return shader;
  };

  const program = gl.createProgram();
  try {
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX_SHADER));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) ?? 'link failed');
    }
  } catch (error) {
    console.warn('[PatinaLiving] falling back to a flat backdrop', error);
    return null;
  }

  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const attribute = gl.getAttribLocation(program, 'a');
  gl.enableVertexAttribArray(attribute);
  gl.vertexAttribPointer(attribute, 2, gl.FLOAT, false, 0, 0);

  const U = Object.fromEntries(
    UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)])
  ) as Record<Uniform, WebGLUniformLocation | null>;

  let width = 1;
  let height = 1;
  let raf = 0;
  let alive = true;
  let workingTarget = 0;
  let work = 0;
  let amount = 0;
  let amountTarget = 0.7;
  let lastMove = -1e9;
  let rippleIndex = 0;
  const t0 = performance.now();
  const pool: [number, number] = [0.35, 0.25];
  let target: [number, number] = [0.35, 0.25];
  const ripples = new Float32Array(16);

  const toShaderPoint = (x: number, y: number): [number, number] => [
    (x - width / 2) / height,
    (height - y - height / 2) / height,
  ];

  const frame = (now: number) => {
    raf = 0;
    if (!alive) return;
    const still = reduceMotion.matches;
    const t = (now - t0) / 1000;
    if (!still && now - lastMove > 2500) {
      target = [0.45 * Math.sin(t * 0.07), 0.18 + 0.16 * Math.cos(t * 0.05)];
    }
    const ease = still ? 1 : 0.06;
    pool[0] += (target[0] - pool[0]) * ease;
    pool[1] += (target[1] - pool[1]) * ease;
    amount += (amountTarget - amount) * (still ? 1 : 0.05);
    work += (workingTarget - work) * (still ? 1 : 0.04);
    gl.uniform1f(U.uT, still ? 40 : t);
    gl.uniform2f(U.uP, pool[0], pool[1]);
    gl.uniform1f(U.uPool, amount);
    gl.uniform1f(U.uWork, still ? 0 : work);
    gl.uniform4fv(U.uRip, ripples);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!document.hidden && !still) raf = requestAnimationFrame(frame);
  };

  const kick = () => {
    if (alive && !raf) raf = requestAnimationFrame(frame);
  };

  const resize = () => {
    const rect = host.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    const scale =
      Math.min(window.devicePixelRatio || 1, 1.5) * (width * height > 900000 ? 0.6 : 0.75);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    kick();
  };

  const ripple = (clientX: number, clientY: number) => {
    if (reduceMotion.matches) return;
    const rect = host.getBoundingClientRect();
    const [x, y] = toShaderPoint(clientX - rect.left, clientY - rect.top);
    ripples.set([x, y, (performance.now() - t0) / 1000, 1], (rippleIndex++ % 4) * 4);
    kick();
  };

  const onPointerMove = (event: PointerEvent) => {
    const rect = host.getBoundingClientRect();
    target = toShaderPoint(event.clientX - rect.left, event.clientY - rect.top);
    lastMove = performance.now();
    amountTarget = 1;
    kick();
  };
  const onPointerLeave = () => {
    amountTarget = 0.7;
  };
  const onSubmit = (event: SubmitEvent) => {
    const form = event.target as HTMLElement | null;
    const button =
      (event.submitter as HTMLElement | null) ??
      form?.querySelector<HTMLElement>('[type="submit"]') ??
      form;
    if (!button) return;
    const rect = button.getBoundingClientRect();
    ripple(rect.left + rect.width / 2, rect.top + rect.height / 2);
  };

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host);
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  document.documentElement.addEventListener('pointerleave', onPointerLeave);
  document.addEventListener('submit', onSubmit, true);
  document.addEventListener('visibilitychange', kick);
  reduceMotion.addEventListener('change', kick);
  resize();

  return {
    setColors(colors, paper) {
      gl.uniform3fv(U.cWell, hexRGB(colors.well));
      gl.uniform3fv(U.cGround, hexRGB(colors.ground));
      gl.uniform3fv(U.cSurf, hexRGB(colors.surf));
      gl.uniform3fv(U.cTeal, hexRGB(colors.teal));
      gl.uniform3fv(U.cLine, hexRGB(colors.line));
      gl.uniform3fv(U.cGlass, hexRGB(colors.glass));
      gl.uniform1f(U.uLight, paper ? 1 : 0);
      kick();
    },
    setWorking(working) {
      workingTarget = working ? 1 : 0;
      kick();
    },
    destroy() {
      alive = false;
      if (raf) cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      document.documentElement.removeEventListener('pointerleave', onPointerLeave);
      document.removeEventListener('submit', onSubmit, true);
      document.removeEventListener('visibilitychange', kick);
      reduceMotion.removeEventListener('change', kick);
    },
  };
}

interface PatinaLivingProps {
  colors: LivingColors;
  paper: boolean;
  working: boolean;
}

export function PatinaLiving({ colors, paper, working }: PatinaLivingProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<LivingEngine | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!hostRef.current || !canvasRef.current) return;
    const engine = startLiving(hostRef.current, canvasRef.current);
    engineRef.current = engine;
    setReady(engine !== null);
    return () => {
      engine?.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setColors(colors, paper);
  }, [colors, paper, ready]);

  useEffect(() => {
    engineRef.current?.setWorking(working);
  }, [working, ready]);

  return (
    <div
      ref={hostRef}
      aria-hidden
      className="pointer-events-none fixed inset-0"
      style={{ zIndex: 0, background: colors.ground }}
    >
      <canvas
        ref={canvasRef}
        className="block h-full w-full"
        style={{
          opacity: ready ? 1 : 0,
          transition: 'opacity 900ms cubic-bezier(0.2, 0.7, 0.2, 1)',
        }}
      />
    </div>
  );
}
