// Thin mist in every room. It takes the place of three.js's own fog inside every material, so walls, things and bodies all sit in the
// same air: far ends fade away, slow wisps drift through, and flashlights show up in it, yours and your friends'.
import * as THREE from "three";

/** The one to turn: how thick. look: how pale it is in the dark. beam: how much a flashlight shows in it. */
export const MIST = { thick: 0.052, look: 0.0042, beam: 0.0011 };
// Shared by every material: a typed array is passed on as it is, where a vector would be copied for each. Seconds, paleness, wisps, beam
const live = new Float32Array([0, MIST.look, 1, MIST.beam]);
const C = THREE.ShaderChunk as Record<string, string>;
for (const s of Object.values(THREE.ShaderLib) as { uniforms: Record<string, { value: unknown }> }[]) s.uniforms.mist = { value: live };
C.lights_pars_begin = `#define MIST_LIT\n${C.lights_pars_begin}`;
C.fog_pars_vertex = "#ifdef USE_FOG\n\tvarying vec3 vMist;\n#endif";
C.fog_vertex = "#ifdef USE_FOG\n\tvMist = mvPosition.xyz;\n#endif";
C.fog_pars_fragment = `#ifdef USE_FOG
	varying vec3 vMist; uniform vec3 fogColor; uniform float fogDensity; uniform vec4 mist;
	float wisps(vec3 p) { p += vec3(mist.x * 0.11, -mist.x * 0.03, mist.x * 0.07); p += 0.7 * sin(p.yzx * 0.9 + mist.x * 0.05); return sin(p.x * 1.1 + p.y * 0.7) * sin(p.z * 1.3 - p.y * 1.7) * 0.6 + sin(p.x * 2.7 - p.z * 1.9) * sin(p.y * 3.1 + p.z * 0.8) * 0.4; }
#endif`;
C.fog_fragment = "";
// Before the picture is graded, so it looks the same on a screen and in a headset
C.tonemapping_fragment = `#ifdef USE_FOG
	{
		float far = length(vMist); vec3 ray = vMist / max(far, 0.001), out_ = (vec4(ray, 0.0) * viewMatrix).xyz;
		float wisp = 1.0 + 0.55 * mist.z * (0.5 * wisps(cameraPosition + out_ * min(far, 2.5)) + 0.5 * wisps(cameraPosition + out_ * min(far, 7.0)));
		float thick = far * fogDensity * (0.8 + 0.2 * wisp), veil = 1.0 - exp(-thick * thick); vec3 lit = vec3(0.0);
		#if defined(MIST_LIT) && NUM_SPOT_LIGHTS > 0
			for (int i = 0; i < NUM_SPOT_LIGHTS; i++) {
				vec3 from = spotLights[i].position, way = -spotLights[i].direction; if (spotLights[i].color.r <= 0.0) continue; float b = dot(ray, way), apart = 1.0 - b * b;
				if (i == 0 && apart < 0.4) { float c = smoothstep(spotLights[i].coneCos, 1.0, b); lit += spotLights[i].color * c * c * (1.0 - 1.0 / (1.0 + far * 0.3)); continue; } // looking along your own
				// Someone else's, crossing in front of you: where the two lines come closest
				float mine = i == 0 ? smoothstep(0.4, 0.8, apart) * smoothstep(0.34, 0.6, length(from)) : 1.0; if (mine <= 0.0) continue; // yours seen from the side: only a gun held out in a headset
				float t = clamp((dot(ray, from) - b * dot(way, from)) / max(apart, 0.03), 0.0, far); vec3 v = ray * t - from; float r = length(v), c = dot(v / max(r, 0.01), way);
				if (r < spotLights[i].distance) lit += spotLights[i].color * smoothstep(spotLights[i].coneCos, spotLights[i].penumbraCos, c) * min(2.0, r * 0.9 / sqrt(max(apart, 0.05))) / (1.0 + r * r) * 0.9 * mine;
			}
		#endif
		gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.86, 0.95, 1.0) * mist.y * wisp, veil) + lit * mist.w * wisp * gl_FragColor.a;
	}
#endif
${C.tonemapping_fragment}`;
/** Moves the air along. lamps: how bright the lamps are where you stand, 0 to 1. still: no drifting. */
export function drift(seconds: number, lamps: number, still: boolean) { if (!still) live[0] = seconds % 5000; live[1] = MIST.look * (1 + lamps * 2.5); }
