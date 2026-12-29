import * as THREE from "three";
// Später Nachmittag: Himmel mit Wolken, Sonne, Dunst. Dieselbe Farbe steckt im Nebel, damit die Stadt in der Ferne verschwindet.
export const SONNE = new THREE.Vector3(-0.62, 0.42, -0.66).normalize();
const RAUSCH = `float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}`;
const FARBE = `vec3 himmelFarbe(vec3 r){float h=max(r.y,0.),z=max(dot(r,uSonne),0.);
 vec3 c=mix(vec3(.80,.83,.84),vec3(.115,.31,.62),1.-exp(-h*3.4));
 c=mix(c,vec3(1.,.80,.56),pow(z,5.)*.55*exp(-h*1.6));c+=vec3(1.,.72,.42)*pow(z,60.)*.35;return c;}`;
export function himmel(scene, renderer) {
  const uZeit = { value: 0 }, uSonne = { value: SONNE };
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uZeit, uSonne, uScheibe: { value: 1 } },
    vertexShader: "varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w*.99999;}",
    fragmentShader: `varying vec3 v;uniform vec3 uSonne;uniform float uZeit,uScheibe;${RAUSCH}${FARBE}
 void main(){vec3 r=normalize(v),c=himmelFarbe(r);float z=max(dot(r,uSonne),0.);
 if(r.y>.015){vec2 p=r.xz/(r.y+.12)*1.15+uZeit*vec2(.004,.0016);float d=fbm(p),w=smoothstep(.46,.78,d),t=fbm(p+uSonne.xz*.16);
  float licht=clamp(.62+(d-t)*2.6,0.,1.);vec3 wc=mix(vec3(.60,.66,.75),vec3(1.12,1.02,.92),licht)+vec3(1.,.65,.32)*pow(z,7.)*.6;
  c=mix(c,wc,w*.92*smoothstep(.015,.16,r.y));}
 c+=vec3(1.,.86,.62)*smoothstep(.99945,.9998,z)*22.*uScheibe;gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }` });
  const kuppel = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 28), mat); kuppel.name = "Himmel"; kuppel.frustumCulled = false; kuppel.renderOrder = 5; scene.add(kuppel);
  const probe = new THREE.Scene(), k2 = kuppel.clone(); k2.material = mat.clone(); k2.material.uniforms = { uZeit, uSonne, uScheibe: { value: 0.12 } }; probe.add(k2);
  const boden = new THREE.Mesh(new THREE.CircleGeometry(90, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#6b655d" })); boden.position.y = -9; probe.add(boden);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(probe, 0.02, 0.1, 300).texture; scene.environmentIntensity = 0.62;
  // Dunst: dichter in Bodennähe und genau in der Farbe des Himmels am Horizont. Gilt für alle eingebauten Materialien, vor der Tonwertkurve.
  scene.fog = new THREE.FogExp2("#c9d1d4", 0.00092);
  const C = THREE.ShaderChunk; C.fog_pars_vertex = "#ifdef USE_FOG\nvarying vec3 vNebel;\n#endif";
  C.fog_vertex = "#ifdef USE_FOG\n{vec4 nw=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nnw=instanceMatrix*nw;\n#endif\nvNebel=(modelMatrix*nw).xyz;}\n#endif";
  C.fog_pars_fragment = "#ifdef USE_FOG\nuniform vec3 fogColor;uniform float fogDensity;varying vec3 vNebel;\n#endif"; C.fog_fragment = "";
  if (!C.opaque_fragment.includes("vNebel")) C.opaque_fragment += `
if(!(gl_FragColor.r+gl_FragColor.g+gl_FragColor.b<120.))gl_FragColor.rgb=vec3(.6);
#ifdef USE_FOG
{vec3 nd=vNebel-cameraPosition;float nl=length(nd);nd/=nl;float hoch=exp(-max(vNebel.y,0.)*.012);
 float nf=1.-exp(-pow(nl*fogDensity*(.55+hoch*.8),1.4)),z=max(dot(nd,vec3(${SONNE.toArray().map((x) => x.toFixed(4)).join(",")})),0.);
 gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(vec3(.74,.79,.82),vec3(1.,.80,.56),pow(z,5.)*.55)*.94,clamp(nf,0.,.985));}
#endif`;
  const licht = new THREE.DirectionalLight("#ffe2b8", 4.1); licht.castShadow = true; licht.shadow.mapSize.set(2048, 2048); licht.shadow.bias = -0.0006; licht.shadow.normalBias = 0.12; licht.shadow.radius = 2.2;
  const s = licht.shadow.camera; s.near = 1; s.far = 620; scene.add(licht, licht.target);
  scene.add(new THREE.HemisphereLight("#a9c8ea", "#8d7c69", 0.85));
  const q = new THREE.Vector3();
  let R = 0; const weite = (r) => { if (R === r) return; R = r; s.left = s.bottom = -r; s.right = s.top = r; s.updateProjectionMatrix(); }; weite(95);
  return { licht, weite, folge(dt, p, kamera) { if (!p || !Number.isFinite(p.x + p.y + p.z + dt)) return;
    uZeit.value += dt; kuppel.position.copy(kamera.position);
    // Schattenmitte ein Stück vor die Kamera legen und auf Schattenpunkte einrasten, sonst flimmern Kanten
    kamera.getWorldDirection(q); q.y *= 0.3; const m = p.clone().addScaledVector(q, R * 0.55), t = (R * 2) / licht.shadow.mapSize.x * 4; m.set(Math.round(m.x / t) * t, Math.round(m.y / t) * t, Math.round(m.z / t) * t);
    licht.target.position.copy(m); licht.position.copy(m).addScaledVector(SONNE, 330);
  } };
}
