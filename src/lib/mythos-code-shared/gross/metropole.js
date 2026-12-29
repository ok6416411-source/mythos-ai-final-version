import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
// Nordhafen: Insel mit Raster aus Straßen, zwei Hochhausgruppen, Park und Hafen. Häuser sind Prismen; alles Feine
// (Fenster mit Tiefe, Räume dahinter, Gesimse, Läden) rechnet der Fassaden-Shader in echten Metern.
export const BX = 74, BZ = 62, SX = 20, SZ = 16, NX = 12, NZ = 14; // Blockabstand, Straßenbreite, Anzahl
export const W = NX * BX, D = NZ * BZ, RAND = 34;
const rnd = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const istPark = (i, j) => (i === 5 || i === 6) && j >= 5 && j <= 8, istPlatz = (i, j) => i === 3 && j === 10;

/** Prisma mit beliebigem Grundriss (gegen den Uhrzeigersinn, von oben gesehen). a1 = Meter auf der Wand + Wandgröße, a2 = Stil, Saat, Sockelhöhe. */
function prisma(out, pts, y0, y1, stil, saat, dach = 9, eng = 1) {
  const n = pts.length, cx = pts.reduce((a, p) => a + p[0], 0) / n, cz = pts.reduce((a, p) => a + p[1], 0) / n, oben = pts.map((p) => [cx + (p[0] - cx) * eng, cz + (p[1] - cz) * eng]), H = y1 - y0;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n], c = oben[(i + 1) % n], d = oben[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L, o = out.p.length / 3;
    out.p.push(a[0], y0, a[1], b[0], y0, b[1], c[0], y1, c[1], d[0], y1, d[1]); for (let k = 0; k < 4; k++) { out.n.push(nx, 0, nz); out.s.push(stil, saat, y0); }
    out.a.push(0, 0, L, H, L, 0, L, H, L, H, L, H, 0, H, L, H); out.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  if (dach >= 0) { const o = out.p.length / 3, r = Math.max(...oben.map((p) => Math.hypot(p[0] - cx, p[1] - cz))); out.p.push(cx, y1, cz); out.n.push(0, 1, 0); out.a.push(0, 0, r, r); out.s.push(dach, saat, y1); oben.forEach((p) => { out.p.push(p[0], y1, p[1]); out.n.push(0, 1, 0); out.a.push(1, 0, r, r); out.s.push(dach, saat, y1); }); for (let i = 0; i < n; i++) out.i.push(o, o + 1 + i, o + 1 + ((i + 1) % n)); }
}
const neu = () => ({ p: [], n: [], a: [], s: [], i: [] });
const geo = (o) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(o.n, 3)); g.setAttribute("a1", new THREE.Float32BufferAttribute(o.a, 4)); g.setAttribute("a2", new THREE.Float32BufferAttribute(o.s, 3)); g.setIndex(o.i); g.computeBoundingSphere(); return g; };
const recht = (x, z, b, t) => [[x - b, z + t], [x + b, z + t], [x + b, z - t], [x - b, z - t]];
const acht = (x, z, b, t, f) => [[x - b + f, z + t], [x + b - f, z + t], [x + b, z + t - f], [x + b, z - t + f], [x + b - f, z - t], [x - b + f, z - t], [x - b, z - t + f], [x - b, z + t - f]];
const rund = (x, z, r, n = 20) => Array.from({ length: n }, (_, i) => { const w = (i / n) * 6.28319; return [x + Math.cos(w) * r, z - Math.sin(w) * r]; });

export function fassadenMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.85, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 a1;attribute vec3 a2;varying vec4 vA;flat varying vec3 vS;varying vec3 vWelt;varying vec3 vWn;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvA=a1;vS=a2;vWelt=(modelMatrix*vec4(position,1.)).xyz;vWn=normal;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
varying vec4 vA;flat varying vec3 vS;varying vec3 vWelt;varying vec3 vWn;
float h1(float n){return fract(sin(n)*43758.5453);} float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float stufe(float a,float x,float w){return clamp((x-a)/w+.5,0.,1.);} float kasten(vec2 p,vec2 a,vec2 b,vec2 w){return stufe(a.x,p.x,w.x)*stufe(-b.x,-p.x,w.x)*stufe(a.y,p.y,w.y)*stufe(-b.y,-p.y,w.y);}
vec3 gFarbe;float gRauh,gMetall,gAo;vec2 gKipp;vec3 gLeucht;
vec3 raum(vec2 p,vec2 gr,vec3 d,float s){ // Zimmer hinter der Scheibe: Strahl gegen einen Kasten, 5 m tief
 float T=5.;vec2 e=vec2(d.x>0.?gr.x:0.,d.y>0.?gr.y:0.);vec3 t=vec3((e-p)/(d.xy+vec2(1e-5)),T/d.z);float q=min(t.x,min(t.y,t.z));vec3 h=vec3(p,0.)+d*q;
 vec3 wand=mix(vec3(.62,.56,.47),mix(vec3(.42,.50,.55),vec3(.68,.62,.55),h1(s*7.1)),h1(s*3.7));float an=step(.70,h1(s*5.3));vec3 c;
 if(q==t.y)c=d.y>0.?vec3(.78)+an*vec3(1.6,1.25,.8)*smoothstep(.9,.2,abs(h.z-2.2)):vec3(.24,.18,.13);else if(q==t.z){c=wand*.8;float m=step(h.y,gr.y*.42)*step(fract(h.x*.55+h1(s)),.62);c=mix(c,vec3(.17,.14,.13)*(1.+h1(s*9.)),m);}else c=wand*.62;
 return c*(.10+.30*exp(-h.z*.55)+an*vec3(.75,.58,.36));}
void fassade(){
 float st=vS.x,sa=vS.y;vec2 p=vA.xy;float B=vA.z,H=vA.w;gKipp=vec2(0.);gLeucht=vec3(0.);gMetall=0.;gRauh=.88;gAo=mix(.42,1.,smoothstep(0.,34.,vWelt.y));
 float gross=vn2(vWelt.xz*.21+vWelt.y*.17)*.5+vn2(vec2(vWelt.x+vWelt.z,vWelt.y*.35)*1.1)*.5;
 if(st>8.5){ // Dächer: Kies, Platten, dunkle Ränder
  float k=vn2(vWelt.xz*7.)*.5+vn2(vWelt.xz*.35);vec3 c=mix(vec3(.30,.29,.28),vec3(.47,.45,.42),k*.7+h1(sa*3.1)*.3);vec2 f=abs(fract(vWelt.xz/6.)-.5);c*=1.-.18*smoothstep(.012,.0,.5-max(f.x,f.y)-.004);
  c*=mix(.72,1.,smoothstep(1.,.86,vA.x));gFarbe=c;gRauh=.96;return;}
 vec3 V=normalize(vWelt-cameraPosition),N=normalize(vWn),T=normalize(cross(vec3(0,1,0),N));vec3 d=vec3(dot(V,T),V.y,max(.06,-dot(V,N)));
 // Stil: Fensterachse, Geschosshöhe, Fensterausschnitt, Wandfarbe
 vec2 z=vec2(3.1,3.5),a=vec2(.23,.20),b=vec2(.77,.80);vec3 wand,rahm;float glas=0.;float t=h1(sa*1.7);
 if(st<.5){wand=mix(vec3(.40,.17,.12),vec3(.50,.29,.20),t);rahm=vec3(.68,.62,.53);z=vec2(2.9,3.4);a=vec2(.27,.20);b=vec2(.73,.80);}
 else if(st<1.5){wand=mix(vec3(.66,.58,.46),vec3(.53,.49,.43),t);rahm=vec3(.74,.68,.58);z=vec2(2.7,3.7);a=vec2(.24,.14);b=vec2(.76,.84);}
 else if(st<2.5){wand=mix(vec3(.62,.63,.62),vec3(.70,.66,.60),t);rahm=vec3(.33,.35,.37);z=vec2(3.6,3.6);a=vec2(.09,.26);b=vec2(.91,.86);}
 else if(st<3.5){wand=mix(vec3(.10,.14,.17),vec3(.17,.17,.16),t);rahm=wand*1.3;z=vec2(1.65,3.9);a=vec2(.025,.02);b=vec2(.975,.80);glas=1.;}
 else if(st<4.5){wand=mix(vec3(.75,.74,.71),vec3(.55,.60,.63),t);rahm=vec3(.80);z=vec2(1.5,3.8);a=vec2(.035,.24);b=vec2(.965,.985);glas=1.;}
 else{gFarbe=(st<5.5?vec3(.60,.55,.47):st<6.5?vec3(.33,.34,.35):vec3(.72,.70,.66))*(.82+gross*.3);gRauh=.8;return;} // Gesimse, Technik, Kanten
 float erd=(vS.z<.5&&p.y<4.8)?1.:0.;float nX=max(1.,floor(B/z.x+.5)),nY=max(1.,floor((H-(vS.z<.5?4.8:0.))/z.y+.35));vec2 g=vec2(B/nX,(H-(vS.z<.5?4.8:0.))/nY);vec2 q=p-vec2(0.,vS.z<.5?4.8:0.);
 if(erd>.5){g=vec2(B/max(1.,floor(B/5.4+.5)),4.8);q=p;a=vec2(.07,.06);b=vec2(.93,.70);}
 vec2 id=floor(q/g),f=fract(q/g),fw=max(fwidth(q/g),vec2(1e-4));float fern=smoothstep(.35,1.1,max(fw.x,fw.y)*1.6);float s=h2(id+vec2(sa*17.,sa*5.)+floor(N.xz*3.)*7.);
 vec3 mauer=wand*(.80+.36*gross);if(st<.5){vec2 z2=p/vec2(.26,.085);z2.x+=.5*mod(floor(z2.y),2.);vec2 zf=fract(z2);float fug=max(step(zf.x,.06),step(zf.y,.14)),nah=1.-smoothstep(.3,1.2,fwidth(z2.y));mauer*=mix(1.,.86+.28*h2(floor(z2)),nah);mauer=mix(mauer,vec3(.52,.46,.40),fug*.5*nah);}
 else if(st<2.5){vec2 z2=p/vec2(1.8,.9);z2.x+=.5*mod(floor(z2.y),2.);vec2 e=abs(fract(z2)-.5);mauer*=1.-.16*smoothstep(.47,.495,max(e.x,e.y))*(1.-smoothstep(.1,.5,fwidth(z2.y)));}
 mauer*=1.-.24*smoothstep(.9,0.,f.y*g.y)*vn2(vec2(p.x*2.2,p.y*.22))*(1.-glas); // Laufspuren unter den Bänken
 vec2 lo=a*g,hi=b*g,m=f*g;float in0=kasten(f,a,b,fw*1.3);
 float tief=glas>.5?.07:.30;vec2 k=m+d.xy/d.z*tief;float in1=kasten(k,lo,hi,fw*g*1.3);
 vec3 laib=mauer*(m.y<lo.y+.02?1.2:.62);vec2 pf=glas>.5?vec2(.03):vec2(.075);float sch=kasten(k,lo+pf,hi-pf,fw*g*1.3);if(glas<.5){vec2 mi=(lo+hi)*.5;sch*=1.-(1.-stufe(.028,abs(k.x-mi.x),fw.x*g.x*1.4))*step(st,1.5);sch*=1.-(1.-stufe(.03,abs(k.y-mix(lo.y,hi.y,st<1.5?.52:.7)),fw.y*g.y*1.4));}
 vec3 gl=erd>.5?raum(k,g,d,s+sa)*1.5+step(.35,s)*vec3(.18,.13,.07):raum(k,g,d,s+sa);
 float vor=step(.62,h1(s*31.));float roll=mix(lo.y,hi.y,.35+.6*h1(s*13.));if(erd<.5&&vor>.5)gl=mix(gl,vec3(.50,.47,.41)*(.5+.5*h1(s*3.)),smoothstep(roll-.02,roll+.02,k.y)*.9);
 float fr=pow(1.-clamp(d.z,0.,1.),4.);float sp=glas>.5?mix(.52,.96,fr):mix(.20,.92,fr);
 vec3 ton=st>2.5&&st<3.5?mix(vec3(.62,.80,.86),vec3(.90,.78,.58),step(.72,t)):vec3(.86,.93,.96);
 float on=in0*in1*sch;gFarbe=mix(mauer,rahm*.8,in0*in1);gFarbe=mix(gFarbe,laib,in0*(1.-in1));
 if(erd>.5){float mk=stufe(3.42,p.y,fw.y*4.8)*stufe(-4.3,-p.y,fw.y*4.8);vec3 mc=.5+.42*cos(6.283*(h1(sa*3.+id.x*.37)+vec3(0.,.33,.62)));gFarbe=mix(gFarbe,mix(mc,vec3(.16),.35)*.75,mk);}
 gFarbe=mix(gFarbe,ton*sp,on);gMetall=on*.96;gRauh=mix(gRauh,.045,on);gLeucht=gl*(1.-sp)*on*.9;
 gKipp=on*(vec2(h1(s*17.3),h1(s*23.9))-.5)*(glas>.5?.028:.05);
 // Fern: gemittelte Fassade statt Flimmern
 float ant=(b.x-a.x)*(b.y-a.y)*.86;gFarbe=mix(gFarbe,mix(mauer,ton*sp,ant),fern);gMetall=mix(gMetall,ant*.9,fern);gRauh=mix(gRauh,mix(.8,.16,ant),fern);gLeucht=mix(gLeucht,vec3(.055,.05,.045)*ant,fern);gKipp*=1.-fern;
 if(erd<.5&&glas<.5){float ge=stufe(.16,mod(q.y,g.y),fw.y*g.y);float jed=step(mod(id.y,5.),.5);gFarbe=mix(gFarbe,rahm*.92,(1.-ge)*jed*(1.-fern));}
}`)
      .replace("#include <map_fragment>", "fassade();diffuseColor.rgb=gFarbe;").replace("#include <roughnessmap_fragment>", "float roughnessFactor=gRauh;").replace("#include <metalnessmap_fragment>", "float metalnessFactor=gMetall;")
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nif(abs(vWn.y)<.5){vec3 tw=normalize(cross(vec3(0,1,0),normalize(vWn)));normal=normalize(normal+(viewMatrix*vec4(tw*gKipp.x+vec3(0,1,0)*gKipp.y,0.)).xyz);}")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance+=gLeucht;").replace("#include <aomap_fragment>", "reflectedLight.indirectDiffuse*=gAo;reflectedLight.indirectSpecular*=mix(gAo,1.,.55);");
  };
  return m;
}

function bodenMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW2;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvW2=(modelMatrix*vec4(position,1.)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 vW2;float hb(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float vb(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hb(i),hb(i+vec2(1,0)),f.x),mix(hb(i+vec2(0,1)),hb(i+vec2(1,1)),f.x),f.y);}
float lin(float x,float b,float w){return clamp((b-abs(x))/w+.5,0.,1.);}`).replace("#include <map_fragment>", `
 vec2 P=vW2.xz+vec2(${(W / 2).toFixed(1)},${(D / 2).toFixed(1)}),Z=vec2(${BX}.,${BZ}.),S=vec2(${SX}.,${SZ}.)*.5,i=floor(P/Z+.5),o=P-i*Z;vec2 w=max(fwidth(P),vec2(.02));vec3 c;
 bool sx=abs(o.x)<S.x,sz=abs(o.y)<S.y;float n=vb(P*.7)*.5+vb(P*5.)*.25+vb(P*23.)*.25;c=vec3(.125,.128,.135)*(.72+.6*n);
 vec2 fl=floor(P/vec2(9.,5.));c*=1.-.22*step(.86,hb(fl))*step(.1,fract(P.x/9.));c*=1.-.10*smoothstep(.9,0.,abs(abs(fract(o.x/3.6)-.5)-.24)*3.6);
 vec3 weis=vec3(.70,.70,.66)*(.75+.4*n),gelb=vec3(.72,.50,.12)*(.8+.3*n);vec2 frei=vec2(S.x+5.4,S.y+5.4);
 if(sx&&abs(o.y)>S.y){c=mix(c,gelb,max(lin(o.x-.18,.07,w.x),lin(o.x+.18,.07,w.x))*step(frei.y,abs(o.y)));c=mix(c,weis,lin(abs(o.x)-3.9,.07,w.x)*step(fract(P.y/6.),.5)*step(frei.y,abs(o.y)));
  float q=abs(o.y)-S.y;c=mix(c,weis,step(.8,q)*step(q,4.)*lin(fract(o.x/1.25)-.5,.26,w.x/1.25)*step(abs(o.x),S.x-.7));c=mix(c,weis,lin(q-5.,.2,w.y)*step(0.,o.x*sign(o.y))*step(abs(o.x),S.x-.6));}
 if(sz&&abs(o.x)>S.x){c=mix(c,weis,lin(o.y,.07,w.y)*step(fract(P.x/6.),.5)*step(frei.x,abs(o.x)));float q=abs(o.x)-S.x;c=mix(c,weis,step(.8,q)*step(q,4.)*lin(fract(o.y/1.25)-.5,.26,w.y/1.25)*step(abs(o.y),S.y-.7));}
 if(!sx&&!sz){vec2 pl=fract(P/1.5);float fu=max(lin(pl.x,.012,w.x),lin(pl.y,.012,w.y));c=vec3(.40,.385,.36)*(.78+.42*n)*(.93+.12*hb(floor(P/1.5)));c*=1.-.3*fu;}
 diffuseColor.rgb=c;`).replace("#include <aomap_fragment>", "reflectedLight.indirectDiffuse*=.62;reflectedLight.indirectSpecular*=.4;");
  };
  return m;
}

export function stadt(scene, { saat = 4177 } = {}) {
  const r = rnd(saat), haeuser = [], teile = new Map(), detail = { tank: [], klima: [], mast: [], baum: [], lampe: [], huette: [] }, anker = [], ruhe = [];
  const topf = (x, z) => { const k = ((x + W / 2) / (BX * 2) | 0) + "," + ((z + D / 2) / (BZ * 2) | 0); if (!teile.has(k)) teile.set(k, neu()); return teile.get(k); };
  const kern = (x, z) => Math.max(Math.exp(-((x + 150) ** 2 + (z + 190) ** 2) / 26000), 0.86 * Math.exp(-((x - 190) ** 2 + (z - 170) ** 2) / 21000));
  const kiste = (x, z, b, t, h) => { haeuser.push({ x, z, b, t, h }); };
  const dach = (o, x, z, b, t, y, saat, spitz) => { // Brüstung, Technik, Wassertank, Antenne
    const d = 0.35, hb = 1.05; prisma(o, recht(x, z + t - d / 2, b, d / 2), y, y + hb, 5, saat, 5); prisma(o, recht(x, z - t + d / 2, b, d / 2), y, y + hb, 5, saat, 5); prisma(o, recht(x - b + d / 2, z, d / 2, t - d), y, y + hb, 5, saat, 5); prisma(o, recht(x + b - d / 2, z, d / 2, t - d), y, y + hb, 5, saat, 5);
    if (b > 5 && t > 5) { const hx = x + (r() - 0.5) * b * 0.7, hz = z + (r() - 0.5) * t * 0.7; prisma(o, recht(hx, hz, 2.2, 1.7), y, y + 3, 7, saat, 9); for (let q = 0; q < 2 + r() * 3; q++) detail.klima.push([x + (r() - 0.5) * b * 1.5, y, z + (r() - 0.5) * t * 1.5, r() * 3.14, 0.8 + r() * 0.7]); if (r() < 0.42 && !spitz && y < 95) detail.tank.push([x - Math.sign(hx - x || 1) * b * 0.45, y, z - Math.sign(hz - z || 1) * t * 0.45, r() * 6, 0.9 + r() * 0.35]); }
    if (spitz || (y > 80 && r() < 0.6)) detail.mast.push([x, y, z, 0, y > 120 ? 1.7 : 1]);
  };
  const haus = (x, z, b, t) => {
    const o = topf(x, z), k = kern(x, z), saat = r() * 97, wurf = r(); let h = 15 + 26 * r() + k * (46 + 118 * Math.pow(r(), 1.15)); if (k < 0.12) h = 12 + 24 * r();
    let stil = h > 78 ? (wurf < 0.4 ? 3 : wurf < 0.62 ? 4 : wurf < 0.84 ? 1 : 2) : wurf < 0.4 ? 0 : wurf < 0.68 ? 1 : wurf < 0.92 ? 2 : 4;
    const kante = (y, bb, tt, a = 0.45, hh = 0.7) => prisma(o, recht(x, z, bb + a, tt + a), y, y + hh, 5, saat, 5);
    if (stil === 3 && b > 9 && t > 9 && r() < 0.5) { const f = Math.min(b, t) * 0.3; prisma(o, acht(x, z, b, t, f), 0, h, 3, saat, 9); kiste(x, z, b, t, h); prisma(o, acht(x, z, b * 0.62, t * 0.62, f * 0.6), h, h + 7, 6, saat, 9); kiste(x, z, b * 0.62, t * 0.62, h + 7); detail.mast.push([x, h + 7, z, 0, 1.6]); ruhe.push([x, h + 7, z]); return; }
    if ((stil === 1 || stil === 0) && h > 44) { // Art déco: Rücksprünge mit Gesims, oben schlank
      const n = h > 100 ? 4 : h > 66 ? 3 : 2; let y = 0, bb = b, tt = t; for (let q = 0; q < n; q++) { const hs = h * [[0.62, 0.38], [0.46, 0.32, 0.22], [0.38, 0.28, 0.2, 0.14]][n - 2][q], letzt = q === n - 1; prisma(o, recht(x, z, bb, tt), y, y + hs, stil, saat, 9); y += hs; kante(y - 0.7, bb, tt, 0.55, 0.9); if (!letzt) dach(o, x, z, bb, tt, y, saat, false); kiste(x, z, bb, tt, y); if (letzt) { dach(o, x, z, bb, tt, y, saat, n > 2); if (n === 4) { prisma(o, recht(x, z, bb * 0.5, tt * 0.5), y, y + 9, 7, saat, 9, 0.35); kiste(x, z, bb * 0.4, tt * 0.4, y + 9); } ruhe.push([x, y, z]); } bb *= 0.74; tt *= 0.74; } return;
    }
    prisma(o, recht(x, z, b, t), 0, h, stil, saat, 9); kiste(x, z, b, t, h); if (stil < 3) { kante(4.45, b, t, 0.3, 0.4); kante(h - 0.8, b, t, stil < 2 ? 0.75 : 0.2, 0.9); } else if (r() < 0.5) kante(h, b, t, -0.2, 2.6); dach(o, x, z, b, t, h, saat, h > 110); if (h > 55) ruhe.push([x, h, z]);
    if (stil === 2 && h < 70) for (let y = 4.8 + 3.6; y < h - 4; y += 3.6) if (r() < 0.8) prisma(o, recht(x + (r() < 0.5 ? -1 : 1) * b * 0.45, z + t + 0.6, b * 0.32, 0.6), y, y + 0.95, 7, saat, 5); // Balkone
  };
  const gehweg = neu(), gruen = [];
  for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
    const cx = (i + 0.5) * BX - W / 2, cz = (j + 0.5) * BZ - D / 2, hb = (BX - SX) / 2, ht = (BZ - SZ) / 2; prisma(gehweg, recht(cx, cz, hb, ht), 0, 0.16, 5, 1, 5);
    if (istPark(i, j)) { gruen.push([cx, cz]); for (let q = 0; q < 26; q++) { const x = cx + (r() - 0.5) * (BX - SX - 4), z = cz + (r() - 0.5) * (BZ - SZ - 4); if (Math.abs(x - (6 * BX - W / 2)) > 13 || r() < 0.2) detail.baum.push([x, 0.2, z, r() * 6.28, 1 + r() * 0.75]); } continue; }
    if (istPlatz(i, j)) { const o = topf(cx, cz); prisma(o, rund(cx, cz, 15), 0, 158, 4, 12.3, 9, 0.8); kiste(cx, cz, 11.5, 11.5, 158); prisma(o, rund(cx, cz, 16.2), 150, 153, 7, 3, 7); prisma(o, rund(cx, cz, 7), 158, 170, 6, 3, 9, 0.2); detail.mast.push([cx, 166, cz, 0, 2.6]); ruhe.push([cx + 8, 158, cz]); for (let q = 0; q < 12; q++) { const w = q / 12 * 6.283; detail.baum.push([cx + Math.cos(w) * 22.5, 0.2, cz + Math.sin(w) * 19.5, w, 0.9]); } continue; }
    // Block in Grundstücke teilen, Fassaden bündig zur Straße, dazwischen schmale Höfe
    const teileX = kern(cx, cz) > 0.45 ? (r() < 0.55 ? 1 : 2) : 2 + (r() < 0.35 ? 1 : 0), teileZ = kern(cx, cz) > 0.45 && teileX === 1 && r() < 0.6 ? 1 : 2, innen = 3.2;
    let x0 = cx - hb + innen; const bx = (2 * hb - 2 * innen) / teileX, bz = (2 * ht - 2 * innen) / teileZ; for (let a = 0; a < teileX; a++) for (let c = 0; c < teileZ; c++) haus(x0 + (a + 0.5) * bx, cz - ht + innen + (c + 0.5) * bz, bx / 2 - 0.02 - (r() < 0.3 ? 1.2 : 0), bz / 2 - (teileZ > 1 ? 0.8 : 0));
    for (let q = 0; q < 6; q++) { const s = q % 2 ? 1 : -1; if (r() < 0.72) detail.baum.push([cx + ((q / 5) - 0.5) * (2 * hb - 9), 0.16, cz + s * (ht - 1.3), r() * 6.28, 0.55 + r() * 0.25]); }
    detail.lampe.push([cx - hb + 0.9, 0.16, cz - ht + 6, Math.PI], [cx + hb - 0.9, 0.16, cz + ht - 6, 0], [cx - hb + 0.9, 0.16, cz + ht - 14, Math.PI], [cx + hb - 0.9, 0.16, cz - ht + 14, 0]);
  }
  const fm = fassadenMaterial(); teile.forEach((o) => { const m = new THREE.Mesh(geo(o), fm); m.name = "Häuser"; m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); });
  const bm = bodenMaterial(), str = new THREE.Mesh(new THREE.PlaneGeometry(W + RAND, D + RAND).rotateX(-Math.PI / 2), bm); str.name = "Straßen"; str.receiveShadow = true; scene.add(str);
  const gw = new THREE.Mesh(geo(gehweg), bm); gw.name = "Gehwege"; gw.receiveShadow = true; scene.add(gw);
  // Kaimauer, Wasser, Hügel, ferne Küste
  const kai = neu(); prisma(kai, recht(0, 0, (W + RAND) / 2 + 1.2, (D + RAND) / 2 + 1.2), -9, -0.02, 7, 2, -1); scene.add(new THREE.Mesh(geo(kai), fm));
  const wm = new THREE.MeshStandardMaterial({ color: "#1d4c5e", roughness: 0.13, metalness: 0.55 }), uz = { value: 0 }; wm.onBeforeCompile = (s) => { s.uniforms.uz = uz; s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vw;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvw=position.xz;"); s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vw;uniform float uz;float we(vec2 p){return sin(p.x*.21+uz*.9)+sin(p.y*.27-uz*.7+p.x*.08)+.6*sin((p.x+p.y)*.55+uz*1.6)+.4*sin((p.x*.7-p.y)*.93-uz*1.9);}").replace("#include <normal_fragment_maps>", "{float e=.5;float a=we(vw);vec2 g=vec2(we(vw+vec2(e,0.))-a,we(vw+vec2(0.,e))-a);normal=normalize((viewMatrix*vec4(-g.x*.10,1.,-g.y*.10,0.)).xyz);}"); };
  const see = new THREE.Mesh(new THREE.CircleGeometry(4200, 48).rotateX(-Math.PI / 2), wm); see.position.y = -4.5; see.name = "Wasser"; scene.add(see);
  const land = []; for (let k = 0; k < 46; k++) { const w = k / 46 * 6.283 + r() * 0.1, d = 1750 + r() * 700, g = new THREE.IcosahedronGeometry(1, 3), hh = 60 + r() * 210 * (0.5 + 0.5 * Math.sin(w * 2 + 1)); const pa = g.attributes.position; for (let v = 0; v < pa.count; v++) { const x = pa.getX(v), y = pa.getY(v), z = pa.getZ(v), q = 1 + 0.22 * Math.sin(x * 5 + k) * Math.cos(z * 6 - k) + 0.1 * Math.sin((x + z) * 13 + k); pa.setXYZ(v, x * q, y * q, z * q); } g.computeVertexNormals(); g.scale(260 + r() * 240, hh, 200 + r() * 160); g.rotateY(-w); g.translate(Math.cos(w) * d, -12, Math.sin(w) * d); land.push(g); }
  const kue = new THREE.Mesh(mergeGeometries(land), new THREE.MeshStandardMaterial({ color: "#5d7550", roughness: 1 })); kue.name = "Küste"; scene.add(kue);
  const drueben = neu(); for (let k = 0; k < 130; k++) { const x = -900 + r() * 1500, z = -1180 - r() * 260, h = 18 + Math.pow(r(), 3) * 150 * Math.exp(-((x + 260) ** 2) / 160000) + r() * 20; prisma(drueben, recht(x, z, 9 + r() * 13, 9 + r() * 12), -4, h, 1 + (r() * 4 | 0), r() * 90, 9); } const dr = new THREE.Mesh(geo(drueben), fm); dr.name = "Andere Seite"; scene.add(dr);
  // Park
  const pg = gruen.map(([x, z]) => new THREE.PlaneGeometry(BX - SX - 5, BZ - SZ - 5).rotateX(-Math.PI / 2).translate(x, 0.2, z)); if (pg.length) { const rasen = new THREE.Mesh(mergeGeometries(pg), new THREE.MeshStandardMaterial({ color: "#5f8a3a", roughness: 1 })); rasen.receiveShadow = true; rasen.name = "Park"; scene.add(rasen); }
  // Wiederholtes: Bäume, Tanks, Klimageräte, Masten, Lampen
  const std = (c, ro = 0.8, me = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: ro, metalness: me, vertexColors: false }), farb = (g, c) => { const f = new THREE.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let q = 0; q < a.length; q += 3) { a[q] = f.r; a[q + 1] = f.g; a[q + 2] = f.b; } g.setAttribute("color", new THREE.BufferAttribute(a, 3)); return g.index ? g.toNonIndexed() : g; };
  const viel = (name, teileG, liste, schatten, tint) => { const g = mergeGeometries(teileG), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), U = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), F = new THREE.Color(), kacheln = new Map();
    liste.forEach((l) => { const k = Math.floor((l[0] + W / 2) / 223) + "," + Math.floor((l[2] + D / 2) / 218); (kacheln.get(k) || kacheln.set(k, []).get(k)).push(l); });
    kacheln.forEach((kl) => { const m = new THREE.InstancedMesh(g, mat, kl.length); kl.forEach((l, k) => { M.compose(P.set(l[0], l[1], l[2]), Q.setFromAxisAngle(U, l[3] || 0), S.setScalar(l[4] || 1)); m.setMatrixAt(k, M); if (tint) m.setColorAt(k, F.setHSL(0.25 + r() * 0.06, 0.1, 0.72 + r() * 0.28)); }); m.name = name; m.castShadow = schatten; m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m); }); };
  const krone = (x, y, z, q, hell) => { const g = new THREE.IcosahedronGeometry(q, 1), pa = g.attributes.position, c = new Float32Array(pa.count * 3), F = new THREE.Color(); for (let v = 0; v < pa.count; v++) { const a = pa.getX(v), b = pa.getY(v), e = pa.getZ(v), k = 1 + 0.20 * Math.sin(a * 5.3 + x * 9) * Math.sin(b * 6.1 + z * 7) * Math.sin(e * 5.7) + 0.12 * Math.sin(a * 13 + b * 11 + e * 12); pa.setXYZ(v, a * k + x, b * k * 0.86 + y, e * k + z); F.setHSL(0.255 - 0.03 * (b / q), 0.5, 0.78 * hell * (0.62 + 0.42 * (b / q * 0.5 + 0.5))); c.set([F.r, F.g, F.b], v * 3); } g.setAttribute("color", new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); return g; };
  viel("Bäume", [farb(new THREE.CylinderGeometry(0.14, 0.24, 3.6, 7).translate(0, 1.8, 0), "#5c4635"), krone(0, 4.9, 0, 1.75, 0.36), krone(1.15, 4.3, 0.4, 1.2, 0.33), krone(-1.05, 4.2, -0.5, 1.25, 0.31), krone(0.1, 4.2, 1.15, 1.1, 0.34)], detail.baum, true, true);
  viel("Tanks", [farb(new THREE.CylinderGeometry(1.75, 1.85, 3.3, 14).translate(0, 4.2, 0), "#7a563a"), farb(new THREE.ConeGeometry(2.05, 1.3, 14).translate(0, 6.5, 0), "#4b4a48"), ...[2.9, 4.2, 5.5].map((y) => farb(new THREE.TorusGeometry(1.84, 0.05, 4, 16).rotateX(1.5708).translate(0, y, 0), "#3a3634")), ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => farb(new THREE.BoxGeometry(0.16, 2.6, 0.16).translate(a * 1.15, 1.3, b * 1.15), "#3f4144"))], detail.tank, true);
  viel("Klima", [farb(new THREE.BoxGeometry(2.1, 1.25, 1.4).translate(0, 0.8, 0), "#b9bcbc"), farb(new THREE.CylinderGeometry(0.5, 0.5, 0.12, 12).translate(0.45, 1.46, 0), "#3b3f42"), farb(new THREE.BoxGeometry(1.9, 0.7, 0.04).translate(0, 0.8, 0.71), "#6c7072"), farb(new THREE.BoxGeometry(2.3, 0.18, 1.6).translate(0, 0.1, 0), "#55595b")], detail.klima, true);
  viel("Masten", [farb(new THREE.CylinderGeometry(0.06, 0.2, 13, 6).translate(0, 6.5, 0), "#c9ccce"), ...[4, 7, 9.5].map((y, k) => farb(new THREE.BoxGeometry(1.8 - k * 0.45, 0.07, 0.07).rotateY(k).translate(0, y, 0), "#aeb2b5")), farb(new THREE.SphereGeometry(0.16, 8, 6).translate(0, 13, 0), "#e2553c")], detail.mast, false);
  viel("Lampen", [farb(new THREE.CylinderGeometry(0.07, 0.11, 7.2, 7).translate(0, 3.6, 0), "#39434a"), farb(new THREE.BoxGeometry(2.3, 0.09, 0.09).translate(1.1, 7.2, 0), "#39434a"), farb(new THREE.BoxGeometry(0.75, 0.12, 0.28).translate(2.1, 7.13, 0), "#e8e2d0")], detail.lampe, false);
  // Verkehr: rechts fahren, an der nächsten Kreuzung weiter, am Rand der Insel wieder von vorn
  const prof = new THREE.Shape(); [[-2.15, 0.35], [-2.2, 0.8], [-1.95, 0.98], [-1.35, 1.04], [-0.75, 1.46], [0.75, 1.48], [1.35, 1.02], [2.05, 0.9], [2.2, 0.62], [2.15, 0.35]].forEach(([a, b], k) => (k ? prof.lineTo(a, b) : prof.moveTo(a, b)));
  const karo = new THREE.ExtrudeGeometry(prof, { depth: 1.62, bevelEnabled: true, bevelSize: 0.09, bevelThickness: 0.09, bevelSegments: 2, steps: 1 }).translate(0, 0, -0.81), scheib = new THREE.Shape(); [[-1.2, 1.05], [-0.7, 1.42], [0.7, 1.43], [1.18, 1.04]].forEach(([a, b], k) => (k ? scheib.lineTo(a, b) : scheib.moveTo(a, b)));
  const rad = (x, z) => farb(new THREE.CylinderGeometry(0.33, 0.33, 0.24, 14).rotateX(1.5708).translate(x, 0.33, z), "#17181a"), autoG = mergeGeometries([farb(karo, "#ffffff"), farb(new THREE.ExtrudeGeometry(scheib, { depth: 1.86, bevelEnabled: false }).translate(0, 0, -0.93), "#10171d"), rad(-1.35, 0.82), rad(1.35, 0.82), rad(-1.35, -0.82), rad(1.35, -0.82), farb(new THREE.BoxGeometry(0.06, 0.16, 1.5).translate(2.24, 0.72, 0), "#fff3d0"), farb(new THREE.BoxGeometry(0.06, 0.14, 1.55).translate(-2.25, 0.76, 0), "#c2261c")].map((g) => { ["uv"].forEach((n) => g.deleteAttribute(n)); return g; }));
  const N = 170, autos = new THREE.InstancedMesh(autoG, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.25 }), N), fahrt = [], FA = ["#d9dadb", "#23272b", "#8f1f1c", "#2b4a78", "#e0a21a", "#f2f0ea", "#53605c", "#e0a21a", "#6d7378"], F = new THREE.Color(); autos.name = "Autos"; autos.castShadow = true; autos.frustumCulled = false;
  for (let k = 0; k < N; k++) { const laengs = r() < 0.55, spur = r() < 0.5 ? 1 : -1, li = laengs ? 1 + (r() * (NX - 1) | 0) : 1 + (r() * (NZ - 1) | 0); fahrt.push({ laengs, spur, fest: laengs ? li * BX - W / 2 + -spur * (r() < 0.5 ? 2.1 : 5.7) : li * BZ - D / 2 + spur * 3.4, s: (r() - 0.5) * (laengs ? D : W), v: 9 + r() * 6 }); autos.setColorAt(k, F.set(FA[(r() * FA.length) | 0])); } scene.add(autos);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), U = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), E = new THREE.Vector3(1, 1, 1);
  // Raster für schnelle Nachbarschaft
  const Z = 40, gitter = new Map(); haeuser.forEach((h) => { for (let a = Math.floor((h.x - h.b) / Z); a <= Math.floor((h.x + h.b) / Z); a++) for (let b = Math.floor((h.z - h.t) / Z); b <= Math.floor((h.z + h.t) / Z); b++) { const k = a * 1000 + b; if (!gitter.has(k)) gitter.set(k, []); gitter.get(k).push(h); } });
  const leer = [], bei = (x, z, w = 0) => { if (!w) return gitter.get(Math.floor(x / Z) * 1000 + Math.floor(z / Z)) || leer; const s = new Set(); for (let a = Math.floor((x - w) / Z); a <= Math.floor((x + w) / Z); a++) for (let b = Math.floor((z - w) / Z); b <= Math.floor((z + w) / Z); b++) (gitter.get(a * 1000 + b) || leer).forEach((h) => s.add(h)); return [...s]; };
  return { haeuser, bei, ruhe, start: [-185, 158, 205.4], drin: (p, w = 0) => bei(p.x, p.z).find((h) => Math.abs(p.x - h.x) < h.b + w && Math.abs(p.z - h.z) < h.t + w && p.y < h.h + w),
    hoehe: (x, z, unter = 1e9) => { let y = Math.abs(x) < (W + RAND) / 2 && Math.abs(z) < (D + RAND) / 2 ? 0 : -4.5; bei(x, z).forEach((h) => { if (Math.abs(x - h.x) < h.b && Math.abs(z - h.z) < h.t && h.h <= unter && h.h > y) y = h.h; }); return y; },
    schritt(dt) { uz.value += dt; fahrt.forEach((f, k) => { const R2 = (f.laengs ? D : W) / 2 - 4; f.s += f.v * dt * f.spur; if (Math.abs(f.s) > R2) f.s = -f.spur * R2; if (f.laengs) { P.set(f.fest, 0.02, f.s); Q.setFromAxisAngle(U, f.spur > 0 ? -1.5708 : 1.5708); } else { P.set(f.s, 0.02, f.fest); Q.setFromAxisAngle(U, f.spur > 0 ? 0 : 3.14159); } autos.setMatrixAt(k, M.compose(P, Q, E)); }); autos.instanceMatrix.needsUpdate = true; } };
}
