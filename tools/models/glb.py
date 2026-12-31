"""Reads and writes just enough of the glTF format for the two model builds beside it. Needs numpy and pillow."""
import base64, json, struct
import numpy as np
KIND = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}; WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

class Read:
    def __init__(self, path):
        raw = open(path, 'rb').read()
        if raw[:4] == b'glTF': n = struct.unpack('<I', raw[12:16])[0]; self.j = json.loads(raw[20:20 + n]); self.b = [raw[28 + n:]]
        else: self.j = json.loads(raw); self.b = [base64.b64decode(x['uri'].split(',', 1)[1]) for x in self.j['buffers']]
    def view(self, i): v = self.j['bufferViews'][i]; o = v.get('byteOffset', 0); return self.b[v['buffer']][o:o + v['byteLength']]
    def get(self, i):
        a = self.j['accessors'][i]; v = self.j['bufferViews'][a['bufferView']]; t = np.dtype(KIND[a['componentType']]); n = WIDE[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        step = v.get('byteStride', t.itemsize * n); b = self.b[v['buffer']]
        x = np.lib.stride_tricks.as_strided(np.frombuffer(b, 'u1')[o:], (a['count'], t.itemsize * n), (step, 1)).copy().view(t).reshape(a['count'], n)
        return x.astype('f8') / np.iinfo(t).max if a.get('normalized') else x

class Write:
    def __init__(self): self.b = bytearray(); self.j = {'asset': {'version': '2.0', 'generator': 'BELOW tools/models'}, 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'], 'scene': 0, 'scenes': [{'nodes': []}], 'nodes': [], 'meshes': [], 'accessors': [], 'bufferViews': [], 'skins': [], 'animations': [], 'materials': []}
    def raw(self, data, **k):
        while len(self.b) % 4: self.b.append(0)
        self.j['bufferViews'].append({'buffer': 0, 'byteOffset': len(self.b), 'byteLength': len(data), **k}); self.b += data; return len(self.j['bufferViews']) - 1
    def put(self, x, kind, unit=False, use=None, limits=False):
        """unit: whole numbers that stand for 0 to 1 (or -1 to 1). Rows are padded to four bytes, which the format asks for."""
        t = np.dtype(KIND[kind]); x = np.asarray(x); x = x.reshape(len(x), -1); y = np.round(np.clip(x, -1, 1) * np.iinfo(t).max).astype(t) if unit else x.astype(t); n = y.shape[1]
        row = t.itemsize * n; pad = -row % 4 if use == 34962 else 0; data = np.hstack([np.ascontiguousarray(y).view('u1').reshape(len(y), row), np.zeros((len(y), pad), 'u1')]).tobytes()
        k = {} if use is None else {'target': use}
        if pad: k['byteStride'] = row + pad
        a = {'bufferView': self.raw(data, **k), 'componentType': kind, 'count': len(y), 'type': {1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4', 16: 'MAT4'}[n]}
        if unit: a['normalized'] = True
        if limits: a['min'] = y.min(0).tolist(); a['max'] = y.max(0).tolist()
        self.j['accessors'].append(a); return len(self.j['accessors']) - 1
    def save(self, path):
        while len(self.b) % 4: self.b.append(0)
        self.j['buffers'] = [{'byteLength': len(self.b)}]; t = json.dumps({k: v for k, v in self.j.items() if v != []}, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
        open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(t) + len(self.b)) + struct.pack('<I4s', len(t), b'JSON') + t + struct.pack('<I4s', len(self.b), b'BIN\0') + self.b); return 28 + len(t) + len(self.b)
