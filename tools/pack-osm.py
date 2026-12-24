"""Pack an OpenStreetMap export (.osm) into the small JSON the remake builds from.
Usage: python3 -I tools/pack-osm.py map.osm data/east-end.json
Coordinates are whole centimetres on the Houston map's plane: x east, z south of 29.758, -95.3575. Data (c) OpenStreetMap contributors, ODbL 1.0."""
import json, math, sys, xml.etree.ElementTree as E
KEEP = {'name','highway','oneway','lanes','width','surface','maxspeed','bridge','tunnel','layer','junction','sidewalk','railway','usage','electrified','gauge','service','building','building:levels','height','building:material','building:colour','roof:shape','roof:material','roof:colour','addr:housenumber','addr:street','amenity','shop','cuisine','leisure','landuse','natural','water','waterway','barrier','man_made','crossing','direction','species','access'}
AREA = ('building','leisure','landuse','natural','water','waterway','barrier','man_made','amenity'); ROADS_SKIP = {'footway','steps','path','cycleway','construction','proposed','corridor'}
K = 111320 * math.cos(math.radians(29.758)); src, out = sys.argv[1:3]; nodes = {}; points = []; ways = {}; rels = []; bounds = None
tags = lambda el: {t.get('k'): t.get('v') for t in el.findall('tag') if t.get('k') in KEEP}
for _, el in E.iterparse(src, events=('end',)):
    if el.tag == 'bounds': bounds = [float(el.get(k)) for k in ('minlon','minlat','maxlon','maxlat')]
    elif el.tag == 'node':
        p = nodes[el.get('id')] = [round((float(el.get('lon')) + 95.3575) * K * 100), round((29.758 - float(el.get('lat'))) * 110900 * 100)]; t = tags(el)
        if t.get('highway') in ('traffic_signals','stop','street_lamp','crossing') or t.get('railway') in ('level_crossing','signal','crossing') or t.get('natural') == 'tree' or 'name' in t: points.append([p, t])
        el.clear()
    elif el.tag == 'way': ways[el.get('id')] = ([n.get('ref') for n in el.findall('nd')], tags(el)); el.clear()
    elif el.tag == 'relation':
        t = tags(el)
        if any(k in t for k in AREA): rels.append(([(m.get('ref'), m.get('role')) for m in el.findall('member') if m.get('type') == 'way'], t))
        el.clear()
x0, x1 = (bounds[0] + 95.3575) * K * 100 - 5000, (bounds[2] + 95.3575) * K * 100 + 5000; z0, z1 = (29.758 - bounds[3]) * 11090000 - 5000, (29.758 - bounds[1]) * 11090000 + 5000
inside = lambda p: x0 <= p[0] <= x1 and z0 <= p[1] <= z1
line = lambda ids: [nodes[i] for i in ids if i in nodes]; near = lambda P: any(map(inside, P))
D = {'credit': '© OpenStreetMap contributors, ODbL 1.0, openstreetmap.org/copyright', 'units': 'cm, x east, z south of 29.758 -95.3575', 'bounds': bounds, 'roads': [], 'rail': [], 'areas': [], 'multi': [], 'points': [p for p in points if inside(p[0])]}
for i, (ids, t) in ways.items():
    P = line(ids)
    if len(P) < 2 or not near(P): continue
    if 'highway' in t and t['highway'] not in ROADS_SKIP: D['roads'].append([ids, P, t]) # node ids keep junctions exact
    elif 'railway' in t: D['rail'].append([ids, P, t])
    elif any(k in t for k in AREA): D['areas'].append([P, t])
for mem, t in rels:
    parts = [[role, line(ways[r][0])] for r, role in mem if r in ways]
    if any(near(P) for _, P in parts): D['multi'].append([parts, t])
seen = {}; short = lambda ids: [seen.setdefault(i, len(seen)) for i in ids]
for k in ('roads','rail'): D[k] = [[short(ids), P, t] for ids, P, t in D[k]]
json.dump(D, open(out, 'w'), separators=(',', ':'), ensure_ascii=False); print({k: len(v) for k, v in D.items() if isinstance(v, list)})
