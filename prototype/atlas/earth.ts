import { globeRadius, northScale, longitudeFactor, type WorldCamera } from '../../src/geography/worldCamera';
import type { AtlasSize } from '../../src/geography/atlas';

export function surface(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
export function photo(url: string) {
  const i = new Image();
  i.src = url;
  return i.decode().then(() => i);
}
export async function mosaic(level: 1 | 2) {
  const n = 2 ** level,
    c = surface(1024 * n, 512 * n),
    ctx = c.getContext('2d')!;
  await Promise.all(
    Array.from({ length: 2 * n * n }, async (_, i) => {
      const x = i % (2 * n),
        y = Math.floor(i / (2 * n));
      const img = await photo('./atlas/physical-v1/raster/' + level + '/' + x + '-' + y + '.webp');
      ctx.drawImage(img, x ? 1 : 0, y ? 1 : 0, 512, 512, x * 512, y * 512, 512, 512);
    }),
  );
  return c;
}
// Decorative, seeded scatter used only in the title scene, never location or demographic data.
export function night() {
  const c = surface(4096, 2048),
    ctx = c.getContext('2d')!;
  let seed = 719;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  ctx.fillStyle = 'black';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.globalCompositeOperation = 'lighter';
  const points = [
    [2, 49],
    [0, 51],
    [6, 51],
    [9, 49],
    [12, 52],
    [18, 51],
    [27, 49],
    [15, 45],
    [8, 45],
    [19, 47],
    [10, 56],
    [14, 41],
    [-3, 40],
    [-8, 40],
    [2, 41],
    [4, 45],
    [0, 53],
    [23, 39],
    [28, 41],
    [37, 55],
    [32, 50],
    [30, 31],
    [31, 26],
    [-4, 34],
    [1, 36],
    [9, 36],
    [45, 33],
    [58, 27],
    [47, 41],
    [40, 45],
    [50, 54],
    [18, 59],
    [29, 59],
    [78, 26],
    [88, 25],
    [105, 32],
    [120, 35],
    [135, 36],
    [-74, 40],
    [-87, 42],
    [-97, 34],
    [-50, -20],
    [28, -27],
    [5, 7],
    [37, 0],
    [44, 23],
    [16, 49],
    [6, 52],
  ];
  for (const [x, y] of points)
    for (let k = 0; k < 47; k++) {
      const a = 6.28 * rnd(),
        r = 52 * rnd() ** 1.25,
        px = ((x + 180) * 4096) / 360 + Math.cos(a) * r,
        py = ((90 - y) * 4096) / 360 + Math.sin(a) * r * 0.8;
      const scale = (1.9 - r / 35) * (rnd() + 0.35);
      ctx.fillStyle = 'rgba(255,209,139,.055)';
      ctx.beginPath();
      ctx.arc(px, py, scale * 2.7, 0, 6.29);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,224,182,.46)';
      ctx.beginPath();
      ctx.arc(px, py, scale, 0, 6.29);
      ctx.fill();
      for (let j = 0; j < 13; j++) {
        const off = rnd() * 14,
          phi = rnd() * 6.28;
        ctx.fillStyle = 'rgba(255,175,96,.6)';
        ctx.fillRect(px + Math.cos(phi) * off, py + Math.sin(phi) * off, rnd() * 1.25, rnd() * 1.12);
      }
    }
  return c;
}

const vertex = `#version 300 es
out vec2 uv;
void main(){
 vec2 a=vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
 uv=vec2(a.x,1.-a.y); gl_Position=vec4(2.*a-1.,0.,1.);
}`;
// Orthographic ray/sphere intersection. Projection, inverse picking and overlays use
// Heartland's north-up convention. Material at the limb is illustrative, not elevation.
const fragment = `#version 300 es
precision highp float;
in vec2 uv;
uniform vec2 size,center,focus,scale;
uniform float radius;
uniform int planar,menu,play,mode;
uniform sampler2D topo,political,lights,scenario;
out vec4 outColor;
const float pi=3.14159265359;
float noise(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
void main(){
 vec2 pix=uv*size;
 vec2 p=(pix-center)/radius;p.y=-p.y;
 if(planar==1){
   vec2 flatLL=focus+(pix-center)*vec2(1.,-1.)/scale;
   flatLL.x=mod(flatLL.x+180.,360.)-180.;
   vec2 tc=vec2((flatLL.x+180.)/360.,(90.-flatLL.y)/180.);
   vec3 neFlat=texture(topo,tc).rgb;
   vec4 state=texture(political,tc);
   vec3 water=mix(vec3(.026,.092,.15),vec3(.059,.214,.32),clamp((neFlat.b-.59)*3.,0.,1.));
   vec3 landColor=clamp((neFlat-.58)*1.44+.47,0.,1.)*vec3(.83,.94,.96);
   if(mode!=8)landColor=vec3(.12,.18,.23)+landColor*.46;
   vec2 line=abs(fract(flatLL/vec2(5.)+.5)-.5);
   vec3 flatColor=mode==8?mix(water,landColor,state.a):vec3(.039,.145,.222)+.025*(1.-smoothstep(.0,.004,min(line.x,line.y)));
   if(play==1&&flatLL.x>-56.&&flatLL.x< -30.&&flatLL.y>26.&&flatLL.y<42.){
     vec4 area=texture(scenario,vec2((flatLL.x+56.)/26.,(42.-flatLL.y)/16.));
     flatColor=mix(flatColor,area.rgb,area.a);
   }
   outColor=vec4(flatColor,1.);return;
 }
 float r=length(p);
 vec2 d=normalize(vec2(-.66,.75));
 float sun=max(0.,dot(normalize(p+.00001),d));
 float dawn=pow(sun,60.);
 vec3 sky=mix(vec3(.012,.026,.047),vec3(.039,.080,.125),1.-smoothstep(.2,1.6,r));
 float speck=noise(floor(pix));
 sky+=smoothstep(.998,1.,speck)*.48*pow(noise(floor(pix)+23.),2.);
 sky+=vec3(.21,.33,.51)*pow(max(0.,1.-abs(p.y*.8-p.x*.4-.72)),7.)*(noise(floor(pix/2.))+.1)*.08;
 vec3 rim=mix(vec3(.12,.49,.95),vec3(1.,.72,.38),dawn*.82);
 vec2 ll;float z=1.;
 if(planar==0) {
  if(r>1.){
    float falloff=(.42*exp((1.-r)*68.)+.16*exp((1.-r)*16.)+.048*exp((1.-r)*4.))*(.32+.94*sun);
    float flare=length(p-d);
    sky+=falloff*rim;
    if(menu==1)sky+=vec3(1.,.68,.37)*(.018/(.012+flare*flare*4.)+.13*exp(-abs(p.y-d.y)*150.)*exp(-abs(p.x-d.x)*3.));
    outColor=vec4(sky,1.);return;
  }
  z=sqrt(max(0.,1.-dot(p,p)));
  float s=sin(radians(focus.y)),c=cos(radians(focus.y));
  ll=vec2(focus.x+degrees(atan(p.x,z*c-p.y*s)),degrees(asin(clamp(p.y*c+z*s,-1.,1.))));
 }else{ll=focus+(pix-center)*vec2(1.,-1.)/scale;}
 ll.x=mod(ll.x+180.,360.)-180.;
 vec2 t=vec2((ll.x+180.)/360.,(90.-ll.y)/180.);
 vec4 ne=texture(topo,t),pol=texture(political,t);
 float land=pol.a;float grit=noise(pix)*.022-.011;
 float seaLuma=clamp((ne.b-.59)*3.,0.,1.);
 vec3 ocean=mix(vec3(.027,.095,.16),vec3(.062,.22,.321),seaLuma);
 vec3 ground=clamp((ne.rgb-.58)*1.44+.47,0.,1.)*vec3(.85,.96,.96);
 vec3 color=mix(ocean,ground,land);
 if(menu==1){
   float k=dot(p,d)-z*.49;
   float light=smoothstep(-.28,.6,k);
   vec3 day=ground*vec3(1.,.80,.59)*.66;
   vec3 dark=ground*vec3(.07,.12,.17)+vec3(.012,.025,.048);
   vec3 water=ocean*vec3(.27,.46,.60)+light*vec3(.055,.105,.15);
   color=mix(water,mix(dark,day,light),land);
   color+=land*texture(lights,t).rgb*vec3(1.2,.89,.53)*(1.-light);
   color+=smoothstep(.91,1.,pol.r)*land*vec3(.22,.2,.17);
   color+=vec3(1.,.55,.18)*pow(max(0.,dot(p,d)),14.)*.66;
 }else{
   if(mode==0)color=mix(color,pol.rgb*(.33+ground.g*.74),.7*land);
   else if(mode!=8)color=mix(color,vec3(.17,.24,.29)+ground*.34,.9*land);
   if(mode!=8)color+=smoothstep(.91,1.,pol.r)*land*vec3(.43,.48,.51);
   if(planar==0)color*=.60+.35*z+.12*sun;
   vec2 lines=abs(fract((ll+.0001)/vec2(15.)+.5)-.5);
   float grid=min(lines.x,lines.y);
   color+=.034*(1.-smoothstep(.0,.004,grid))*(1.-land);
   if(play==1&&ll.x>-56.&&ll.x< -30.&&ll.y>26.&&ll.y<42.){
     vec4 area=texture(scenario,vec2((ll.x+56.)/26.,(42.-ll.y)/16.));
     color=mix(color,area.rgb,area.a);
   }
 }
 if(planar==0){
   color+=rim*(pow(1.-z,3.8)*.49+pow(1.-z,15.)*.71)*(.33+sun);
   if(menu==1)color+=vec3(1.,.79,.49)*pow(dawn,3.)*pow(1.-z,6.);
 }
 outColor=vec4(color+grit,1.);
}`;
export class Sphere {
  private gl: WebGL2RenderingContext;
  private program: WebGLProgram;
  private slots: WebGLTexture[] = [];
  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    const prog = gl.createProgram()!;
    for (const [kind, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const s = gl.createShader(kind)!;
      gl.shaderSource(s, source);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s) || 'GLSL');
      gl.attachShader(prog, s);
      gl.deleteShader(s);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog) || 'WebGL');
    gl.useProgram(prog);
    this.program = prog;
    ['topo', 'political', 'lights', 'scenario'].forEach((name, index) => {
      this.slots.push(gl.createTexture()!);
      gl.uniform1i(gl.getUniformLocation(prog, name), index);
      this.put(index, surface(1, 1));
    });
  }
  put(i: number, map: HTMLCanvasElement | HTMLImageElement) {
    const g = this.gl;
    g.activeTexture(g.TEXTURE0 + i);
    g.bindTexture(g.TEXTURE_2D, this.slots[i]);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, i === 3 ? g.CLAMP_TO_EDGE : g.REPEAT);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, map);
  }
  draw(cam: WorldCamera, size: AtlasSize, center: [number, number], menu: boolean, play: boolean, mode: number) {
    const g = this.gl,
      u = (n: string) => g.getUniformLocation(this.program, n);
    g.viewport(0, 0, g.drawingBufferWidth, g.drawingBufferHeight);
    g.uniform2f(u('size'), size.width, size.height);
    g.uniform2f(u('center'), ...center);
    g.uniform2f(u('focus'), ...cam.focus);
    g.uniform1f(u('radius'), globeRadius(cam, size));
    const sy = northScale(cam, size);
    g.uniform2f(u('scale'), sy * longitudeFactor(cam), sy);
    g.uniform1i(u('planar'), Number(cam.projection === 'flat'));
    g.uniform1i(u('menu'), +menu);
    g.uniform1i(u('play'), +play);
    g.uniform1i(u('mode'), mode);
    g.drawArrays(g.TRIANGLES, 0, 3);
  }
  dispose() {
    this.slots.forEach((t) => this.gl.deleteTexture(t));
    this.gl.deleteProgram(this.program);
  }
}
