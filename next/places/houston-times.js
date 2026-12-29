// The times of day in Houston. The city is the same; only the sky, the light and how wet the road is change.
// night: the way it was built, just after a storm. sunset: from two photos Gus took in his car (Dec 24, 2026): the sun has just gone down, blue grey above, orange at the end of
// the road, everything else almost black. The sky's colours were measured on his photos. The sun goes down where it does in a Houston summer, which is straight down Navigation, Canal, Commerce and Texas.
const NIGHT = {
  steam: .55,
  // The back of the storm: broken low cloud, the moon on its top and the city's sodium light on its belly.
  clouds: { base: 700, thick: 800, size: 4600, cover: .60, dense: 1.15, sun: [.50, .58, .74], top: [.050, .058, .080], under: [.200, .112, .058], wind: [40, 16], haze: 15000 },
  post: { bloom: .55, threshold: .62, vignette: .22, key: .20, eye: [.92, 1.16] },
  sky: `
vec3 sky(vec3 d,vec3 sun){
  float up=max(d.y,0.),s=max(dot(d,sun),0.); vec3 c=mix(vec3(.105,.074,.066),vec3(.014,.018,.034),smoothstep(0.,.60,up)); c+=vec3(.17,.088,.036)*exp(-up*6.);
  vec2 u=d.xz/max(up,.02)*170.; float star=h2(floor(u)); c+=vec3(.55,.6,.75)*step(.9965,star)*smoothstep(.16,.5,up)*(1.-smoothstep(.05,.30,length(fract(u)-.5)));
  c+=vec3(.20,.24,.32)*pow(s,24.)+vec3(.5,.6,.75)*pow(s,420.)*.8;
return c; }
`,
  light: { sun: [-.66, .36, -.60], sunColor: 0xa9c0ea, sunPower: .75, hemi: [0xa89cc0, 0x9a6a48, 1.9], back: 0x1a1518, disc: [3.2, 3.8, 4.6], discSize: 9, aura: [.4, .5, .65], glint: [.30, .36, .46], lamp: [1, .52, .19], leafGlow: [.3, .3, .3], carShine: 2.6,
    mist: { patchy: .6, density: .0021, fall: .017, base: 0, cold: [.128, .080, .056], warm: [.140, .100, .082], burst: [.05, .06, .08] } },
  // Light on a surface: the lamps' map, the player's headlights, and a little sky.
  lit: 'vec3 night(vec3 p){ vec3 f=field(p.xz); return vec3(.200,.170,.185)+f*3.1*exp(-max(p.y-2.,0.)*.075)+vec3(.16,.085,.04)*exp(-p.y*.03)+vec3(2.1,2.0,1.85)*uBeam*beam(p); }',
  wet: 1, windows: 1, warm: 1, cones: .42, key: 170, leaves: 1, halo: 1, wires: .75,
};
const SUNSET = {
  steam: .22,
  clouds: { base: 2600, thick: 700, size: 7600, cover: .40, dense: .8, sun: [3.0, .85, .20], top: [.20, .22, .26], under: [.30, .17, .13], wind: [40, 12], haze: 26000 },
  post: { bloom: .46, threshold: .66, shafts: .16, vignette: .14, key: .25, eye: [1, 1.42] },
  sky: `
vec3 sky(vec3 d,vec3 sun){
  float e=asin(clamp(d.y,-1.,1.))*57.2958,a=dot(normalize(d.xz+1e-5),normalize(sun.xz))*.5+.5,w=a*a*a;
  vec3 n=mix(vec3(.80,.134,.006),vec3(1.231,.25,.004),smoothstep(-.5,1.5,e)); n=mix(n,vec3(1.473,.38,.006),smoothstep(1.5,3.,e)); n=mix(n,vec3(1.005,.34,.057),smoothstep(3.,5.6,e)); n=mix(n,vec3(.512,.31,.137),smoothstep(5.,9.5,e)); n=mix(n,vec3(.332,.276,.19),smoothstep(8.5,13.,e)); n=mix(n,vec3(.248,.252,.233),smoothstep(12.,18.,e)); n=mix(n,vec3(.184,.211,.235),smoothstep(16.,24.,e)); n=mix(n,vec3(.142,.182,.235),smoothstep(22.,31.,e)); n=mix(n,vec3(.099,.141,.187),smoothstep(29.,42.,e));
  vec3 f=mix(vec3(.098,.105,.130),vec3(.165,.150,.172),smoothstep(0.,10.,e)); f=mix(f,vec3(.112,.134,.172),smoothstep(10.,30.,e));
  vec3 c=mix(f,n,w); c=mix(c,vec3(.065,.093,.131),smoothstep(38.,85.,e));
  // thin streaks of cloud low down, lit from below
  vec2 p=vec2(atan(d.z,d.x)*2.6,e*.62); float k=smoothstep(.56,.78,cl(p+3.))*smoothstep(.6,2.5,e)*(1.-smoothstep(5.,12.,e)); return c*(1.-k*.30)+vec3(.30,.05,.0)*k*w; }
`,
  light: { sun: [-.891, .035, -.454], sunColor: 0xff9a4a, sunPower: .9, hemi: [0x8ea2b6, 0x3c2c1e, 1.5], back: 0x8b9298, disc: [0, 0, 0], discSize: 1, aura: [0, 0, 0], glint: [.10, .03, .004], lamp: [1, .56, .20], leafGlow: [.2, .08, .02], carShine: 1.5, minLight: .02,
    mist: { density: .00075, fall: .016, base: 0, cold: [.115, .108, .118], warm: [.60, .20, .035], burst: [.35, .08, .0] } },
  // Walls that look west are warm, the ground and the roofs take the grey blue from above, the rest is nearly black.
  lit: `vec3 night(vec3 p){ vec3 f=field(p.xz),n=flatN(); float west=max(dot(n,vec3(-.891,0.,-.454)),0.),top=max(n.y,0.); return vec3(.070,.064,.068)+vec3(.30,.150,.060)*west+vec3(.34,.275,.185)*top+f*1.15*exp(-max(p.y-2.,0.)*.09)+vec3(1.75,1.25,.62)*uBeam*beam(p); }`,
  wet: .30, windows: .42, warm: 0, cones: .07, key: 70, leaves: .55, halo: .8, wires: 1,
};
// wet: how wet the road is, 1 = after the storm. windows: share of the usual lit windows. warm: 1 = as many cool white windows as at night, 0 = nearly all yellow.
// cones: the lit drizzle under the lamps. key: how much the nearest lamp lights the car. wires: how dark they hang against the sky.
export const TIMES = { night: NIGHT, sunset: SUNSET };
