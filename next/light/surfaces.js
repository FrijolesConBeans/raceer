// The grain of the world: four pictures made on the graphics card while loading (a few milliseconds, nothing to download, all our own). Every one
// repeats without a seam, and each surface reads them at two sizes and turns, so no pattern shows.
//   stone 1.9 m: r = asphalt stones, g b = which way each stone leans, a = how deep the gaps are
//   wear  16 m:  r = cracks, g = oil and stains, b = dug up and filled in again (edge brighter), a = worn thin
//   soil  3.2 m: r = grass blades, g = earth and pebbles, b = sand ripples, a = fallen leaves and twigs
//   wall  4 m:   r = concrete with its pits, g = rain streaks, b = bark, a = plaster and rust blotches
import * as T from 'three';

const HEAD = `varying vec2 v;
float h(vec2 p,float n){ p=mod(p,n); vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h2(vec2 p,float n){ return vec2(h(p,n),h(p+vec2(17.,43.),n+0.)); }
float vn(vec2 p,float n){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i,n),h(i+vec2(1,0),n),f.x),mix(h(i+vec2(0,1),n),h(i+1.,n),f.x),f.y); }
float fb(vec2 p,float n){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*vn(p,n); p=p*2.; n*=2.; a*=.5; } return s; }
vec3 cell(vec2 p,float n){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.,id=0.; for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ vec2 g=vec2(float(x),float(y)),q=h2(i+g,n); vec2 d=g+q-f; float l=dot(d,d); if(l<a){ b=a; a=l; id=h(i+g+7.,n); } else if(l<b) b=l; } return vec3(sqrt(a),sqrt(b),id); }
float hh(vec2 p,vec2 n){ return h(mod(p,n),4096.); }
float vn2(vec2 p,vec2 n){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hh(i,n),hh(i+vec2(1,0),n),f.x),mix(hh(i+vec2(0,1),n),hh(i+1.,n),f.x),f.y); }
float line(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,d=b-a; return length(q-d*clamp(dot(q,d)/max(dot(d,d),1e-5),0.,1.)); }
`;
const MAKE = {
  stone: `float up(vec2 p){ vec3 c=cell(p*112.,112.),e=cell(p*61.+.5,61.); float s=1.-smoothstep(.20,.62,c.x),b=1.-smoothstep(.15,.55,e.x); return max(s*(.55+.45*c.z),b*step(.72,e.z)); }
    void main(){ float e=1./512.,a=up(v),x=up(v+vec2(e,0.))-a,y=up(v+vec2(0.,e))-a; vec3 c=cell(v*112.,112.),k=cell(v*61.+.5,61.); float tone=.36+.26*c.z+.55*step(.90,c.z)*(1.-smoothstep(.2,.5,c.x)); tone=mix(tone,.62+.3*fract(k.z*7.),step(.72,k.z)*(1.-smoothstep(.12,.5,k.x))*.7); tone*=.62+.38*a; gl_FragColor=vec4(tone,.5-x*.75,.5-y*.75,a); }`,
  wear: `void main(){ vec2 w=v+(vec2(fb(v*9.,9.),fb(v*9.+4.,9.))-.5)*.055; vec3 a=cell(w*6.,6.),b=cell(w*23.,23.); float some=fb(v*5.+2.,5.),wide=.006+.016*fb(v*20.,20.); float crack=(1.-smoothstep(wide*.4,wide,a.y-a.x))*smoothstep(.50,.60,some),web=(1.-smoothstep(.015,.055,b.y-b.x))*smoothstep(.62,.72,fb(v*4.+7.,4.)); crack=max(crack,web*.8);
    float oil=smoothstep(.60,.80,fb(v*11.+1.,11.))*.6; for(int i=0;i<9;i++){ vec2 q=h2(vec2(float(i),3.),97.),d=abs(v-q); d=min(d,1.-d); float r=.006+.018*h(vec2(float(i),9.),97.); oil=max(oil,(1.-smoothstep(r*.3,r,length(d)*(1.+.5*fb(v*40.,40.))))*.9); }
    float fill=0.; for(int i=0;i<7;i++){ vec2 q=h2(vec2(float(i),21.),97.),s=vec2(.035+.075*h(vec2(float(i),31.),97.),.022+.05*h(vec2(float(i),41.),97.)); vec2 d=abs(fract(v-q+.5)-.5)-s; float o=max(d.x,d.y)+(fb(v*60.,60.)-.5)*.004; fill=max(fill,step(o,0.)*.5); fill=max(fill,(1.-smoothstep(.0012,.0032,abs(o)))); }
    gl_FragColor=vec4(crack,oil,fill,fb(v*13.+5.,13.)); }`,
  soil: `void main(){ float g=.30; for(int k=0;k<3;k++){ float n=26.+float(k)*13.; vec2 p=v*n; vec2 i=floor(p); for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ vec2 c=i+vec2(float(x),float(y)),q=h2(c,n); float t=h(c+5.,n)*6.283,l=.45+.5*h(c+9.,n); vec2 a=c+q,b=a+vec2(cos(t),sin(t))*l; float d=line(p,a,b),s=clamp(dot(p-a,b-a)/(l*l),0.,1.); g=mix(g,.28+.62*h(c+13.,n)*(.45+.55*s),1.-smoothstep(.05,.13,d)); } }
    vec3 c=cell(v*38.,38.),e=cell(v*17.+.3,17.); float dirt=.34+.36*fb(v*8.,8.)+.10*vn(v*120.,120.); dirt=mix(dirt,.35+.55*c.z,(1.-smoothstep(.18,.36,c.x))*step(.62,c.z)); dirt=mix(dirt,.42+.5*fract(e.z*5.),(1.-smoothstep(.20,.33,e.x))*step(.80,e.z)); dirt*=1.-.35*(smoothstep(.30,.40,e.x)*(1.-smoothstep(.40,.52,e.x)))*step(.80,e.z);
    float w=fb(v*4.,4.),rip=.5+.5*sin((v.y*26.+w*3.4+sin(v.x*6.2832)*.35)*6.2832); rip=mix(.5,pow(rip,1.6),.75)*.8+.2*vn(v*160.,160.);
    vec3 f=cell(v*31.+vec2(fb(v*12.,12.)),31.); float leaf=(1.-smoothstep(.22,.30,f.x))*(.4+.6*f.z); gl_FragColor=vec4(g,dirt,rip,leaf); }`,
  wall: `void main(){ float a=fb(v*5.,5.),b=fb(v*24.+3.,24.); vec3 p=cell(v*46.,46.); float pit=(1.-smoothstep(.05,.17,p.x))*step(.70,p.z),con=.40+.30*a+.26*b-.42*pit+.06*vn(v*180.,180.);
    float s=0.,z=0.; for(int k=0;k<2;k++){ float n=k==0?34.:71.; float u=v.x*n,i=floor(u),r=h(vec2(i,1.),n),from=h(vec2(i,2.),n),len=.25+.6*h(vec2(i,3.),n),d=fract(from-v.y),w=1.-smoothstep(.15,.5,abs(fract(u)-.5)); s=max(s,w*step(.45,r)*(1.-smoothstep(0.,len,d))*smoothstep(0.,.02,d)*(.5+.5*r)); } s*=.55+.7*fb(vec2(v.x*40.,v.y*8.),8.);
    vec2 bp=v*16.+vec2((fb(v*8.,8.)-.5)*1.6,0.),bi=floor(bp),bf=fract(bp); float n1=9.,n2=9.; for(int y=-3;y<4;y++)for(int x=-1;x<2;x++){ vec2 g=vec2(float(x),float(y)),q=h2(bi+g,16.),d=(g+q-bf)*vec2(1.,.34); float l=dot(d,d); if(l<n1){ n2=n1; n1=l; } else if(l<n2) n2=l; } float bark=smoothstep(.02,.26,sqrt(n2)-sqrt(n1))*(.55+.45*vn2(v*vec2(96.,24.),vec2(96.,24.))); float rust=smoothstep(.42,.66,fb(v*7.+9.,7.))*(.6+.4*b); gl_FragColor=vec4(con,s,bark,rust); }`,
};

export function createSurfaces(renderer, size = 512) {
  const names = Object.keys(MAKE), scene = new T.Scene(), eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mesh = new T.Mesh(g, null), keep = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate, out = {}, made = []; mesh.frustumCulled = false; scene.add(mesh); renderer.shadowMap.autoUpdate = false;
  for (const k of names) { const n = k === 'wear' ? size * 2 : size, rt = new T.WebGLRenderTarget(n, n, { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, anisotropy: k === 'stone' || k === 'wear' ? 4 : 1 });
    mesh.material = new T.ShaderMaterial({ vertexShader: 'varying vec2 v; void main(){ v=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: HEAD + MAKE[k], depthTest: false, depthWrite: false, toneMapped: false }); renderer.setRenderTarget(rt); renderer.render(scene, eye); mesh.material.dispose(); out[k] = rt.texture; made.push(rt); }
  renderer.setRenderTarget(keep); renderer.shadowMap.autoUpdate = auto; g.dispose(); return { ...out,
    setQuality(level) { const gl = renderer.getContext(), ext = renderer.extensions.get('EXT_texture_filter_anisotropic'), n = { low: 1, high: 4 }[level] ?? 2; if (ext) for (const k of ['stone', 'wear']) { const t = out[k] && renderer.properties.get(out[k]).__webglTexture; if (!t) continue; renderer.state.bindTexture(gl.TEXTURE_2D, t); gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(n, renderer.capabilities.getMaxAnisotropy())); renderer.state.unbindTexture(); } }, // how sharp the road stays far away
    dispose() { made.forEach(t => t.dispose()); } };
}
