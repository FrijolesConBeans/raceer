// The title screen: the sun has just gone, one strip of orange over a black, slowly moving ocean.
// Gus's idea, and his rule: only sky and water: no car, sun, road or sand. One small shader, no three.js, no images; it stops when the game starts.
const SHADER = `precision highp float; uniform vec2 R; uniform float t; uniform float sunX;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
float fb(vec2 p){ return n(p)*.5+n(p*2.1+7.)*.3+n(p*4.3+3.)*.2; }
const float H=.44;
vec3 sky(vec2 p){ float y=max(p.y-H,0.),d=length((p-vec2(sunX,H+.012))*vec2(.75,1.));
  vec3 c=mix(vec3(1.,.60,.24),vec3(.80,.36,.13),smoothstep(0.,.07,y)); c=mix(c,vec3(.30,.22,.22),smoothstep(.04,.20,y)); c=mix(c,vec3(.115,.155,.195),smoothstep(.14,.34,y)); c=mix(c,vec3(.050,.070,.092),smoothstep(.30,.56,y));
  c*=mix(.62,1.,exp(-abs(p.x-sunX)*.7)); c+=vec3(1.,.45,.12)*exp(-d*3.2)*.30;
  float k=fb(vec2(p.x*1.6+t*.004,y*13.)+3.),b=smoothstep(.50,.72,k)*smoothstep(.015,.07,y)*smoothstep(.42,.12,y); // long flat clouds, lit from below
  c=mix(c,mix(vec3(.09,.085,.10),vec3(.95,.38,.12),exp(-d*4.)*.75),b*.75);
  return c; }
void main(){ vec2 p=gl_FragCoord.xy/R.y; vec3 c;
  if(p.y>H) c=sky(p);
  else { float z=.09/(H-p.y+.004); vec2 w=vec2(p.x*z*9.,z*16.); // black glass, broken by swell
    float a=fb(w*vec2(.55,1.)+vec2(t*.10,t*.55)),b=n(w*vec2(2.2,4.)+vec2(-t*.3,t*1.2)),wave=a*.7+b*.3,far=smoothstep(.13,0.,H-p.y),glow=exp(-pow((p.x-sunX)/(.42+.5*(H-p.y)),2.));
    c=mix(vec3(.008,.016,.023),vec3(.030,.050,.062),smoothstep(.35,.75,wave)); c+=vec3(.75,.31,.10)*far*far*(.25+.5*wave);
    c+=vec3(1.,.46,.15)*glow*smoothstep(.52,.72,wave)*(.10+.95*far)+vec3(.55,.20,.07)*smoothstep(.62,.80,wave)*.22*exp(-abs(p.x-sunX)*1.4);
    c*=mix(.55,1.,smoothstep(0.,.20,p.y)); }
  c+=(h(gl_FragCoord.xy+fract(t))-.5)*.010; gl_FragColor=vec4(c,1.); }`;

export function createSea(root) {
  const sea = document.createElement('canvas'), gl = sea.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches; let on = true, next = 0, U = null; root.replaceChildren(sea);
  if (gl) {
    const p = gl.createProgram(); for (const [type, src] of [[gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position=vec4(a,0.,1.); }'], [gl.FRAGMENT_SHADER, SHADER]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
    gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    U = k => gl.getUniformLocation(p, k);
  }
  const sunX = () => innerWidth / innerHeight * (innerWidth < innerHeight * .9 ? .6 : .68);
  const paint = now => { if (!U) return; gl.uniform2f(U('R'), sea.width, sea.height); gl.uniform1f(U('t'), 40 + now / 1000); gl.uniform1f(U('sunX'), sunX()); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  function fit() { const k = Math.min(1, 1100 / innerWidth); sea.width = innerWidth * k; sea.height = innerHeight * k; gl?.viewport(0, 0, sea.width, sea.height); paint(0); }
  function frame(now) { if (!on) return; requestAnimationFrame(frame); if (now < next) return; next = now + 32; paint(now); } // 30 a second is plenty for slow water
  addEventListener('resize', fit); fit(); if (!still) requestAnimationFrame(frame);
  return { stop() { on = false; removeEventListener('resize', fit); gl?.getExtension('WEBGL_lose_context')?.loseContext(); root.replaceChildren(); } };
}
