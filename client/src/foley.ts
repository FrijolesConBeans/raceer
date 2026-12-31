// Start and length in seconds in foley-v3.mp3. Gaps keep codec tails out of adjacent clips.
export const cuts: Record<string, [number, number][]> = {
  boot: [[0.1, 0.48192], [0.68192, 0.46225], [1.24417, 0.48192], [1.82608, 0.46225], [2.38833, 0.48192], [2.97025, 0.46225]],
  claw: [[3.5325, 0.58133], [4.21383, 0.58133], [4.89517, 0.58133], [5.5765, 0.58133]],
  breath: [[6.25783, 0.92475], [7.28258, 1.25808], [8.64067, 1.39785], [10.13852, 1.22581]],
  snarl: [[11.46433, 1.97621]],
  growl: [[13.54054, 1.94483]],
  grunt: [[15.58538, 1.29487]],
  knock: [[16.98025, 1.47254]],
  creak: [[18.55279, 4.0]],
  latch: [[22.65279, 0.38908]],
  wood: [[23.14187, 2.09175]],
  door: [[25.33363, 4.15585]],
  splash: [[29.58948, 0.7], [30.38948, 0.7], [31.18948, 0.7], [31.98948, 0.7], [32.78948, 0.7]],
  magout: [[33.58948, 0.5]],
  magin: [[34.18948, 0.76531]],
  rack: [[35.05479, 0.72808]],
  dry: [[35.88287, 0.18183]],
  shell: [[36.16471, 0.32223]],
  reload: [[36.58694, 2.25948]],
  report: [[38.94642, 0.87]],
  blast: [[39.91642, 1.28]],
  jaw: [[41.29642, 0.9091]],
  metalstep: [[42.30552, 0.42], [42.82552, 0.42], [43.34552, 0.42]],
};

export type Library = Partial<Record<string, AudioBuffer | AudioBuffer[]>>;

async function decode(c: BaseAudioContext, file: string) {
  const response = await fetch(`./audio/${file}.mp3`);
  if (!response.ok) throw new Error(`Missing audio: ${file}`);
  return c.decodeAudioData(await response.arrayBuffer());
}

// Use one small request for all the short sounds. Keep the synthesized versions
// live until the whole sheet decodes, including on a slow or offline connection.
async function sheet(c: BaseAudioContext, bank: Library) {
  const src = await decode(c, "foley-v3");
  const data = src.getChannelData(0), rate = src.sampleRate;
  const ready: Library = {};
  for (const [name, spans] of Object.entries(cuts)) {
    const group = spans.map(([start, duration]) => {
      const a = Math.round(start * rate), b = a + Math.round(duration * rate);
      if (b > data.length) throw new Error("Truncated Foley sheet");
      const clip = c.createBuffer(1, b - a, rate);
      clip.getChannelData(0).set(data.subarray(a, b));
      return clip;
    });
    ready[name] = group.length === 1 ? group[0] : group;
  }
  Object.assign(bank, ready);
}

// Overlap the tail with the beginning, then wrap into the next contiguous frame.
// This also hides MP3 padding on browsers that keep the encoder delay.
export function seam(c: BaseAudioContext, src: AudioBuffer) {
  const n = Math.round(src.sampleRate * 1.4);
  const b = c.createBuffer(src.numberOfChannels, src.length - n, src.sampleRate);
  for (let ch = 0; ch < b.numberOfChannels; ch++) {
    const x = src.getChannelData(ch), y = b.getChannelData(ch);
    y.set(x.subarray(n));
    for (let i = 0; i < n; i++) {
      const f = Math.PI * 0.5 * i / n;
      y[y.length - n + i] = x[y.length + i] * Math.cos(f) + x[i] * Math.sin(f);
    }
  }
  return b;
}

export function loadSounds(c: BaseAudioContext, bank: Library) {
  return Promise.allSettled([
    sheet(c, bank),
    decode(c, "stalker").then(b => { bank.stalker = b; }),
    ...["hospital", "bunker"].map(async name => {
      bank[name] = seam(c, await decode(c, name + "-air"));
    }),
  ]);
}

// Retain the weight and timing of each weapon. A shorter, brighter report
// reads differently from the low pressure wave of a shotgun.
const shots: Record<string, [string, number, number]> = {
  pistol: ["report", 1.04, .88],
  revolver: ["blast", 1.19, .97], smg: ["report", 1.32, .69],
  double: ["blast", .76, 1.04],
  compact: ["report", 1.42, .64], rifle: ["report", .94, 1],
  drum: ["report", .88, 1], lmg: ["report", .78, 1.04],
};
const previous = new WeakMap<AudioBuffer[], number>();
export function choose(bank: Library, key: string, room = "") {
  const gun = key.startsWith("shot:") && shots[key.slice(5)];
  const steel = /generator|plant|power|armoury|magazine|stairs|vault|lobby/.test(room);
  const soft = /office|records|ward|quarters|dorm|briefing/.test(room);
  let name = key, rate = 1, scale = 1;
  if (gun && bank[gun[0]]) [name, rate, scale] = gun;
  if (key === "boot" && steel && bank.metalstep) name = "metalstep";
  if (key === "boot" && soft) { rate = .92; scale = .76; }
  if (key === "growl") scale = .73;
  if (key === "heart") scale = .5;
  if (key === "beep") scale = .55;
  const list = bank[name] ?? (key === "snarl" || key === "grunt" ? bank.growl : undefined);
  if (!list) return null;
  let buffer;
  if (Array.isArray(list)) {
    const last = previous.get(list);
    let i = Math.floor(Math.random() * (list.length - (last == null ? 0 : 1)));
    if (last != null && i >= last) i++;
    previous.set(list, i);
    buffer = list[i];
  } else buffer = list;
  const variation = gun ? .025 : .06;
  if (key !== "stalker") rate *= 1 + (Math.random() * 2 - 1) * variation;
  return { buffer, rate, scale };
}
