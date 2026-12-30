// Clay scenes with real depth: every pixel moves by its distance from the camera.
const VERT = `attribute vec2 a;varying vec2 p;void main(){p=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}`;
const FRAG = `precision highp float;
varying vec2 p;
uniform sampler2D tA,tB,tD;
uniform vec2 res,off,ptr,focus;
uniform float scale,zoom,time,breath,shade,wake;
uniform float nap[8];
uniform int mode;
const vec2 IMG=vec2(2048.,1152.);
vec2 fold(vec2 u){return mode==2?clamp(u,0.,1.):1.-abs(mod(u,2.)-1.);}
float dep(vec2 u){return texture2D(tD,fold(u)).r;}
vec2 ray(vec2 b,float d){return focus+(b-focus-ptr*(d-.45)*(mode==2?.02:.034))/(1.+zoom*mix(.62,1.12,d));}
void main(){
  if(shade>.995){gl_FragColor=vec4(.137,.078,.05,1.);return;}
  vec2 base=(p*res-off)/(IMG*scale);
  vec2 u=base;
  // Walk from the camera into the picture; the first surface we meet is the one we see.
  float d=1.,prev=1.;
  float stepD=zoom<.02?.14:.07;
  for(int i=0;i<16;i++){
    d=max(0.,1.-float(i)*stepD);
    u=ray(base,d);
    if(dep(u)>=d||d<=0.)break;
    prev=d;
  }
  float lo=d,hi=prev;
  for(int i=0;i<4;i++){
    float m=(lo+hi)*.5;
    if(dep(ray(base,m))>=m)lo=m;else hi=m;
  }
  u=ray(base,lo);
  if(breath>0.){
    vec2 q=(u-focus)/vec2(.125,.235);
    float m=1.-smoothstep(.55,1.05,length(q));
    u.y+=(focus.y+.2-u.y)*.02*breath*sin(time*1.25)*m;
    u.x-=(u.x-focus.x)*.009*breath*sin(time*1.25)*m;
  }
  vec3 c=texture2D(tA,fold(u)).rgb;
  float dim=1.;
  if(mode==1){
    float col=clamp(floor((u.x-.15)/.2337+.5),0.,3.),row=u.y<.4925?0.:1.;
    float id=col+row*4.,k=0.;
    for(int i=0;i<8;i++){if(abs(float(i)-id)<.5)k=nap[i];}
    vec2 l=(u-vec2(.15+.2337*col,.277+.431*row))/vec2(.1,.178);
    float in0=pow(pow(abs(l.x),5.)+pow(abs(l.y),5.),.2);
    float edge=1.2-2.1*k;
    c=mix(c,texture2D(tB,fold(u)).rgb,smoothstep(edge-.07,edge+.07,l.y)*(1.-smoothstep(1.04,1.12,in0)));
    dim=1.-.42*k*(1.-smoothstep(.78,1.12,in0));
  }else if(mode==2){
    c=mix(c,texture2D(tB,fold(u)).rgb,wake);
  }
  vec2 e=vec2(1./512.,0.);
  vec2 n=vec2(dep(u-e.xy)-dep(u+e.xy),dep(u-e.yx)-dep(u+e.yx));
  float edge0=1.-smoothstep(.05,.16,length(n));
  c*=1.+clamp(dot(n,ptr+vec2(-.25,-.35))*2.6,-.16,.18)*edge0;
  c*=dim;
  c=mix(c,vec3(.137,.078,.05),shade);
  gl_FragColor=vec4(c,1.);
}`;

const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const load = (src) =>
  new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = no;
    i.src = src;
  });

export class Scene {
  constructor(canvas, { a, b, depth, focus = [0.5, 0.5], mode = 0, breath = 0, fit }) {
    Object.assign(this, { canvas, mode, breath, fit, focus });
    this.zoom = 0;
    this.sharp = 1;
    this.beats = [];
    this.shade = 0;
    this.wake = 0;
    this.nap = new Float32Array(8);
    this.ptr = [0, 0];
    this.aim = [0, 0];
    this.ready = this.start([a, b || a, depth]);
  }

  async start(files) {
    const gl = this.canvas.getContext("webgl", { antialias: false, alpha: false });
    if (!gl) throw new Error("WebGL yok");
    const images = await Promise.all(files.map(load));
    const prog = gl.createProgram();
    for (const [type, src] of [
      [gl.VERTEX_SHADER, VERT],
      [gl.FRAGMENT_SHADER, FRAG],
    ]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(prog, s);
    }
    gl.linkProgram(prog);
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.bindAttribLocation(prog, 0, "a");
    gl.vertexAttribPointer(gl.getAttribLocation(prog, "a"), 2, gl.FLOAT, false, 0, 0);
    images.forEach((img, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      for (const [k, v] of [
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
        [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      ])
        gl.texParameteri(gl.TEXTURE_2D, k, v);
    });
    this.gl = gl;
    this.at = {};
    for (const n of ["tA", "tB", "tD", "res", "off", "ptr", "focus", "scale", "zoom", "time", "breath", "shade", "wake", "nap", "mode"])
      this.at[n] = gl.getUniformLocation(prog, n);
    gl.uniform1i(this.at.tB, 1);
    gl.uniform1i(this.at.tD, 2);
    gl.uniform1i(this.at.mode, this.mode);
    gl.uniform2fv(this.at.focus, this.focus);
    this.resize();
    new ResizeObserver(() => this.resize()).observe(this.canvas);
    new IntersectionObserver(([e]) => {
      this.seen = e.isIntersecting;
      if (this.seen) this.loop();
    }).observe(this.canvas);
    this.canvas.classList.add("hazir");
  }

  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 1.5) * this.sharp;
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    this.box = this.fit(w, h);
    this.gl.uniform2f(this.at.res, w, h);
    this.gl.uniform2f(this.at.off, this.box.x, this.box.y);
    this.gl.uniform1f(this.at.scale, this.box.s);
    this.draw(performance.now());
  }

  draw(now) {
    const { gl, at } = this;
    gl.uniform2fv(at.ptr, this.ptr);
    gl.uniform1f(at.zoom, this.zoom);
    gl.uniform1f(at.shade, this.shade);
    gl.uniform1f(at.wake, this.wake);
    gl.uniform1f(at.time, now / 1000);
    gl.uniform1f(at.breath, calm ? 0 : this.breath);
    gl.uniform1fv(at.nap, this.nap);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // Soft clay forgives fewer pixels; dropped frames it does not. Keep a cut only if it helped.
  pace(took) {
    if (this.settled || took <= 0 || took > 250) return;
    this.beats.push(took);
    if (this.beats.length < 45) return;
    const mean = this.beats.reduce((a, b) => a + b) / this.beats.length;
    this.beats = [];
    if (this.before && mean > this.before.mean * 0.9) {
      this.sharp = this.before.sharp;
      this.settled = true;
    } else if (mean > 21 && this.sharp > 0.5) {
      this.before = { mean, sharp: this.sharp };
      this.sharp *= 0.75;
    } else return;
    this.resize();
  }

  loop() {
    if (this.running) return;
    this.running = true;
    const step = (now) => {
      if (!this.seen || document.hidden) {
        this.running = false;
        return;
      }
      for (const i of [0, 1]) this.ptr[i] += ((calm ? 0 : this.aim[i]) - this.ptr[i]) * 0.07;
      this.tick?.(now);
      this.draw(now);
      this.pace(now - (this.last || now));
      this.last = now;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}

// Point every scene at the cursor; without one, let it drift.
export function follow(scenes) {
  let last = -1e9;
  addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType === "touch") return;
      last = performance.now();
      const aim = [(e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1];
      for (const s of scenes) s.aim = aim;
    },
    { passive: true }
  );
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) for (const s of scenes) if (s.seen) s.loop();
  });
  return (now) => {
    if (now - last > 4000)
      for (const s of scenes) s.aim = [Math.sin(now / 2600) * 0.6, Math.cos(now / 3400) * 0.35];
  };
}
