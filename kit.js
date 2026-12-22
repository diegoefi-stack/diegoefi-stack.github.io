// Shared building blocks: seeded random numbers, a mesh collector, and one surface shader
// that draws roof tiles, zinc, brick, stone, windows and so on from a per-vertex material number.
(() => {
const T = window.THREE; if (!T) return;
let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const K = window.K = {T, rnd, reseed: s => { seed = s; }, R: (a, b) => a + rnd() * (b - a), pick: a => a[rnd() * a.length | 0],
  ss: (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, mix: (a, b, t) => a + (b - a) * t,
  col: h => new T.Color(h), V: (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)};
const {V, col} = K;
const _q = new T.Quaternion(), _e = new T.Euler();
K.M = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new T.Matrix4().compose(V(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), V(sx, sy, sz));
// material numbers
K.MT = {plaster: 0, tile: 1, zinc: 2, brick: 3, wood: 4, stone: 5, leaf: 6, tower: 7, metal: 8, smooth: 9, lamp: 10, pane: 11, slate: 14, waves: 15, asphalt: 16, cracked: 17, thatch: 18, azulejo: 19};
K.U = {night: {value: 0}, t: {value: 0}, wind: {value: 1}};
K.NOISE = `float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return vn(p)*.5+vn(p*2.03+7.)*.28+vn(p*4.1+3.)*.15+vn(p*8.3)*.07;}`;

/* collects many shapes into one mesh; also works out surface coordinates for the patterns */
class Bag { constructor(n = 60000) { this.n = 0; this.cap = n; this.p = new Float32Array(n * 3); this.m = new Float32Array(n * 3); this.c = new Float32Array(n * 3); this.f = new Float32Array(n * 3); }
  grow(k) { if (this.n + k <= this.cap) return; this.cap = Math.max(this.cap * 2, this.n + k); for (const a of ['p', 'm', 'c', 'f']) { const o = this[a]; this[a] = new Float32Array(this.cap * 3); this[a].set(o); } }
  add(g, color, m, mt = 0, shade) { g = K.lighter(g, m.elements); g = g.index ? (g._flat ||= g.toNonIndexed()) : g; const P = g.attributes.position.array, N = g.attributes.normal.array, n = P.length / 3, e = m.elements, c = color.isColor ? color : col(color); this.grow(n);
    const sx = Math.hypot(e[0], e[1], e[2]) || 1, sy = Math.hypot(e[4], e[5], e[6]) || 1, sz = Math.hypot(e[8], e[9], e[10]) || 1; let o = this.n * 3;
    for (let i = 0; i < n; i++, o += 3) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], a = N[i * 3] / sx, b = N[i * 3 + 1] / sy, d = N[i * 3 + 2] / sz;
      this.p[o] = e[0] * x + e[4] * y + e[8] * z + e[12]; this.p[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; this.p[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      let nx = (e[0] / sx) * a + (e[4] / sy) * b + (e[8] / sz) * d, ny = (e[1] / sx) * a + (e[5] / sy) * b + (e[9] / sz) * d, nz = (e[2] / sx) * a + (e[6] / sy) * b + (e[10] / sz) * d; const l = Math.hypot(nx, ny, nz) || 1; this.m[o] = nx / l; this.m[o + 1] = ny / l; this.m[o + 2] = nz / l;
      const s = shade ? shade(x, y, z) : 1; this.c[o] = c.r * s; this.c[o + 1] = c.g * s; this.c[o + 2] = c.b * s;
      const A = Math.abs(a), B = Math.abs(b), D = Math.abs(d); if (B > A && B > D) { this.f[o] = x * sx; this.f[o + 1] = z * sz; } else if (A > D) { this.f[o] = z * sz + 7.3; this.f[o + 1] = y * sy; } else { this.f[o] = x * sx; this.f[o + 1] = y * sy; } this.f[o + 2] = mt; }
    this.n += n; return this; }
  geo() { const g = new T.BufferGeometry(), k = this.n * 3; g.setAttribute('position', new T.BufferAttribute(this.p.slice(0, k), 3)); g.setAttribute('normal', new T.BufferAttribute(this.m.slice(0, k), 3)); g.setAttribute('color', new T.BufferAttribute(this.c.slice(0, k), 3)); g.setAttribute('fu', new T.BufferAttribute(this.f.slice(0, k), 3)); return g; }
  mesh(into, cast = true, mat = K.solid) { const m = new T.Mesh(this.geo(), mat); m.castShadow = cast; m.receiveShadow = true; into.add(m); this.p = this.m = this.c = this.f = null; return m; } }
K.Bag = Bag;
const nonIx = g => g.index ? g.toNonIndexed() : g;
K.unit = nonIx(new T.BoxGeometry(1, 1, 1));
// boxes that sit against a wall leave out the sides nobody can see; small round things use fewer facets
{ const faces = keep => { const b = K.unit.attributes, P = [], N = [], U = []; for (let i = 0; i < 36; i += 6) { const n = [b.normal.getX(i), b.normal.getY(i), b.normal.getZ(i)]; if (!keep(n)) continue; for (let k = i; k < i + 6; k++) { P.push(b.position.getX(k), b.position.getY(k), b.position.getZ(k)); N.push(...n); U.push(b.uv.getX(k), b.uv.getY(k)); } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); return g; }; K.cap = faces(n => n[2] > -.5 && n[1] > -.5); K.face = faces(n => n[2] > .5); K.wall = faces(n => n[1] > -.5); }
K.cyl = nonIx(new T.CylinderGeometry(1, 1, 1, 16)); K.rod = nonIx(new T.CylinderGeometry(1, 1, 1, 6, 1, true)); K.octa = new T.OctahedronGeometry(1, 0); K.cyl8 = nonIx(new T.CylinderGeometry(1, 1, 1, 8)); K.cone = nonIx(new T.ConeGeometry(1, 1, 16)); K.pyr = (() => { const g = new T.ConeGeometry(Math.SQRT1_2, 1, 4); g.rotateY(Math.PI / 4); return nonIx(g); })();
K.ball = nonIx(new T.SphereGeometry(1, 18, 12)); K.bead = new T.IcosahedronGeometry(1, 0); K.orb = new T.IcosahedronGeometry(1, 1); K.orb2 = new T.IcosahedronGeometry(1, 2); K.dome = nonIx(new T.SphereGeometry(1, 20, 8, 0, 6.2832, 0, Math.PI / 2)); K.dome0 = nonIx(new T.SphereGeometry(1, 9, 3, 0, 6.2832, 0, Math.PI / 2));
K.lighter = (g, e) => { const x = Math.hypot(e[0], e[1], e[2]), y = Math.hypot(e[4], e[5], e[6]), z = Math.hypot(e[8], e[9], e[10]), r = Math.max(x, z), m = Math.max(r, y); if (g === K.cyl && r < .13) g = K.cyl8; if (g === K.cyl8 && r < .032 && y > r * 2) return K.rod; if (g === K.orb2 && m < .17) g = K.orb; if (g === K.orb && m < .062) g = K.bead; if (g === K.bead && m < .06) return K.octa; if (g === K.dome && m < .27) return K.dome0; return g; };
// a gable roof prism, unit size, ridge along x
K.gable = (() => { const g = new T.BufferGeometry(), a = [-.5, 0, .5], b = [.5, 0, .5], c = [.5, 0, -.5], d = [-.5, 0, -.5], e = [-.5, 1, 0], f = [.5, 1, 0]; g.setAttribute('position', new T.Float32BufferAttribute([a, b, f, a, f, e, c, d, e, c, e, f, b, c, f, d, a, e, a, d, c, a, c, b].flat(), 3)); g.computeVertexNormals(); return g; })();

/* a tube along points with changing radius; star > 0 gives ribs (cactus, fluted columns) */
K.sweep = (pts, rad, sides = 8, star = 0, cap = true, segs = 0) => { const P = [], c = pts.length > 2 ? new T.CatmullRomCurve3(pts, false, 'catmullrom', .5) : null, n = c ? segs || pts.length * 3 : 1, F = c ? c.computeFrenetFrames(n) : null, ring = []; for (let i = 0; i <= n; i++) { const f = i / n, o = c ? c.getPoint(f) : pts[0].clone().lerp(pts[1], f), r = typeof rad === 'function' ? rad(f) : rad[0] + (rad[1] - rad[0]) * f; let a, b; if (c) { a = F.normals[i]; b = F.binormals[i]; } else { const d = pts[1].clone().sub(pts[0]).normalize(); a = V(d.y, -d.x, .3).cross(d).normalize(); b = d.clone().cross(a); } ring.push(Array.from({length: sides}, (_, k) => { const t = k / sides * 6.28318, q = r * (star ? 1 + star * (k % 2 ? 1 : -1) : 1); return o.clone().addScaledVector(a, Math.cos(t) * q).addScaledVector(b, Math.sin(t) * q); })); }
  const t = (a, b, d) => P.push(a.x, a.y, a.z, b.x, b.y, b.z, d.x, d.y, d.z); for (let i = 0; i < n; i++) for (let k = 0; k < sides; k++) { const a = ring[i][k], b = ring[i][(k + 1) % sides], d = ring[i + 1][(k + 1) % sides], e = ring[i + 1][k]; t(a, b, d); t(a, d, e); } if (cap) { const o = ring[n].reduce((s, v) => s.add(v), V()).multiplyScalar(1 / sides); for (let k = 0; k < sides; k++) t(ring[n][k], ring[n][(k + 1) % sides], o); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  if (star) g.computeVertexNormals(); else { const w = K.weld(g); g.setAttribute('normal', w); } return g; };
// smooth normals for an unindexed mesh
K.weld = g => { g.computeVertexNormals(); const p = g.attributes.position, n = g.attributes.normal, m = new Map(), k = i => `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`; for (let i = 0; i < p.count; i++) { const q = k(i), v = m.get(q) || m.set(q, V()).get(q); v.x += n.getX(i); v.y += n.getY(i); v.z += n.getZ(i); } const o = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const v = m.get(k(i)), l = v.length() || 1; o[i * 3] = v.x / l; o[i * 3 + 1] = v.y / l; o[i * 3 + 2] = v.z / l; } return new T.BufferAttribute(o, 3); };

/* the shared surface shader */
const PATTERN = `
float ty=floor(vF.z+.001),sd=fract(vF.z+.001);vec2 f=vF.xy;float hB=0.,aB=0.,mt_=0.,ro_=.86;vec3 em_=vec3(0.);
float far_=smoothstep(26.,75.,-mvz);
#define FADE(k) (1.-smoothstep(.28,.75,k))
if(ty<.5){float g=fb(vec2(wP.x+wP.z*.8,wP.y*1.1+wP.z*.35)*3.2),st=fb(vec2((wP.x+wP.z)*9.,wP.y*1.6));diffuseColor.rgb*=.80+.27*g+.13*st;hB=g*.03+st*.01;aB=1.;}
else if(ty<1.5){float u=f.x/.115,v=f.y/.17+.5*step(.5,fract(floor(u)*.5));float k=FADE(fwidth(u)),k2=FADE(fwidth(v));float c=abs(sin(u*3.14159)),r=fract(v);float id=h2(vec2(floor(u),floor(v)));diffuseColor.rgb*=mix(1.,.62+.42*c,k)*mix(1.,.80+.32*smoothstep(0.,.22,r),k2)*(.80+.36*mix(.5,id,k));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.10,.075,.05),smoothstep(.62,.86,fb(wP.xz*1.7))*.45);hB=(c*.030+r*.014)*k;aB=1.;ro_=.8;}
else if(ty<2.5){float u=f.x/.085;float k=FADE(fwidth(u));float c=sin(u*6.28318);float sh=floor(f.x/.62);diffuseColor.rgb*=.86+.22*h2(vec2(sh,floor(f.y/1.1)))+.10*c*k;float ru=smoothstep(.50,.74,fb(vec2(f.x*2.2+sd*31.,f.y*.9)+sh*3.));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.115,.05)*(.7+.6*vn(f*9.)),ru*.8);diffuseColor.rgb*=1.-.35*FADE(fwidth(f.x/.62))*(1.-smoothstep(0.,.02,abs(fract(f.x/.62)-.5)*-.62+.31));hB=c*.013*k;aB=1.;ro_=mix(.42,.9,ru);mt_=.35*(1.-ru);}
else if(ty<3.5){vec2 b=vec2(f.x/.15,f.y/.056);b.x+=.5*mod(floor(b.y),2.);float k=FADE(fwidth(b.y));vec2 q=fract(b);float mo=min(smoothstep(0.,.08,min(q.x,1.-q.x)),smoothstep(0.,.18,min(q.y,1.-q.y)));float id=h2(floor(b));diffuseColor.rgb*=.78+.34*mix(.5,id,k)+.12*vn(wP.xy*2.+wP.z);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.46,.40,.34),(1.-mo)*.62*k);hB=mo*.010*k;aB=1.;}
else if(ty<4.5){float u=f.x/.11;float k=FADE(fwidth(u));float id=h2(vec2(floor(u),2.));float gr=fb(vec2(f.x*26.,f.y*2.4+id*9.));diffuseColor.rgb*=(.74+.32*id+.26*(gr-.5))*mix(1.,.55+.45*smoothstep(0.,.09,min(fract(u),1.-fract(u))),k);hB=gr*.008;aB=1.;}
else if(ty<5.5){vec2 b=vec2(f.x/.27,f.y/.13);b.x+=.5*mod(floor(b.y),2.)+.21*h2(vec2(floor(b.y),1.));float k=FADE(fwidth(b.y));vec2 q=fract(b);float mo=min(smoothstep(0.,.05,min(q.x,1.-q.x)),smoothstep(0.,.10,min(q.y,1.-q.y)));float id=h2(floor(b));float g=fb(wP.xy*5.+wP.z*3.);diffuseColor.rgb*=(.72+.36*mix(.5,id,k)+.30*(g-.4))*mix(1.,.62+.38*mo,k);hB=mo*.012*k+g*.012;aB=1.;}
else if(ty<6.5){ro_=.72;float g=vn(wP.xz*7.+wP.y*5.);diffuseColor.rgb*=.86+.26*g;}
else if(ty<7.5){vec2 b=vec2(f.x/(.40+.16*sd),f.y/.40);vec2 id=floor(b),q=fract(b);float wd=.20+.18*fract(sd*7.);float k=FADE(fwidth(b.x)*1.2);float w=smoothstep(wd,wd-.05,abs(q.x-.5))*smoothstep(.30,.26,abs(q.y-.50));w=mix(4.*wd*.30,w,k);float n=h2(id+sd*91.);float sl=smoothstep(.055,.03,abs(q.y-.03))*k;vec3 wall=diffuseColor.rgb*(.86+.2*fb(wP.xy*.9+wP.z))*(1.-.25*sl);vec3 gl=mix(vec3(.045,.075,.10),vec3(.20,.30,.36),n*.7+.3*q.y);diffuseColor.rgb=mix(wall,gl,w);ro_=mix(.85,.14,w);mt_=w*.25;hB=-w*.03*k;aB=1.;em_=vec3(1.,.58,.22)*w*step(.52,n)*(.5+.9*h2(id+3.))*night*mix(.55,1.,k);}
else if(ty<8.5){mt_=1.;ro_=.26+.2*sd;}
else if(ty<9.5){ro_=.22+.7*sd;}
else if(ty<10.5){em_=diffuseColor.rgb*(.25+4.5*night);}
else if(ty<11.5){ro_=.10;mt_=.2;vec3 gl=diffuseColor.rgb;diffuseColor.rgb=mix(gl,vec3(.42,.20,.06),night*.7);em_=vec3(1.,.50,.15)*night*step(.28,sd)*1.15*(.6+.7*sd);}
else if(ty<14.5){vec2 b=vec2(f.x/.10,f.y/.075);b.x+=.5*mod(floor(b.y),2.);float k=FADE(fwidth(b.y));float id=h2(floor(b));float r=fract(b.y);diffuseColor.rgb*=(.74+.42*mix(.5,id,k))*mix(1.,.72+.36*r,k);hB=r*.008*k;aB=1.;ro_=.6;}
else if(ty<15.5){float w=sin(f.x*5.+1.7*sin(f.y*4.2));float k=FADE(fwidth(f.x*5.)*.6);float s=smoothstep(-.12,.12,w);vec2 c=fract(f*22.);diffuseColor.rgb=mix(diffuseColor.rgb*.75,mix(vec3(.09,.085,.09),diffuseColor.rgb,s),k)*(.88+.14*h2(floor(f*22.)));ro_=.7;}
else if(ty<16.5){diffuseColor.rgb*=.8+.4*fb(wP.xz*6.);ro_=.93;}
else if(ty<17.5){vec2 cp=wP.xz*1.9+.3*vec2(vn(wP.xz*3.),vn(wP.zx*3.)),ci=floor(cp),cf=fract(cp);float c1=9.,c2=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g2=vec2(x,y);float d=length(g2+vec2(h2(ci+g2),h2(ci+g2+17.3))*.8+.1-cf);if(d<c1){c2=c1;c1=d;}else if(d<c2)c2=d;}float cr=smoothstep(.012,.075,c2-c1);diffuseColor.rgb*=mix(.36,1.,cr)*(.82+.32*fb(wP.xz*3.));hB=cr*.03;aB=1.;}
else if(ty<18.5){float g=fb(vec2(f.x*30.,f.y*3.));diffuseColor.rgb*=.62+.7*g;hB=g*.03;aB=1.;}
else{vec2 b=f/.13;vec2 q=fract(b)-.5;float k=FADE(fwidth(b.x));float a=atan(q.y,q.x),r=length(q);float p=smoothstep(.02,-.02,r-.22-.11*cos(a*4.))-smoothstep(.02,-.02,r-.09)+smoothstep(.04,.0,abs(max(abs(q.x),abs(q.y))-.44));diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.22,.36,.72),clamp(p,0.,1.)*k*.85+(1.-k)*.35);ro_=.22;}
`;
K.surface = (o = {}) => { const m = new T.MeshStandardMaterial({vertexColors: true, roughness: .86, side: T.DoubleSide, envMapIntensity: .55, ...o});
  m.onBeforeCompile = s => { Object.assign(s.uniforms, K.U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 fu;varying vec3 vF;varying vec3 wP;varying float mvz;').replace('#include <project_vertex>', '#include <project_vertex>\nvF=fu;mvz=mvPosition.z;vec4 wq=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwq=instanceMatrix*wq;\n#endif\nwP=(modelMatrix*wq).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vF;varying vec3 wP;varying float mvz;uniform float night;' + K.NOISE)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + PATTERN).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=ro_;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=mt_;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif(aB>0.){vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1);vec3 g=sign(dt)*(dFdx(hB)*r1+dFdy(hB)*r2);normal=normalize(abs(dt)*normal-(1.-far_)*g);}')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=em_;'); }; return m; };
K.solid = K.surface();
K.std = (c, o) => new T.MeshStandardMaterial({color: c, roughness: .5, envMapIntensity: .8, ...o});
K.put = (g, m, x = 0, y = 0, z = 0, into, cast = true) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; into.add(o); return o; };
K.rrect = (w, h, r, S = T.Shape) => { const s = new S(), x = w / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y); return s; };
K.ext = (sh, d, b = .03) => { const g = new T.ExtrudeGeometry(sh, {depth: d - 2 * b, bevelThickness: b, bevelSize: b, bevelSegments: 4, curveSegments: 10}); g.translate(0, 0, b); return g; };
// a pointed or round arch panel, unit width, standing on y=0
K.arch = (h, pointed) => { const s = new T.Shape(); s.moveTo(-.5, 0); s.lineTo(.5, 0); s.lineTo(.5, h); if (pointed) { s.quadraticCurveTo(.46, h + .55, 0, h + .95); s.quadraticCurveTo(-.46, h + .55, -.5, h); } else s.absarc(0, h, .5, 0, Math.PI); s.lineTo(-.5, 0); const g = new T.ExtrudeGeometry(s, {depth: 1, bevelEnabled: false, curveSegments: 10}); g.translate(0, 0, -.5); return nonIx(g); };
})();
