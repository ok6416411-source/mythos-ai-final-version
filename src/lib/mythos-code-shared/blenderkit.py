# Blender-Bausteine für Mythos (MIT). Laufen im Sicherheitsmodus des Blender-Connectors: nur bpy, bmesh, mathutils, math, random.
# Mythos Code setzt vor jedes Skript nur die Funktionen, die es wirklich benutzt (blenderKit in kitnode.js). Maße in Metern, z zeigt nach oben.
import bpy, bmesh, math, random
from mathutils import Vector, Matrix, Quaternion, noise

# ---------- Farben und Knoten ----------
def _rgb(c, k=1.0):
    """'#rrggbb' oder (r,g,b) -> lineare Farbe mit Alpha."""
    if isinstance(c, str):
        h = c.strip().lstrip("#")
        if len(h) == 3: h = "".join([x * 2 for x in h])
        v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
        v = [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in v]
    else: v = list(c)[:3]
    return (min(1, v[0] * k), min(1, v[1] * k), min(1, v[2] * k), 1)

def _new(t, kind, x=0, y=0):
    n = t.nodes.new(kind); n.location = (x, y); return n

def _put(t, node, names, value):
    """Eingang setzen oder verbinden. names: mögliche Namen je nach Blender-Version."""
    for nm in ([names] if isinstance(names, str) else names):
        s = node.inputs.get(nm)
        if s is None: continue
        if hasattr(value, "is_output"): t.links.new(value, s)
        else: s.default_value = value
        return s
    return None

def _noise(t, vec, scale, detail=6, rough=.55, warp=0.0):
    n = _new(t, "ShaderNodeTexNoise"); _put(t, n, "Scale", scale); _put(t, n, "Detail", detail); _put(t, n, "Roughness", rough); _put(t, n, "Distortion", warp)
    if vec is not None: _put(t, n, "Vector", vec)
    return n.outputs[0]

def _stretch(t, vec, scale):
    m = _new(t, "ShaderNodeMapping"); _put(t, m, "Vector", vec); _put(t, m, "Scale", scale); return m.outputs[0]

def _ramp(t, fac, stops):
    """stops: [(Position, Farbe), …]"""
    r = _new(t, "ShaderNodeValToRGB"); e = r.color_ramp.elements
    while len(e) < len(stops): e.new(.5)
    for i in range(len(stops)): e[i].position = stops[i][0]; e[i].color = _rgb(stops[i][1])
    t.links.new(fac, r.inputs[0]); return r.outputs[0]

def _mix(t, fac, a, b, blend="MIX"):
    m = _new(t, "ShaderNodeMix"); m.data_type = "RGBA"; m.blend_type = blend
    cols = [s for s in m.inputs if s.type == "RGBA"]
    if hasattr(fac, "is_output"): t.links.new(fac, m.inputs[0])
    else: m.inputs[0].default_value = fac
    for s, v in zip(cols, (a, b)):
        if hasattr(v, "is_output"): t.links.new(v, s)
        else: s.default_value = _rgb(v)
    return [o for o in m.outputs if o.type == "RGBA"][0]

def _math(t, op, a, b=0.0):
    m = _new(t, "ShaderNodeMath"); m.operation = op
    for s, v in zip(m.inputs, (a, b)):
        if hasattr(v, "is_output"): t.links.new(v, s)
        else: s.default_value = v
    return m.outputs[0]

def _bump(t, height, strength=.4, dist=.01, normal=None):
    b = _new(t, "ShaderNodeBump"); _put(t, b, "Strength", strength); _put(t, b, "Distance", dist); _put(t, b, "Height", height)
    if normal is not None: _put(t, b, "Normal", normal)
    return b.outputs[0]

def _cells(t, vec, scale, feature="F1"):
    v = _new(t, "ShaderNodeTexVoronoi"); v.feature = feature; _put(t, v, "Scale", scale); _put(t, v, "Vector", vec); return v.outputs[0]

# ---------- Materialien ----------
def mk_mat(stuff, axis="x"):
    """Fertiges Material. stuff = "art" oder "art:#farbe", mit "+snow", "+dirt" oder "+worn" dahinter liegt Schnee, Schmutz oder Abnutzung darauf.
    Arten: wood dark_wood planks bark birch leaf stone marble concrete brick plaster metal steel gold copper chrome paint rust leather fabric velvet glass
    plaid (Karo) wallpaper stripes giftwrap siding (gestrichenes, abgeblättertes Brett) shade (leuchtender Lampenschirm) window (warm erleuchtete Scheibe) brass
    water ice snow grass dirt sand plastic rubber ceramic skin paper light."""
    if not isinstance(stuff, str): return stuff
    key = stuff + ("|" + axis if "wood" in stuff or "planks" in stuff else ""); old = bpy.data.materials.get("mk " + key)
    if old: return old
    extras = stuff.split("+"); base = extras.pop(0); kind, _, hexa = base.partition(":"); kind = kind.strip().lower(); hexa = hexa.strip() or None
    m = bpy.data.materials.new("mk " + key); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    out = _new(t, "ShaderNodeOutputMaterial", 900); p = _new(t, "ShaderNodeBsdfPrincipled", 500); t.links.new(p.outputs[0], out.inputs[0])
    geo = _new(t, "ShaderNodeAttribute", -1200); geo.attribute_name = "mk_pos"; obj = geo.outputs["Vector"]; uv = _new(t, "ShaderNodeUVMap", -1200, -300).outputs[0]; col = hexa; rough = .5; nrm = None
    if kind == "": pass
    elif kind in ("wood", "dark_wood", "planks"):  #@ wood planks
        tint = hexa or ("#5a3620" if kind == "dark_wood" else "#a8743f"); s = {"x": (.7, 9, 9), "y": (9, .7, 9), "z": (9, 9, .7)}[axis]
        flow = _stretch(t, obj, s); big = _noise(t, flow, 1.6, 5, .55, 1.1); w = _new(t, "ShaderNodeTexWave"); w.wave_type = "RINGS"; w.rings_direction = axis.upper()
        _put(t, w, "Vector", _stretch(t, obj, {"x": (.12, 1, 1), "y": (1, .12, 1), "z": (1, 1, .12)}[axis])); _put(t, w, "Scale", 5.0); _put(t, w, "Distortion", 6.0); _put(t, w, "Detail", 4.0); _put(t, w, "Detail Scale", 1.6)
        fine = _noise(t, _stretch(t, obj, tuple([x * 14 for x in s])), 2.2, 3, .7); both = _mix(t, .45, w.outputs[0], big)
        c0 = _ramp(t, both, [(.12, _rgb(tint, .42)), (.5, _rgb(tint, .85)), (.9, _rgb(tint, 1.3))]); col = _mix(t, .35, c0, _ramp(t, fine, [(.35, _rgb(tint, .3)), (.62, _rgb(tint, 1.15))]), "MULTIPLY" if kind == "dark_wood" else "MIX")
        rough = _ramp(t, big, [(.2, (.38, .38, .38)), (.8, (.62, .62, .62))]); nrm = _bump(t, _mix(t, .5, fine, both), .32, .004)
        if kind == "planks":
            b = _new(t, "ShaderNodeTexBrick"); _put(t, b, "Vector", obj); _put(t, b, "Scale", 1.0); _put(t, b, "Brick Width", 2.4); _put(t, b, "Row Height", .16); _put(t, b, "Mortar Size", .004); _put(t, b, "Color1", _rgb((.72, .72, .72))); _put(t, b, "Color2", _rgb((1, 1, 1))); _put(t, b, "Mortar", _rgb((.05, .04, .03)))
            col = _mix(t, 1.0, col, b.outputs[0], "MULTIPLY"); nrm = _bump(t, b.outputs[1], -.9, .006, nrm)
    elif kind == "bark":  #@ bark
        tint = hexa or "#6b5140"; v = _stretch(t, obj, (1, 1, .28)); warp = _mix(t, .12, v, _noise(t, obj, 5, 4)); crack = _cells(t, warp, 17, "DISTANCE_TO_EDGE"); n = _noise(t, obj, 28, 8, .7)
        col = _mix(t, .4, _ramp(t, crack, [(.0, _rgb(tint, .16)), (.10, _rgb(tint, .6)), (.4, _rgb(tint, 1.25))]), _ramp(t, n, [(.3, _rgb(tint, .45)), (.7, _rgb(tint, 1.5))])); rough = .92
        nrm = _bump(t, n, .35, .006, _bump(t, _ramp(t, crack, [(0, (0, 0, 0)), (.22, (1, 1, 1))]), .9, .02))
    elif kind == "birch":  #@ birch
        line = _noise(t, _stretch(t, obj, (2.2, 2.2, 26)), 1.5, 4, .6); spot = _noise(t, _stretch(t, obj, (3, 3, 5)), 1.1, 5, .6)
        col = _mix(t, _ramp(t, spot, [(.63, (0, 0, 0)), (.69, (1, 1, 1))]), _ramp(t, line, [(.30, "#1c1815"), (.37, "#cfc6b8"), (.7, "#f1ece2")]), "#1a1613"); rough = .7; nrm = _bump(t, line, .3, .006)
    elif kind == "leaf":  #@ leaf
        a = _new(t, "ShaderNodeVertexColor"); a.layer_name = "leaf"; tint = hexa; col = a.outputs[0] if not tint else _mix(t, .6, a.outputs[0], tint); rough = .42
        tr = _new(t, "ShaderNodeBsdfTranslucent"); _put(t, tr, "Color", _mix(t, .45, col, "#d6e84a")); mx = _new(t, "ShaderNodeMixShader", 700); mx.inputs[0].default_value = .38
        t.links.new(p.outputs[0], mx.inputs[1]); t.links.new(tr.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], out.inputs[0])
    elif kind in ("stone", "concrete", "plaster", "dirt", "sand", "grass"):  #@ stone concrete plaster dirt sand grass
        tint = hexa or {"stone": "#8b8781", "concrete": "#a3a19c", "plaster": "#ded6c8", "dirt": "#5b4330", "sand": "#d3b684", "grass": "#4d5a28"}[kind]; k = {"stone": 2.6, "concrete": 2.2, "plaster": 5, "dirt": 5, "sand": 14, "grass": 3}[kind]
        big = _noise(t, obj, k * .5, 8, .6); fine = _noise(t, obj, k * 12, 8, .72); lo, hi = {"stone": (.35, 1.45), "concrete": (.72, 1.18), "plaster": (.9, 1.08), "dirt": (.4, 1.4), "sand": (.82, 1.12), "grass": (.45, 1.35)}[kind]
        col = _mix(t, .45, _ramp(t, big, [(.28, _rgb(tint, lo)), (.72, _rgb(tint, hi))]), _ramp(t, fine, [(.3, _rgb(tint, lo)), (.7, _rgb(tint, hi))])); rough = .9
        nrm = _bump(t, fine, {"stone": .6, "concrete": .25, "plaster": .3, "dirt": .8, "sand": .35, "grass": .7}[kind], .012, _bump(t, big, .5 if kind in ("stone", "dirt") else .15, .05))
        if kind == "sand": w = _new(t, "ShaderNodeTexWave"); _put(t, w, "Vector", obj); _put(t, w, "Scale", 2.4); _put(t, w, "Distortion", 5.0); _put(t, w, "Detail Scale", .6); nrm = _bump(t, w.outputs[0], .25, .03, nrm)
    elif kind in ("plaid", "wallpaper", "stripes", "giftwrap", "siding"):  #@ plaid wallpaper stripes giftwrap siding
        tint = hexa or {"plaid": "#8a8a90", "wallpaper": "#c9a763", "stripes": "#b3131b", "giftwrap": "#b3131b", "siding": "#8b1a1a"}[kind]; sp = _new(t, "ShaderNodeSeparateXYZ"); t.links.new(uv, sp.inputs[0]); U, V = sp.outputs[0], sp.outputs[1]; rough = .9
        def band(x, period, start, width): return _math(t, "LESS_THAN", _math(t, "FRACT", _math(t, "SUBTRACT", _math(t, "DIVIDE", x, period), start)), width)
        if kind == "plaid":
            dark = _mix(t, .5, tint, _rgb(tint, .25)); a = _mix(t, _math(t, "MULTIPLY", band(U, .26, .1, .42), .55), tint, _rgb(tint, .18)); c = _mix(t, _math(t, "MULTIPLY", band(V, .26, .1, .42), .55), a, _rgb(tint, .18)); w = _math(t, "MAXIMUM", band(U, .26, .74, .07), band(V, .26, .74, .07)); col = _mix(t, _math(t, "MULTIPLY", w, .8), c, "#efe9dc"); _put(t, p, ["Sheen Weight", "Sheen"], .4)
            wv = _new(t, "ShaderNodeTexWave"); wv.bands_direction = "DIAGONAL"; _put(t, wv, "Vector", obj); _put(t, wv, "Scale", 70.0); nrm = _bump(t, wv.outputs[0], .3, .002)
        elif kind == "wallpaper":
            a = _mix(t, band(U, .16, 0, .5), tint, _rgb(tint, 1.28)); a = _mix(t, _math(t, "MAXIMUM", band(U, .16, .0, .03), band(U, .16, .5, .03)), a, _rgb(tint, .45)); dx = _math(t, "MULTIPLY", _math(t, "SUBTRACT", _math(t, "FRACT", _math(t, "DIVIDE", U, .16)), .25), .16); dy = _math(t, "MULTIPLY", _math(t, "SUBTRACT", _math(t, "FRACT", _math(t, "DIVIDE", V, .2)), .5), .2); r = _math(t, "ADD", _math(t, "MULTIPLY", _math(t, "ABSOLUTE", dx), 2.6), _math(t, "ABSOLUTE", dy)); col = _mix(t, _math(t, "LESS_THAN", r, .042), a, "#4d6a45"); n = _noise(t, obj, 3, 8); col = _mix(t, .25, col, _ramp(t, n, [(.3, (.5, .45, .35)), (.7, (1, 1, 1))]), "MULTIPLY")
        elif kind == "stripes": col = _mix(t, band(_math(t, "ADD", U, _math(t, "MULTIPLY", V, .8)), .16, 0, .5), "#f4f1ea", tint); rough = .4
        elif kind == "giftwrap":
            dx = _math(t, "SUBTRACT", _math(t, "FRACT", _math(t, "DIVIDE", U, .11)), .5); dy = _math(t, "SUBTRACT", _math(t, "FRACT", _math(t, "DIVIDE", V, .11)), .5); d = _math(t, "ADD", _math(t, "MULTIPLY", dx, dx), _math(t, "MULTIPLY", dy, dy)); st = _math(t, "LESS_THAN", _math(t, "ADD", _math(t, "ABSOLUTE", _math(t, "MULTIPLY", dx, dy)), _math(t, "MULTIPLY", d, .06)), .0035); f = _math(t, "MULTIPLY", st, _math(t, "LESS_THAN", d, .07)); col = _mix(t, f, tint, "#e9b94a"); _put(t, p, "Metallic", f); rough = .34; nrm = _bump(t, _noise(t, obj, 9, 4), .12, .006)
        else: n = _noise(t, _stretch(t, obj, (1.2, 1.2, 1.2)), 6, 10, .7); flake = _ramp(t, _noise(t, _stretch(t, obj, (5, 5, 1.4)), 2.2, 10, .75), [(.62, (0, 0, 0)), (.65, (1, 1, 1))]); col = _mix(t, _math(t, "MULTIPLY", flake, .75), _ramp(t, n, [(.3, _rgb(tint, .55)), (.7, _rgb(tint, 1.2))]), "#8d8378"); rough = .78; nrm = _bump(t, _noise(t, _stretch(t, obj, (30, 30, 2)), 3, 6), .3, .004)
    elif kind == "shade":  #@ shade
        col = hexa or "#f3dfc0"; rough = .9; c = _rgb(col); _put(t, p, ["Emission Color", "Emission"], (c[0], c[1] * .82, c[2] * .6, 1)); _put(t, p, "Emission Strength", 1.6)
    elif kind == "window":  #@ window
        col = "#ffe2b8"; rough = .08; _put(t, p, ["Emission Color", "Emission"], _rgb(hexa or "#ffd6a0")); _put(t, p, "Emission Strength", 1.5)
    elif kind == "marble":  #@ marble
        tint = hexa or "#ece9e4"; n = _noise(t, obj, 1.6, 10, .62, 1.6); vein = _math(t, "ABSOLUTE", _math(t, "SUBTRACT", n, .5)); col = _ramp(t, vein, [(.0, _rgb(tint, .28)), (.025, _rgb(tint, .75)), (.12, tint)]); rough = .12
    elif kind == "brick":  #@ brick
        tint = hexa or "#94492f"; sep = _new(t, "ShaderNodeSeparateXYZ"); _put(t, sep, "Vector", obj); cmb = _new(t, "ShaderNodeCombineXYZ"); t.links.new(_math(t, "ADD", sep.outputs[0], sep.outputs[1]), cmb.inputs[0]); t.links.new(sep.outputs[2], cmb.inputs[1])
        b = _new(t, "ShaderNodeTexBrick"); _put(t, b, "Vector", cmb.outputs[0]); _put(t, b, "Scale", 1.0); _put(t, b, "Brick Width", .25); _put(t, b, "Row Height", .075); _put(t, b, "Mortar Size", .006); _put(t, b, "Mortar Smooth", .2); _put(t, b, "Color1", _rgb(tint, .7)); _put(t, b, "Color2", _rgb(tint, 1.35)); _put(t, b, "Mortar", _rgb("#b7aea2"))
        n = _noise(t, obj, 30, 8, .7); col = _mix(t, .45, b.outputs[0], _ramp(t, n, [(.3, (.35, .35, .35)), (.7, (1, 1, 1))]), "MULTIPLY"); rough = .88; nrm = _bump(t, n, .3, .004, _bump(t, b.outputs[1], -.8, .012))
    elif kind in ("metal", "steel", "gold", "copper", "chrome", "rust", "brass"):  #@ metal steel gold copper chrome rust brass
        tint = hexa or {"metal": "#9a9da1", "steel": "#c3c6ca", "gold": "#ffcf62", "copper": "#d98a5f", "chrome": "#e9ebee", "rust": "#7d8084", "brass": "#c9a14a"}[kind]; _put(t, p, "Metallic", 1.0); n = _noise(t, obj, 7, 8, .65); base_r = {"metal": .38, "steel": .27, "gold": .2, "copper": .28, "chrome": .04, "rust": .5, "brass": .3}[kind]
        rough = _ramp(t, n, [(.3, (base_r * .7,) * 3), (.75, (min(1, base_r * 1.5),) * 3)]) if kind != "chrome" else .04; col = tint
        if kind == "rust":
            r = _ramp(t, _noise(t, obj, 4, 10, .7), [(.42, (0, 0, 0)), (.56, (1, 1, 1))]); fine = _noise(t, obj, 45, 8, .75); col = _mix(t, r, tint, _ramp(t, fine, [(.3, "#3d1a0c"), (.7, "#a8501f")])); _put(t, p, "Metallic", _math(t, "SUBTRACT", 1.0, r)); rough = _mix(t, r, (.4, .4, .4), (.95, .95, .95)); nrm = _bump(t, _mix(t, r, (.4, .4, .4), fine), .5, .006)
    elif kind == "paint":  #@ paint
        col = hexa or "#b3131b"; rough = .32; _put(t, p, ["Coat Weight", "Clearcoat"], 1.0); _put(t, p, ["Coat Roughness", "Clearcoat Roughness"], .035); n = _noise(t, obj, 90, 2, .5); nrm = _bump(t, n, .02, .001)
    elif kind == "leather":  #@ leather
        tint = hexa or "#5a2f1c"; c = _cells(t, obj, 130, "DISTANCE_TO_EDGE"); n = _noise(t, obj, 6, 6); col = _ramp(t, n, [(.3, _rgb(tint, .55)), (.7, _rgb(tint, 1.35))]); rough = _ramp(t, n, [(.3, (.34, .34, .34)), (.7, (.55, .55, .55))]); nrm = _bump(t, _ramp(t, c, [(0, (0, 0, 0)), (.12, (1, 1, 1))]), .35, .0016)
    elif kind in ("fabric", "velvet"):  #@ fabric velvet
        tint = hexa or ("#7a1220" if kind == "velvet" else "#7c8797"); n = _noise(t, obj, 5, 6); col = _ramp(t, n, [(.3, _rgb(tint, .7)), (.7, _rgb(tint, 1.2))]); rough = .95; _put(t, p, ["Sheen Weight", "Sheen"], .45 if kind == "velvet" else .25); _put(t, p, ["Sheen Tint"], _rgb(tint, 1.6)); _put(t, p, ["Sheen Roughness"], .35)
        a = _new(t, "ShaderNodeTexWave"); _put(t, a, "Vector", obj); _put(t, a, "Scale", 110.0); b = _new(t, "ShaderNodeTexWave"); b.bands_direction = "Z"; _put(t, b, "Vector", obj); _put(t, b, "Scale", 110.0); nrm = _bump(t, _mix(t, .5, a.outputs[0], b.outputs[0]), .1 if kind == "velvet" else .4, .0014)
    elif kind in ("glass", "water", "ice"):  #@ glass water ice
        col = hexa or {"glass": "#ffffff", "water": "#b9e2e6", "ice": "#d3effb"}[kind]; rough = {"glass": .0, "water": .02, "ice": .12}[kind]; _put(t, p, ["Transmission Weight", "Transmission"], 1.0); _put(t, p, "IOR", {"glass": 1.5, "water": 1.333, "ice": 1.31}[kind])
        if kind == "water": nrm = _bump(t, _noise(t, obj, 2.2, 5, .55, .6), .35, .05)
        if kind == "ice": nrm = _bump(t, _noise(t, obj, 5, 8, .6), .4, .02)
    elif kind == "snow":  #@ snow
        col = hexa or "#f3f7fc"; rough = .72; n = _noise(t, obj, 3, 8, .6); sp = _noise(t, obj, 260, 2, .6); _put(t, p, ["Subsurface Weight", "Subsurface"], .35); _put(t, p, "Subsurface Radius", (.05, .07, .12)); _put(t, p, "Subsurface Scale", .4); nrm = _bump(t, sp, .16, .003, _bump(t, n, .35, .04))
    elif kind == "plastic":  #@ plastic
        col = hexa or "#e8483b"; rough = .35; nrm = _bump(t, _noise(t, obj, 160, 2), .03, .0008)
    elif kind == "rubber":  #@ rubber
        col = hexa or "#1b1b1d"; rough = .82; nrm = _bump(t, _noise(t, obj, 120, 4), .12, .001)
    elif kind == "ceramic":  #@ ceramic
        col = hexa or "#f2efe8"; rough = .16; _put(t, p, ["Coat Weight", "Clearcoat"], .6)
    elif kind == "skin":  #@ skin
        col = hexa or "#d8a184"; rough = .48; _put(t, p, ["Subsurface Weight", "Subsurface"], .18); _put(t, p, "Subsurface Radius", (.012, .004, .002)); nrm = _bump(t, _cells(t, obj, 420), .06, .0006)
    elif kind == "paper":  #@ paper
        col = hexa or "#f4efe4"; rough = .95; nrm = _bump(t, _noise(t, obj, 60, 6), .08, .001)
    elif kind == "light":  #@ light
        c = _rgb(hexa or "#ffc98a"); _put(t, p, ["Emission Color", "Emission"], c); _put(t, p, "Emission Strength", 14.0); col = hexa or "#ffc98a"
    else: col = hexa or "#9a9a9a"; print("Hinweis: Material '" + kind + "' gibt es nicht, einfache Farbe genommen.")
    if col is not None: _put(t, p, "Base Color", col if hasattr(col, "is_output") else _rgb(col))
    for e in extras:
        e = e.strip().lower()
        if e == "far":  # Dunst: weit weg wird der Boden blasser, wie in echt
            cd = _new(t, "ShaderNodeCameraData"); em = _new(t, "ShaderNodeEmission", 500, -400); em.inputs[0].default_value = _rgb("#aebccb"); em.inputs[1].default_value = .62; mx = _new(t, "ShaderNodeMixShader", 700); far = _math(t, "MULTIPLY", _math(t, "SUBTRACT", 1.0, _math(t, "POWER", 2.718, _math(t, "MULTIPLY", cd.outputs[2], -.0028))), .92)
            t.links.new(far, mx.inputs[0]); t.links.new(p.outputs[0], mx.inputs[1]); t.links.new(em.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], out.inputs[0]); continue
        src = _put(t, p, "Base Color", p.inputs["Base Color"].links[0].from_socket if p.inputs["Base Color"].links else tuple(p.inputs["Base Color"].default_value))
        have = src.links[0].from_socket if src.links else tuple(src.default_value)
        if e == "snow": g = _new(t, "ShaderNodeNewGeometry"); s = _new(t, "ShaderNodeSeparateXYZ"); t.links.new(g.outputs["Normal"], s.inputs[0]); f = _ramp(t, _math(t, "ADD", s.outputs[2], _math(t, "MULTIPLY", _noise(t, obj, 9, 6), .5)), [(.72, (0, 0, 0)), (.86, (1, 1, 1))]); c = _mix(t, f, have, "#f3f7fc")
        elif e == "worn": f = _ramp(t, _noise(t, obj, 9, 10, .75), [(.56, (0, 0, 0)), (.66, (1, 1, 1))]); c = _mix(t, _math(t, "MULTIPLY", f, .6), have, "#b9ada0")
        else: f = _ramp(t, _noise(t, obj, 2.5, 10, .7), [(.4, (0, 0, 0)), (.75, (1, 1, 1))]); c = _mix(t, _math(t, "MULTIPLY", f, .6), have, "#3b2d20", "MIX")
        t.links.new(c, src)
        if e == "snow" and p.inputs["Metallic"].default_value > 0 and not p.inputs["Metallic"].links: t.links.new(_math(t, "SUBTRACT", 1.0, f), p.inputs["Metallic"])
    if hasattr(rough, "is_output"): _put(t, p, "Roughness", rough)
    else: _put(t, p, "Roughness", rough)
    if nrm is not None: _put(t, p, "Normal", nrm)
    m.diffuse_color = _rgb(hexa or {"wood": "#a8743f", "dark_wood": "#5a3620", "planks": "#a8743f", "bark": "#6b5140", "leaf": "#4f7a2c", "snow": "#f3f7fc", "grass": "#4c6b27", "gold": "#ffcf62", "paint": "#b3131b", "velvet": "#7a1220", "leather": "#5a2f1c", "brick": "#94492f", "dirt": "#5b4330", "sand": "#d3b684"}.get(kind, "#b0b0b0"))
    return m

# ---------- Grundfunktionen für eigene Formen ----------
def _place(o, at=(0, 0, 0), rot=(0, 0, 0)):
    o.location = at; o.rotation_euler = [math.radians(a) for a in rot]; return o

def _smooth(me, angle=35):
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    if hasattr(me, "set_sharp_from_angle"): me.set_sharp_from_angle(angle=math.radians(angle))
    elif hasattr(me, "use_auto_smooth"): me.use_auto_smooth = True; me.auto_smooth_angle = math.radians(angle)

def mk_mesh(name, verts, faces, stuff="paint", at=(0, 0, 0), rot=(0, 0, 0), smooth=35, uvs=None):
    """Eigenes Netz aus Punkten und Flächen, mit Material, Glättung und nach außen zeigenden Flächen."""
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update(); b = bmesh.new(); b.from_mesh(me); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(me); b.free()
    return _finish(name, me, stuff, at, rot, smooth, uvs)

def _mark(me, uvs=None, offs=None):
    """Merkt sich an jedem Punkt seine Werkstoff-Position (Maserung bleibt beim Drehen, Verbinden und Exportieren) und legt UVs in Metern an."""
    n = len(me.vertices); co = [0.0] * (n * 3); me.vertices.foreach_get("co", co); k = len(bpy.data.meshes) * 1.713 % 40; a = me.attributes.new("mk_pos", "FLOAT_VECTOR", "POINT")
    a.data.foreach_set("vector", [co[i] + (offs[i // 3] if offs else k) * (1 if i % 3 else .37) for i in range(n * 3)]); u = me.uv_layers.new(name="UVMap"); out = [0.0] * (len(me.loops) * 2)
    for q in me.polygons:
        x, y, z = q.normal; ax = 0 if abs(x) >= abs(y) and abs(x) >= abs(z) else (1 if abs(y) >= abs(z) else 2)
        for li in q.loop_indices:
            v = me.loops[li].vertex_index
            if uvs: out[li * 2] = uvs[v][0]; out[li * 2 + 1] = uvs[v][1]
            else: c = co[v * 3:v * 3 + 3]; out[li * 2] = c[1] if ax == 0 else c[0]; out[li * 2 + 1] = c[1] if ax == 2 else c[2]
    u.data.foreach_set("uv", out)

def _finish(name, me, stuff, at, rot, smooth=35, uvs=None):
    _mark(me, uvs)
    if smooth: _smooth(me, smooth)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    if isinstance(stuff, str) and ("wood" in stuff or "planks" in stuff):
        s = [max([v.co[i] for v in me.vertices]) - min([v.co[i] for v in me.vertices]) for i in range(3)]; me.materials.append(mk_mat(stuff, "xyz"[s.index(max(s))]))
    else: me.materials.append(mk_mat(stuff))
    return _place(o, at, rot)

def mk_box(name, size, at=(0, 0, 0), stuff="wood", bevel=.01, rot=(0, 0, 0), segments=3):
    """Quader mit weichen Kanten. size=(x,y,z), at = Mitte, bevel = Kantenradius in Metern."""
    b = bmesh.new(); bmesh.ops.create_cube(b, size=1)
    for v in b.verts: v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    r = min(bevel, min(size) * .49)
    if r > 0: bmesh.ops.bevel(b, geom=list(b.edges), offset=r, segments=segments, profile=.5, affect="EDGES")
    me = bpy.data.meshes.new(name); b.to_mesh(me); b.free(); return _finish(name, me, stuff, at, rot, 40)

def mk_lathe(name, profile, stuff="ceramic", at=(0, 0, 0), rot=(0, 0, 0), segments=64, curve=True):
    """Gedrehte Form (Vase, Rad, Säule, Glocke, Schraube). profile = [(radius, höhe), …] von unten nach oben; curve=True rundet dazwischen."""
    pts = _curve([Vector((r, 0, z)) for r, z in profile], 6) if curve and len(profile) > 2 else [Vector((r, 0, z)) for r, z in profile]
    v = []; f = []; n = len(pts)
    for i in range(segments):
        a = math.tau * i / segments
        for q in pts: v.append((max(0, q.x) * math.cos(a), max(0, q.x) * math.sin(a), q.z))
    for i in range(segments):
        k = (i + 1) % segments
        for j in range(n - 1): f.append((i * n + j, k * n + j, k * n + j + 1, i * n + j + 1))
    if pts[0].x > .0005: f.append([i * n for i in range(segments)][::-1])
    if pts[-1].x > .0005: f.append([i * n + n - 1 for i in range(segments)])
    o = mk_mesh(name, v, f, stuff, at, rot, 40); _weld(o); return o

def _weld(o, d=.0002):
    b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=d); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(o.data); b.free()

def _curve(pts, steps=6, closed=False):
    """Weiche Kurve genau durch alle Punkte."""
    p = [Vector(x) for x in pts]; n = len(p)
    if n < 3 or steps < 2: return p
    out = []; last = n if closed else n - 1
    for i in range(last):
        a = p[(i - 1) % n] if closed or i > 0 else p[0] * 2 - p[1]; b = p[i]; c = p[(i + 1) % n]; d = p[(i + 2) % n] if closed or i < n - 2 else p[-1] * 2 - p[-2]
        for k in range(steps):
            t = k / steps; out.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t))
    if not closed: out.append(p[-1])
    return out

def _tube(v, f, pts, radii, sides, cap=True, flat=1.0, side=None):
    """Hängt ein Rohr an die Listen an (Rahmen wandert ohne Verdrehen mit)."""
    n = len(pts); base = len(v); d = (pts[1] - pts[0]).normalized(); up = side.normalized() if side else (Vector((0, 0, 1)) if abs(d.z) < .92 else Vector((1, 0, 0))); u = d.cross(up).normalized()
    for i in range(n):
        e = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]); e = e.normalized() if e.length > 1e-9 else d
        if i: u = d.rotation_difference(e) @ u
        d = e; w = d.cross(u); r = radii[i]
        for k in range(sides):
            a = math.tau * k / sides; v.append(pts[i] + (u * math.cos(a) + w * math.sin(a) * flat) * r)
    for i in range(n - 1):
        for k in range(sides): q = (k + 1) % sides; f.append((base + i * sides + k, base + i * sides + q, base + (i + 1) * sides + q, base + (i + 1) * sides + k))
    if cap: f.append(tuple([base + k for k in range(sides)][::-1])); f.append(tuple([base + (n - 1) * sides + k for k in range(sides)]))

def mk_tube(name, points, radius=.02, stuff="metal", at=(0, 0, 0), rot=(0, 0, 0), sides=16, curve=True, flat=1.0, closed=False):
    """Rohr, Kabel, Kufe, Bügel, Ast entlang von Punkten. radius = Zahl oder Liste (ein Wert je Punkt); flat=.4 macht es flach."""
    p = _curve(points, 8 if curve else 1, closed); r = list(radius) if isinstance(radius, (list, tuple)) else [radius] * len(points); k = []
    for i in range(len(p)): x = i / max(1, len(p) - 1) * (len(r) - 1); j = min(int(x), len(r) - 2) if len(r) > 1 else 0; k.append(r[j] + (r[min(j + 1, len(r) - 1)] - r[j]) * (x - j))
    if closed: p.append(p[0]); k.append(k[0])
    v = []; f = []; _tube(v, f, p, k, sides, not closed, flat); return mk_mesh(name, v, f, stuff, at, rot, 50)

def mk_plate(name, outline, thick=.03, stuff="wood", at=(0, 0, 0), rot=(0, 0, 0), curve=True, bevel=.004):
    """Platte mit frei gezeichnetem Umriss: outline = [(x,z), …] rundherum, steht aufrecht (Dicke in y). curve=True macht die Kontur weich."""
    p = _curve([Vector((x, 0, z)) for x, z in outline], 8 if curve else 1, True); b = bmesh.new(); vs = [b.verts.new((q.x, -thick / 2, q.z)) for q in p]; face = b.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(b, geom=[face]); bmesh.ops.translate(b, vec=(0, thick, 0), verts=[g for g in ext["geom"] if isinstance(g, bmesh.types.BMVert)]); bmesh.ops.recalc_face_normals(b, faces=b.faces)
    if bevel > 0:
        rim = [e for e in b.edges if len(e.link_faces) == 2 and any([len(x.verts) > 4 for x in e.link_faces])]; bmesh.ops.bevel(b, geom=rim, offset=min(bevel, thick * .45), segments=3, profile=.5, affect="EDGES")
    bmesh.ops.triangulate(b, faces=[x for x in b.faces if len(x.verts) > 4]); me = bpy.data.meshes.new(name); b.to_mesh(me); b.free(); return _finish(name, me, stuff, at, rot, 40)

def mk_loft(name, sections, stuff="paint", thick=0.0, at=(0, 0, 0), rot=(0, 0, 0), closed=False, caps=True, steps=6):
    """Weiche Haut durch Querschnitte (Karosserie, Rumpf, Schlittenwanne, Flosse, Sitz). sections = Liste von Querschnitten, jeder mit gleich vielen Punkten (x,y,z).
    closed=True: jeder Querschnitt ist ein geschlossener Ring. thick > 0 gibt der offenen Haut eine Wandstärke."""
    rows = [_curve(s, steps, closed) for s in sections]; n = len(rows[0]); cols = [_curve([r[i] for r in rows], steps) for i in range(n)]; m = len(cols[0]); v = [cols[i][j] for i in range(n) for j in range(m)]; f = []
    for i in range(n if closed else n - 1):
        k = (i + 1) % n
        for j in range(m - 1): f.append((i * m + j, k * m + j, k * m + j + 1, i * m + j + 1))
    if closed and caps: f.append([i * m for i in range(n)][::-1]); f.append([i * m + m - 1 for i in range(n)])
    o = mk_mesh(name, v, f, stuff, at, rot, 50)
    if thick > 0 and not closed: s = o.modifiers.new("Dicke", "SOLIDIFY"); s.thickness = thick; s.offset = 0; e = o.modifiers.new("Kante", "BEVEL"); e.width = min(thick * .4, .01); e.segments = 3; e.limit_method = "ANGLE"
    return o

def mk_cushion(name, size, at=(0, 0, 0), stuff="velvet", rot=(0, 0, 0), puff=.5):
    """Gepolstertes Kissen, Sitz, Matratze mit Naht rundherum. size=(x,y,z)."""
    v = []; f = []; n = 28; p = 2 / (3.2 + puff)
    for i in range(n + 1):
        a = -math.pi / 2 + math.pi * i / n
        for k in range(n * 2):
            b = math.tau * k / (n * 2); s = math.copysign(abs(math.cos(b)) ** (p * .72), math.cos(b)); c = math.copysign(abs(math.sin(b)) ** (p * .72), math.sin(b)); r = abs(math.cos(a)) ** (.42)
            v.append((s * r * size[0] / 2, c * r * size[1] / 2, math.copysign(abs(math.sin(a)) ** .8, a) * size[2] / 2 * (1 - .10 * (abs(s) ** 6 + abs(c) ** 6))))
    for i in range(n):
        for k in range(n * 2): q = (k + 1) % (n * 2); f.append((i * n * 2 + k, i * n * 2 + q, (i + 1) * n * 2 + q, (i + 1) * n * 2 + k))
    o = mk_mesh(name, v, f, stuff, at, rot, 60); _weld(o); ring = [(math.copysign(abs(math.cos(b)) ** (p * .72), math.cos(b)) * size[0] / 2, math.copysign(abs(math.sin(b)) ** (p * .72), math.sin(b)) * size[1] / 2, 0) for b in [math.tau * k / 40 for k in range(40)]]
    s = mk_tube(name + " Naht", ring, min(size) * .035, stuff, sides=8, closed=True); s.parent = o; return o

def mk_ball(name, radius, at=(0, 0, 0), stuff="plastic", scale=(1, 1, 1), rough=0.0, seed=1):
    """Kugel oder Klumpen: rough > 0 verformt sie zu Stein, Schneeklumpen, Teig."""
    b = bmesh.new(); bmesh.ops.create_icosphere(b, subdivisions=5, radius=1); o = Vector((seed * 7.3, seed * 3.1, seed * 5.7))
    for v in b.verts:
        d = v.co.normalized(); k = 1 + rough * (noise.fractal(d * 1.3 + o, .9, 2.1, 5) * .9 + noise.noise(d * 5 + o) * .12); v.co = Vector((d.x * scale[0], d.y * scale[1], d.z * scale[2])) * radius * k
    me = bpy.data.meshes.new(name); b.to_mesh(me); b.free(); return _finish(name, me, stuff, at, (0, 0, 0), 60)

def mk_text(text, size=.3, depth=.03, at=(0, 0, 0), stuff="metal", rot=(90, 0, 0)):
    """3D-Schrift, mittig, aufrecht."""
    c = bpy.data.curves.new(text, "FONT"); c.body = text; c.size = size; c.extrude = depth / 2; c.bevel_depth = min(depth * .12, size * .02); c.bevel_resolution = 3; c.align_x = "CENTER"
    o = bpy.data.objects.new(text, c); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); me.materials.clear(); return _finish(text, me, stuff, at, rot, 30)

def mk_copy(o, at=None, rot=None, mirror=None, name=None):
    """Kopie. mirror="y" spiegelt an der Mitte (linke und rechte Seite)."""
    c = o.copy(); c.data = o.data.copy() if mirror else o.data; c.name = name or o.name + " Kopie"; bpy.context.scene.collection.objects.link(c)
    if at is not None: c.location = at
    if rot is not None: c.rotation_euler = [math.radians(a) for a in rot]
    if mirror:
        bpy.context.view_layer.update(); i = "xyz".index(mirror); s = Matrix.Scale(-1, 4, Vector([1.0 if k == i else 0.0 for k in range(3)])); w = s @ o.matrix_basis; c.data.transform(w); c.data.flip_normals(); c.matrix_basis = Matrix.Identity(4)
    for k in o.children: q = mk_copy(k, mirror=mirror); q.parent = None if mirror else c
    return c

# ---------- Feine Teile: Polster, Kassetten, Beschläge, Zierrat ----------
def mk_join(name, objs, at=None, rot=None):
    """Mehrere Teile zu EINEM Objekt verbinden (Materialien, Rundungen und Maserung bleiben). at/rot stellt das fertige Stück auf."""
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); b = bmesh.new(); mats = []; allo = []
    for o in objs: allo.extend([o] + [c for c in o.children_recursive if c not in objs])
    for o in [x for x in allo if x.type == "MESH"]:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg); me.transform(o.matrix_world)
        if o.matrix_world.determinant() < 0: me.flip_normals()
        idx = []
        for m in (me.materials if len(me.materials) else [mk_mat("paint")]):
            if m not in mats: mats.append(m)
            idx.append(mats.index(m))
        for q in me.polygons: q.material_index = idx[min(q.material_index, len(idx) - 1)]
        b.from_mesh(me); bpy.data.meshes.remove(me)
    out = bpy.data.meshes.new(name); b.to_mesh(out); b.free()
    for m in mats: out.materials.append(m)
    for o in allo: bpy.data.objects.remove(o)
    r = bpy.data.objects.new(name, out); bpy.context.scene.collection.objects.link(r); return _place(r, at or (0, 0, 0), rot or (0, 0, 0))

def _parts(name, parts, at=(0, 0, 0), rot=(0, 0, 0), smooth=35):
    """parts = {material: (punkte, flächen)} -> ein Objekt mit mehreren Materialien."""
    v = []; f = []; mi = []; offs = []; mats = []
    for stuff, p in parts.items():
        if not p[1]: continue
        k = len(v); v.extend(p[0]); f.extend([tuple([i + k for i in q]) for q in p[1]]); mi.extend([len(mats)] * len(p[1])); mats.append(stuff); offs.extend(p[2] if len(p) > 2 and len(p[2]) == len(p[0]) else [len(mats) * 3.7] * len(p[0]))
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.update(); me.polygons.foreach_set("material_index", mi)
    for m in mats: q = m.split("|"); me.materials.append(mk_mat(q[0], q[1] if len(q) > 1 else "x"))
    _mark(me, None, offs)
    if smooth: _smooth(me, smooth)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return _place(o, at, rot)

def _brick(parts, stuff, lo, hi, m=None, chamfer=0.0, rnd=None):
    """Quader (Ecken lo, hi) an eine Teileliste hängen; Holz bekommt die Maserung längs, jedes Brett sieht anders aus."""
    s = [hi[i] - lo[i] for i in range(3)]
    if min(s) <= 1e-5: return
    if "wood" in stuff or "planks" in stuff: stuff = stuff.split("|")[0] + "|" + "xyz"[s.index(max(s))]
    p = parts.setdefault(stuff, ([], [], [])); k = len(p[0]); c = min(chamfer, min(s) * .4); q = []
    if c > 0:
        for z, i in ((lo[2], c), (lo[2] + c, 0), (hi[2] - c, 0), (hi[2], c)): q.extend([Vector((lo[0] + i + (c if j in (1, 4) else 0) * 0, lo[1] + i, z)) if j == 0 else Vector((hi[0] - i, lo[1] + i, z)) if j == 1 else Vector((hi[0] - i, hi[1] - i, z)) if j == 2 else Vector((lo[0] + i, hi[1] - i, z)) for j in range(4)])
        f = [(3, 2, 1, 0), (12, 13, 14, 15)] + [(r * 4 + j, r * 4 + (j + 1) % 4, r * 4 + 4 + (j + 1) % 4, r * 4 + 4 + j) for r in range(3) for j in range(4)]
    else: q = [Vector((x, y, z)) for z in (lo[2], hi[2]) for x, y in ((lo[0], lo[1]), (hi[0], lo[1]), (hi[0], hi[1]), (lo[0], hi[1]))]; f = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    p[0].extend([m @ x for x in q] if m else q); p[1].extend([tuple([k + i for i in g]) for g in f]); r = rnd.uniform(0, 40) if rnd else (len(p[0]) * .731) % 40; p[2].extend([r] * len(q))

def mk_studs(points, spacing=.05, radius=.008, stuff="gold", at=(0, 0, 0), rot=(0, 0, 0), curve=True, name="Nieten", closed=False):
    """Reihe kleiner Nieten, Perlen, Glöckchen oder Lichter entlang einer Linie."""
    p = _curve(points, 14 if curve else 1, closed) + ([Vector(points[0])] if closed else []); d = [0.0]; v = []; f = []
    for i in range(1, len(p)): d.append(d[-1] + (p[i] - p[i - 1]).length)
    n = max(1, int(d[-1] / spacing)); j = 0
    for i in range(n + (0 if closed else 1)):
        t = d[-1] * i / n
        while j < len(d) - 2 and d[j + 1] < t: j += 1
        c = p[j].lerp(p[j + 1], (t - d[j]) / max(1e-9, d[j + 1] - d[j])); _dot(v, f, c, radius)
    return mk_mesh(name, v, f, stuff, at, rot, 80)

def _dot(v, f, c, r, n=8):
    k = len(v); v.append(c + Vector((0, 0, -r)))
    for a in (1, 2, 3): v.extend([c + Vector((math.cos(math.tau * i / n) * math.sin(math.pi * a / 4), math.sin(math.tau * i / n) * math.sin(math.pi * a / 4), -math.cos(math.pi * a / 4))) * r for i in range(n)])
    v.append(c + Vector((0, 0, r)))
    for i in range(n):
        j = (i + 1) % n; f.extend([(k, k + 1 + j, k + 1 + i), (k + 3 * n + 1, k + 1 + 2 * n + i, k + 1 + 2 * n + j)]); f.extend([(k + 1 + a * n + i, k + 1 + a * n + j, k + 1 + (a + 1) * n + j, k + 1 + (a + 1) * n + i) for a in range(2)])

def mk_tufted(name, size, at=(0, 0, 0), stuff="leather", rot=(0, 0, 0), depth=.08, step=.14, buttons="gold", top=None):
    """Chesterfield-Polster mit Rauten und Knöpfen. size=(breite, höhe), steht aufrecht und zeigt nach vorn (-y); at = Mitte unten, Rückseite an der Wand.
    rot=(-90,0,0) legt es hin (Sitz). top=[(0..1, 0..1), …] formt die Oberkante, z. B. [(0,.8),(.5,1),(1,.8)]."""
    W, H = size; nx = min(170, max(24, int(W / step * 14))); nz = min(170, max(24, int(H / step * 14))); v = []; f = []; sx = step; sz = step * 1.3
    def edge(x):
        if not top: return H
        u = x / W + .5
        for i in range(len(top) - 1):
            if u <= top[i + 1][0] or i == len(top) - 2: k = (u - top[i][0]) / max(1e-6, top[i + 1][0] - top[i][0]); k = max(0, min(1, k)); k = k * k * (3 - 2 * k); return H * (top[i][1] + (top[i + 1][1] - top[i][1]) * k)
    def bulge(x, z, h):
        d = min(x + W / 2, W / 2 - x, z, h - z); e = max(0, min(1, d / (step * .42))); a = x / sx + z / sz; b = x / sx - z / sz; return depth * math.sqrt(max(0, 1 - (1 - e) ** 2)) * (.42 + .58 * (abs(math.sin(math.pi * a)) * abs(math.sin(math.pi * b))) ** .36)
    for i in range(nx + 1):
        x = (i / nx - .5) * W; h = edge(x)
        for j in range(nz + 1): z = h * j / nz; v.append((x, -bulge(x, z, h), z))
    for i in range(nx):
        for j in range(nz): k = i * (nz + 1) + j; f.append((k, k + nz + 1, k + nz + 2, k + 1))
    rim = [i * (nz + 1) for i in range(nx + 1)] + [nx * (nz + 1) + j for j in range(1, nz + 1)] + [i * (nz + 1) + nz for i in range(nx - 1, -1, -1)] + [j for j in range(nz - 1, 0, -1)]; k = len(v); v.extend([(v[i][0], .012, v[i][2]) for i in rim]); n = len(rim); f.extend([(rim[i], rim[(i + 1) % n], k + (i + 1) % n, k + i) for i in range(n)]); f.append(tuple([k + i for i in range(n)]))
    o = mk_mesh(name, v, f, stuff, (0, 0, 0), (0, 0, 0), 75); bv = []; bf = []
    for a in range(-60, 61):
        for b in range(-60, 61):
            x = (a + b) / 2 * sx; z = (a - b) / 2 * sz
            if abs(x) < W / 2 - step * .3 and step * .3 < z < edge(x) - step * .3: _dot(bv, bf, Vector((x, -bulge(x, z, edge(x)) - .001, z)), step * .062)
    return mk_join(name, [o] + ([mk_mesh("Knöpfe", bv, bf, buttons, smooth=80)] if bf and buttons else []), at, rot)

def mk_band(name, points, width=.04, stuff="leather", thick=.004, side=(0, 0, 1), at=(0, 0, 0), rot=(0, 0, 0), curve=True, closed=False, wave=0.0, seed=1):
    """Flaches Band: Gurt, Schleifenband, Schal, Fahne. side = Richtung der Bandbreite, wave > 0 macht Stofffalten."""
    p = _curve(points, 10 if curve else 1, closed); m = 6; v = []; f = []; uv = []; n = len(p); dist = 0.0; S = Vector(side)
    for i in range(n):
        d = (p[(i + 1) % n] - p[i - 1]) if closed else (p[min(i + 1, n - 1)] - p[max(0, i - 1)]); d = d.normalized(); s = S - d * S.dot(d); s = s.normalized() if s.length > .05 else d.orthogonal().normalized(); u = d.cross(s).normalized(); dist += (p[i] - p[i - 1]).length if i else 0; ring = []
        for k in range(m + 1): a = k / m - .5; w = noise.noise(Vector((a * 3 + seed, dist * 5, seed))) * wave; ring.append((p[i] + s * a * width + u * (w + thick / 2), (a * width, dist)))
        for k in range(m, -1, -1): a = k / m - .5; w = noise.noise(Vector((a * 3 + seed, dist * 5, seed))) * wave; ring.append((p[i] + s * a * width + u * (w - thick / 2), (a * width, dist)))
        v.extend([q[0] for q in ring]); uv.extend([q[1] for q in ring])
    r = 2 * (m + 1)
    for i in range(n if closed else n - 1): j = (i + 1) % n; f.extend([(i * r + k, i * r + (k + 1) % r, j * r + (k + 1) % r, j * r + k) for k in range(r)])
    if not closed: f.append(tuple(range(r))[::-1]); f.append(tuple([(n - 1) * r + k for k in range(r)]))
    return mk_mesh(name, v, f, stuff, at, rot, 50, uv)

def mk_bow(at=(0, 0, 0), size=.3, stuff="gold", name="Schleife", rot=(0, 0, 0)):
    """Geschenkschleife mit vielen Schlaufen und zwei Bandenden; liegt auf at."""
    o = []; w = size * .2
    for n, r, h, a0 in ((6, 1.0, .20, 0), (6, .78, .42, .52), (3, .42, .58, .2)):
        for i in range(n): a = a0 + math.tau * i / n; c = Vector((math.cos(a), math.sin(a), 0)); L = size * .56 * r; z = size * h; o.append(mk_band("s", [c * L * .02 + Vector((0, 0, z * .35)), c * L * .45 + Vector((0, 0, z * .95 + L * .16)), c * L * .92 + Vector((0, 0, z * .95 + L * .10)), c * L * 1.0 + Vector((0, 0, z * .6 + L * .0)), c * L * .72 + Vector((0, 0, z * .32)), c * L * .02 + Vector((0, 0, z * .15))], w * (1 if r > .5 else .85), stuff, size * .006, (-c.y, c.x, 0)))
    for a in (.35, 2.5): c = Vector((math.cos(a), math.sin(a), 0)); o.append(mk_band("e", [Vector((0, 0, size * .06)), c * size * .4 + Vector((0, 0, size * .09)), c * size * .7 + Vector((0, 0, size * .02)), c * size * .92 + Vector((0, 0, size * .012))], w, stuff, size * .006, (-c.y, c.x, 0)))
    ring = [(math.cos(t) * size * .1, 0, size * .3 + math.sin(t) * size * .1) for t in [math.tau * k / 10 for k in range(10)]]; o.append(mk_band("k", ring, w * .9, stuff, size * .006, (0, 1, 0), closed=True)); return mk_join(name, o, at, rot)

def mk_panel(name, size, at=(0, 0, 0), stuff="wood", rot=(0, 0, 0), thick=.03, frame=.07, style="raised"):
    """Tür, Schubladenfront, Kopfteil, Vertäfelung: Rahmen mit Füllung, zeigt nach vorn (-y), at = Mitte. style: raised (Kassette) flat planks arch (Bogen) glass."""
    w, h = size; t = thick; fr = min(frame, w * .3, h * .3); base, _, col = stuff.partition(":"); c = min(.006, fr * .12); P = {}; hw = w / 2 - fr; hh = h / 2 - fr
    _brick(P, stuff, (-w / 2, -t / 2, -h / 2), (-hw, t / 2, h / 2), None, c); _brick(P, stuff, (hw, -t / 2, -h / 2), (w / 2, t / 2, h / 2), None, c); _brick(P, stuff, (-hw, -t / 2, -h / 2), (hw, t / 2, -hh), None, c)
    o = []; field = stuff if style != "glass" else "window"; rise = hw * .55 if style == "arch" else 0
    if style == "arch":
        n = 18; v = []; f = []
        for i in range(n + 1): a = math.pi * i / n; x = -math.cos(a) * hw; z = hh - rise + math.sin(a) * rise; v.extend([(x, -t / 2, z), (x, -t / 2, h / 2), (x, t / 2, z), (x, t / 2, h / 2)])
        for i in range(n): k = i * 4; f.extend([(k, k + 4, k + 5, k + 1), (k + 2, k + 3, k + 7, k + 6), (k, k + 2, k + 6, k + 4), (k + 1, k + 5, k + 7, k + 3)])
        o.append(mk_mesh("b", v, f, stuff))
    else: _brick(P, stuff, (-hw, -t / 2, hh), (hw, t / 2, h / 2), None, c)
    if style == "planks":
        n = max(2, int(2 * hw / .11))
        for i in range(n): x0 = -hw + 2 * hw * i / n; _brick(P, stuff, (x0 + .001, -t * .18, -hh), (x0 + 2 * hw / n - .001, t * .3, hh), None, .005)
    else:
        _brick(P, field, (-hw, -t * .08, -hh), (hw, t * .3, hh if style != "arch" else hh - .001 + 0))
        if style in ("raised", "arch") and min(hw, hh) > .03:
            g = min(.045, min(hw, hh) * .35); top = hh - g; ps = [(-hw + g, -hh + g), (hw - g, -hh + g)] + ([(hw - g, top)] + [(-hw + g, top)] if style == "raised" else [(math.cos(math.pi * i / 16) * (hw - g), hh - rise - g * .3 + math.sin(math.pi * i / 16) * (rise - g * .4)) for i in range(17)]); n = len(ps); cx = sum([q[0] for q in ps]) / n; cz = sum([q[1] for q in ps]) / n; k = 1 - g * .45 / min(hw, hh); v = [(x, -t * .08, z) for x, z in ps] + [(cx + (x - cx) * k, -t * .36, cz + (z - cz) * k) for x, z in ps]; o.append(mk_mesh("f", v, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple([n + i for i in range(n)])], stuff))
        for x0, z0, x1, z1 in ((-hw, -hh, hw, -hh + .009), (-hw, -hh, -hw + .009, hh - rise), (hw - .009, -hh, hw, hh - rise)) + (((-hw, hh - .009, hw, hh),) if style != "arch" else ()): _brick(P, stuff, (x0, -t * .34, z0), (x1, -t * .05, z1), None, .003)
    if style == "glass": _brick(P, stuff, (-.012, -t * .3, -hh), (.012, t * .35, hh), None, .003); _brick(P, stuff, (-hw, -t * .3, -.012), (hw, t * .35, .012), None, .003)
    return mk_join(name, [_parts("p", P)] + o, at, rot)

def mk_knob(at=(0, 0, 0), radius=.016, stuff="brass", rot=(90, 0, 0), name="Knauf"):
    """Möbelknauf mit Rosette, zeigt nach vorn (-y)."""
    r = radius; return mk_lathe(name, [(r * 1.15, 0), (r * 1.15, r * .12), (r * .45, r * .3), (r * .4, r * .8), (r * .95, r * 1.2), (r, r * 1.6), (r * .6, r * 1.95), (0, r * 2.02)], stuff, at, rot, 28)

def mk_handle(at=(0, 0, 0), length=.12, stuff="brass", vertical=True, name="Griff"):
    """Bügelgriff mit zwei Rosetten, zeigt nach vorn (-y)."""
    L = length / 2; d = length * .26; o = [mk_tube("g", [(0, 0, -L), (0, -d * .8, -L * .95), (0, -d, -L * .5), (0, -d * 1.08, 0), (0, -d, L * .5), (0, -d * .8, L * .95), (0, 0, L)], [length * .04, length * .035, length * .035, length * .055, length * .035, length * .035, length * .04], stuff, sides=12)]
    o.extend([mk_lathe("r", [(length * .11, 0), (length * .1, length * .03), (length * .04, length * .06)], stuff, (0, 0, z), (90, 0, 0), 20) for z in (-L, L)]); return mk_join(name, o, at, (0, 0, 0) if vertical else (0, 90, 0))

def mk_leg(at=(0, 0, 0), height=.6, width=.05, stuff="wood", kind="taper", name="Bein"):
    """Möbelbein auf dem Boden bei at. kind: taper (eckig, verjüngt) turned (gedrechselt) bun (Kugelfuß)."""
    w = width / 2; H = height
    if kind == "taper": v = [(x * k, y * k, z) for z, k in ((0, w * .55), (H * .72, w), (H, w)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; o = mk_mesh(name, v, [(3, 2, 1, 0), (8, 9, 10, 11)] + [(r * 4 + i, r * 4 + (i + 1) % 4, r * 4 + 4 + (i + 1) % 4, r * 4 + 4 + i) for r in (0, 1) for i in range(4)], stuff, at); m = o.modifiers.new("Kante", "BEVEL"); m.width = w * .12; m.segments = 3; return o
    if kind == "bun": return mk_lathe(name, [(w * .7, 0), (w * 1.15, H * .3), (w * 1.1, H * .6), (w * .6, H * .85), (w * .8, H)], stuff, at, segments=36)
    return mk_lathe(name, [(w * .55, 0), (w * .8, H * .04), (w * .5, H * .1), (w * .62, H * .3), (w * .95, H * .52), (w * .55, H * .6), (w * 1.0, H * .64), (w * .55, H * .68), (w, H * .74), (w, H)], stuff, at, segments=36)

def mk_scroll(name="Ranke", points=None, size=.2, stuff="gold", at=(0, 0, 0), rot=(0, 0, 0), radius=None, flip=False, leaves=True, turns=1.4):
    """Geschwungene Zierranke mit Schnecke und Blättern, flach vor einer Fläche (xz-Ebene, zeigt nach -y). points = eigener Weg der Ranke [(x,z), …], am Ende rollt sie sich ein."""
    r = radius or size * .035; q = [Vector((x, 0, z)) for x, z in (points or [(-size, -size * .45), (-size * .45, -size * .5), (0, -size * .1), (size * .15, size * .35)])]; e = q[-1]; d = (q[-1] - q[-2]).normalized(); n = Vector((d.z, 0, -d.x)); R = size * .36; c = e + n * R; a0 = math.atan2(e.z - c.z, e.x - c.x); m = int(turns * 12); path = _curve(q, 8)
    for i in range(1, m + 1): t = i / m; a = a0 - t * turns * math.tau; k = R * (1 - .86 * t); path.append(c + Vector((math.cos(a), 0, math.sin(a))) * k)
    v = []; f = []; L = len(path); _tube(v, f, path, [r * (.45 + .75 * math.sin(math.pi * min(1, .15 + i / L)) ** .7) for i in range(L)], 8, True); _dot(v, f, path[-1], r * 2.0, 12)
    if leaves:
        for i in range(3, len(q) * 8 - 9, 6):
            p = path[i]; d = (path[i + 1] - path[i - 1]).normalized(); s = Vector((-d.z, 0, d.x)) * (1 if i // 6 % 2 else -1); o = (d * .75 + s * .8).normalized(); w = Vector((-o.z, 0, o.x)); l = size * .30; k = len(v); v.extend([p, p + o * l * .45 + w * l * .16, p + o * l, p + o * l * .45 - w * l * .16, p + o * l * .45 + Vector((0, -r * 1.6, 0))]); f.extend([(k, k + 1, k + 4), (k + 1, k + 2, k + 4), (k + 2, k + 3, k + 4), (k + 3, k, k + 4)])
    if flip: v = [Vector((-x[0], x[1], x[2])) for x in v]
    return mk_mesh(name, v, f, stuff, at, rot, 60)

def mk_star(at=(0, 0, 0), radius=.06, points=8, stuff="gold", rot=(0, 0, 0), name="Stern"):
    """Plastischer Stern, zeigt nach -y."""
    v = [(0, -radius * .28, 0), (0, radius * .02, 0)]; n = points * 2
    for i in range(n): a = math.pi / 2 + math.tau * i / n; r = radius * (1 if i % 2 == 0 else .36) * (1 if i % 4 == 0 or points < 7 else .68); v.append((math.cos(a) * r, 0, math.sin(a) * r))
    return mk_mesh(name, v, [(0, 2 + i, 2 + (i + 1) % n) for i in range(n)] + [(1, 2 + (i + 1) % n, 2 + i) for i in range(n)], stuff, at, rot, 0)

def mk_lantern(at=(0, 0, 0), size=.25, stuff="brass", light=6, name="Laterne"):
    """Sechseckige Laterne mit leuchtendem Glas, steht auf at. light = Helligkeit der echten Lampe darin (0 = aus)."""
    s = size; o = [mk_lathe("b", [(.24 * s, 0), (.26 * s, .03 * s), (.20 * s, .07 * s), (.24 * s, .11 * s), (.24 * s, .14 * s)], stuff, segments=6, curve=False), mk_lathe("g", [(.185 * s, .14 * s), (.185 * s, .58 * s)], "shade:#ffd9a0", segments=6, curve=False), mk_lathe("d", [(.27 * s, .58 * s), (.28 * s, .61 * s), (.2 * s, .7 * s), (.09 * s, .8 * s), (.07 * s, .84 * s), (.1 * s, .87 * s), (.02 * s, .92 * s)], stuff, segments=6, curve=False)]
    o.extend([mk_tube("s", [(math.cos(a) * .2 * s, math.sin(a) * .2 * s, .13 * s), (math.cos(a) * .2 * s, math.sin(a) * .2 * s, .59 * s)], .013 * s, stuff, sides=6, curve=False) for a in [math.tau * i / 6 for i in range(6)]]); o.append(mk_tube("q", [(math.cos(a) * .19 * s, math.sin(a) * .19 * s, .36 * s) for a in [math.tau * i / 6 for i in range(6)]], .008 * s, stuff, sides=6, curve=False, closed=True)); o.append(mk_tube("r", [(math.cos(a) * .07 * s, 0, .98 * s + math.sin(a) * .07 * s) for a in [math.tau * i / 12 for i in range(12)]], .012 * s, stuff, sides=8, closed=True)); r = mk_join(name, o, at)
    if light: l = mk_lamp((at[0], at[1], at[2] + .36 * s), light, "#ffb866", s * .12); l.parent = r; l.location = (0, 0, .36 * s)
    return r

def mk_pillow(name, size=(.7, .45, .18), at=(0, 0, 0), stuff="fabric:#e9e4d8", rot=(0, 0, 0), seed=1):
    """Kopfkissen mit spitzen Ecken und Falten. size=(x,y,dicke), at = Mitte."""
    n = 34; v = []; f = []; W, D, T = size
    for s in (1, -1):
        for i in range(n + 1):
            for j in range(n + 1): u = i / n * 2 - 1; w = j / n * 2 - 1; h = (max(0, 1 - u ** 4) * max(0, 1 - w ** 4)) ** .42; x = u * W / 2 * (1 - .07 * math.cos(w * math.pi / 2)); y = w * D / 2 * (1 - .10 * math.cos(u * math.pi / 2)); wr = noise.noise(Vector((u * 2.6 + seed, w * 2.6, s))) * .16 + noise.noise(Vector((u * 7, w * 7 + seed, s))) * .05; v.append((x, y, s * T / 2 * h * (1 + wr)))
    m = (n + 1) ** 2
    for i in range(n):
        for j in range(n): k = i * (n + 1) + j; f.append((k, k + n + 1, k + n + 2, k + 1)); f.append((m + k, m + k + 1, m + k + n + 2, m + k + n + 1))
    o = mk_mesh(name, v, f, stuff, at, rot, 80, [(q[0], q[1]) for q in v]); _weld(o, .0004); return o

def mk_blanket(name, size, drop=.3, at=(0, 0, 0), stuff="plaid", rot=(0, 0, 0), foot=True, fold=.0, seed=1):
    """Decke, die über eine Matratze oder einen Tisch fällt. size=(x,y) der Fläche darunter, at = Mitte der Oberseite, drop = wie weit sie herunterhängt, foot=False: an der Seite +y fällt sie nicht herunter,
    fold > 0: umgeschlagener Streifen am Kopfende (+y)."""
    W, D = size; g = .025; y1 = D / 2 + (drop if foot == "both" else 0); x1 = W / 2 + drop; y0 = -D / 2 - (drop if foot else 0); a = 84; b = 90; v = []; f = []; uv = []; r = .05
    def drape(d):
        if d <= 0: return 0.0, 0.0
        if d < r * 1.57: q = d / r; return r * math.sin(q), r * (1 - math.cos(q))
        return r, d - r * .57
    for i in range(a + 1):
        for j in range(b + 1):
            s = -x1 + 2 * x1 * i / a; t = y0 + (y1 - y0) * j / b; hx, zx = drape(abs(s) - W / 2); hy, zy = drape(-t - D / 2 if t < 0 else t - D / 2); x = math.copysign(min(abs(s), W / 2) + hx, s); y = math.copysign(min(abs(t), D / 2) + hy, t); z = -max(zx, zy) - .25 * min(zx, zy); hang = min(1, max(zx, zy) / max(.01, drop)); wv = (math.sin(t * 11 + seed) if zx > zy else math.sin(s * 11 + seed)) * .018 * hang + noise.noise(Vector((s * 3, t * 3, seed))) * .02 * hang
            if zx > .03: x += math.copysign(wv + .012 * hang, s)
            if zy > .03: y += math.copysign(wv + .012 * hang, t)
            v.append((x, y, z + g + (noise.noise(Vector((s * 2.6, t * 2.6, seed))) * .018 + noise.noise(Vector((s * 8, t * 8, seed))) * .005) * (1 - hang))); uv.append((s, t))
    for i in range(a):
        for j in range(b): k = i * (b + 1) + j; f.append((k, k + b + 1, k + b + 2, k + 1))
    o = mk_mesh(name, v, f, stuff, (0, 0, 0), (0, 0, 0), 80, uv); m = o.modifiers.new("Dicke", "SOLIDIFY"); m.thickness = .022; m.offset = 1; m.use_rim = True; e = o.modifiers.new("Weich", "BEVEL"); e.width = .008; e.segments = 2; parts = [o]
    if fold: q = mk_blanket("u", (W + .02, fold), drop * .92, (0, D / 2 - fold / 2, .028), "fabric:#ece6d8", foot=False, seed=seed + 3); parts.append(q)
    return mk_join(name, parts, at, rot)

def mk_wreath(at=(0, 0, 0), radius=.25, stuff="paint:#b3131b", rot=(0, 0, 0), points=None, name="Kranz", lights=True):
    """Tannenkranz mit Beeren und Schleife (zeigt nach -y); points=[(x,y,z), …] macht daraus eine Girlande mit Lichtern."""
    rnd = random.Random(4); path = _curve(points, 12) if points else [Vector((math.cos(a) * radius, 0, math.sin(a) * radius)) for a in [math.tau * i / 72 for i in range(73)]]; v = []; f = []; cols = []; pal = [_rgb(c) for c in ("#1f3d22", "#2c4d2a", "#355a30")]; w = radius * .34 if not points else radius * .5
    for i in range(len(path) - 1):
        d = (path[i + 1] - path[i]); n = max(6, int(d.length / .0016))
        for k in range(n): p = path[i] + d * rnd.random(); o = _out(d.normalized(), rnd.random() * 6.28, math.radians(rnd.uniform(35, 80)), rnd); L = w * rnd.uniform(.55, 1.1); s = o.orthogonal().normalized() * L * .05; k0 = len(v); v.extend([p - s, p + s, p + o * L]); f.append((k0, k0 + 1, k0 + 2)); c = pal[k % 3]; cols.extend([c] * 3)
    g = _grown("Grün", v, f, 0, cols, ["leaf", "leaf"], (0, 0, 0), rnd); g.rotation_euler = (0, 0, 0); o = [g, mk_studs([p + Vector((0, -w * .7, 0)) for p in path[::6]], .12 if points else radius * .45, w * .12 if not points else .014, "shade:#ffd28a" if points and lights else "paint:#c4161c", name="Beeren")]
    if not points: o.append(mk_bow((0, -w * .7, -radius * .95), radius * .55, stuff, rot=(90, 0, 0)))
    return mk_join(name, o, at, rot)

def mk_cliff(name="Klippe", size=(6, 4, 5), at=(0, 0, 0), seed=1, stuff="stone:#6f6a64", snow=True):
    """Geschichtete Felsklippe mit Absätzen und Spalten. size=(breite, tiefe, höhe)."""
    rnd = random.Random(seed * 77); W, D, H = size; o = []; mat = stuff + ("+snow" if snow else ""); n = 9
    for c in range(n):
        u = c / (n - 1); a = rnd.uniform(0, 6.28); main = c < 4; cx = rnd.uniform(-.18, .18) * W if main else math.cos(a) * W * .36; cy = rnd.uniform(-.12, .12) * D if main else math.sin(a) * D * .34; h = H * (rnd.uniform(.78, 1) if main else rnd.uniform(.18, .55)); R = min(W, D) * (rnd.uniform(.26, .36) if main else rnd.uniform(.17, .26)); na = 170; nz = max(30, int(h / H * 150)); v = []; f = []; lh = H * rnd.uniform(.085, .12); tilt = rnd.uniform(-.06, .06); sd = rnd.uniform(0, 90)
        for j in range(nz + 1):
            z = h * j / nz
            for i in range(na):
                q = math.tau * i / na; e = Vector((math.cos(q), math.sin(q), 0)); zz = (z + noise.noise(e * 1.1 + Vector((sd, 0, z * .22))) * lh * 1.6 + tilt * 2 * e.x * R) / lh; lay = math.floor(zz); fr = zz - lay; k = max(0, min(1, (fr - .72) / .28)); k = k * k * (3 - 2 * k)
                s0, s1 = [noise.noise(Vector((n * 3.17 + sd, 3.3, 1.7))) * .6 + noise.noise(Vector((e.x * 1.7 + sd, e.y * 1.7, n * 2.3))) * .8 for n in (lay, lay + 1)]  # jede Schicht steht anders weit vor
                crack = max(0, 1 - abs(noise.noise(e * 2.1 + Vector((sd, 5, z * .16 / H * 5)))) * 7) ** 1.5; seam = max(0, 1 - abs(fr - .74) * 9)
                r = R * (1.18 - .44 * (z / h) ** 1.5) * (1 + .22 * noise.fractal(e * 1.4 + Vector((sd, 0, z / H * 1.1)), 1, 2, 3)) + R * (.17 * (s0 * (1 - k) + s1 * k) - .20 * crack - .05 * seam + .05 * noise.fractal(Vector((e.x * 4 + sd, e.y * 4, z / H * 9)), .75, 2.2, 6))
                v.append((cx + e.x * r + tilt * z, cy + e.y * r, z - .15))
        top = len(v); k0 = nz * na; ring = 6
        for m in range(1, ring + 1):
            for i in range(na): p = v[k0 + i]; k = 1 - m / (ring + .0001); x = cx + tilt * h + (p[0] - cx - tilt * h) * k; y = cy + (p[1] - cy) * k; v.append((x, y, h - .15 + (1 - k) * h * .03 + noise.fractal(Vector((x * 1.6 + sd, y * 1.6, 2)), .8, 2, 4) * lh * .8 * (1 if m < ring else .5)))
        for j in range(nz + ring): f.extend([(j * na + i, j * na + (i + 1) % na, (j + 1) * na + (i + 1) % na, (j + 1) * na + i) for i in range(na)])
        o.append(mk_mesh("k", v, f, mat, smooth=62))
    return mk_join(name, o, at)

# ---------- Haus ----------
def _free(a, b, holes):
    """Teilstücke von a..b ohne die Löcher [(von, bis), …]."""
    out = []; x = a
    for p, q in sorted(holes):
        if p > x: out.append((x, min(p, b)))
        x = max(x, q)
    if x < b: out.append((x, b))
    return [(p, q) for p, q in out if q - p > .012]

def _wall(P, m, L, H, openings, outside, inside, rnd, gable=0.0, vertical=False, thick=.16, wains=True):
    """Wand in Teileliste: x 0..L, außen zeigt nach -y. openings=[(x, z, breite, höhe), …]. gable = Giebelhöhe darüber."""
    def top(x): return H + gable * (1 - abs(x / L * 2 - 1))
    xs = sorted(set([0, L / 2, L] + [q for o in openings for q in (o[0], o[0] + o[2])]))
    for i in range(len(xs) - 1):
        a, b = xs[i], xs[i + 1]; mid = (a + b) / 2; n = max(1, int((b - a) / .3)) if gable else 1
        for s in range(n): x0 = a + (b - a) * s / n; x1 = a + (b - a) * (s + 1) / n; [_brick(P, "plaster", (x0, .03, z0), (x1, thick - .02, z1), m) for z0, z1 in _free(0, min(top(x0), top(x1)) - .02, [(o[1], o[1] + o[3]) for o in openings if o[0] <= mid <= o[0] + o[2]])]
    if vertical:
        n = int(L / .19)
        for i in range(n):
            x0 = L * i / n; x1 = L * (i + 1) / n
            for z0, z1 in _free(0, min(top(x0), top(x1)), [(o[1], o[1] + o[3]) for o in openings if o[0] < x1 and o[0] + o[2] > x0]): _brick(P, outside, (x0 + .002, 0, z0), (x1 - .002, .03, z1), m, 0, rnd); _brick(P, outside, (x1 - .018, -.018, z0), (x1 + .018, .002, z1), m, 0, rnd)
    else:
        ch = .17; n = int((H + gable) / ch) + 1
        for j in range(n):
            z0 = j * ch; z1 = z0 + ch + .015; half = L / 2 if z1 <= H or not gable else L / 2 * max(0, 1 - (z1 - H) / gable)
            if half < .05: continue
            for a, b in _free(L / 2 - half, L / 2 + half, [(o[0], o[0] + o[2]) for o in openings if o[1] < z1 - .03 and o[1] + o[3] > z0 + .03]):
                x = a
                while x < b - .01: e = min(b, x + rnd.uniform(1.4, 3.2)); e = b if b - e < .4 else e; k = m @ Matrix.Translation((0, .012, z0)) @ Matrix.Rotation(math.radians(5), 4, "X"); _brick(P, outside, (x + .001, -.022, 0), (e - .001, .0, z1 - z0), k, 0, rnd); x = e
    if inside:
        w = 1.0 if wains else 0; y = thick - .02
        for i in range(len(xs) - 1):
            a, b = xs[i], xs[i + 1]; mid = (a + b) / 2; hol = [(o[1], o[1] + o[3]) for o in openings if o[0] <= mid <= o[0] + o[2]]
            for z0, z1 in _free(w, H, hol): _brick(P, inside, (a, y, z0), (b, y + .012, z1), m)
            for z0, z1 in _free(0, w, hol):
                n = max(1, int((b - a) / .13))
                for s in range(n): _brick(P, "dark_wood", (a + (b - a) * s / n + .0015, y, z0), (a + (b - a) * (s + 1) / n - .0015, y + .022, z1), m, .004, rnd)
                if z1 >= w - .01: _brick(P, "dark_wood", (a, y, w - .03), (b, y + .055, w + .035), m, .006, rnd)
                if z0 < .01: _brick(P, "dark_wood", (a, y, 0), (b, y + .04, .14), m, .006, rnd)

def _window(P, m, x, z, w, h, trim, rnd, panes=(2, 3), thick=.16, glass="window"):
    """Fenster mit Sprossen, Rahmen, Fensterbank innen und außen."""
    for y0, y1, t in ((-.05, .02, .11), (thick - .01, thick + .035, .10)):
        _brick(P, trim, (x - t, y0, z - .02), (x, y1, z + h + .02), m, .005, rnd); _brick(P, trim, (x + w, y0, z - .02), (x + w + t, y1, z + h + .02), m, .005, rnd); _brick(P, trim, (x - t - .03, y0 - .015, z + h), (x + w + t + .03, y1 + .015, z + h + t * 1.15), m, .006, rnd); _brick(P, trim, (x - t - .04, y0 - .05 if y0 < 0 else y0, z - .06), (x + w + t + .04, y1 if y0 < 0 else y1 + .05, z), m, .006, rnd)
    _brick(P, glass, (x, thick * .42, z), (x + w, thick * .42 + .008, z + h), m); s = .035
    for a, b, c, d in ((x, z, x + s, z + h), (x + w - s, z, x + w, z + h), (x, z, x + w, z + s), (x, z + h - s, x + w, z + h)): _brick(P, trim, (a, thick * .28, b), (c, thick * .62, d), m, .004, rnd)
    for i in range(1, panes[0]): _brick(P, trim, (x + w * i / panes[0] - .012, thick * .32, z), (x + w * i / panes[0] + .012, thick * .58, z + h), m, .003, rnd)
    for i in range(1, panes[1]): _brick(P, trim, (x, thick * .32, z + h * i / panes[1] - .012), (x + w, thick * .58, z + h * i / panes[1] + .012), m, .003, rnd)

def mk_house(name="Haus", size=(8, 9), wall=2.9, roof=2.6, at=(0, 0, 0), rot=(0, 0, 0), color="#8f8f8c", trim="#d9d4c8", style="cottage", snow=True, inside=True, seed=1, door=None, windows=2):
    """Begehbares Holzhaus, Giebel und Tür vorn (-y). style: cottage (waagerechte Bretter, Tapete innen) oder barn (rote Scheune/Werkstatt, senkrechte Bretter, großes Tor, Balken innen).
    size=(breite, tiefe). door=(breite, höhe). windows = Fenster je Seite. roof = Höhe des Dachs. inside=False baut nur die Hülle."""
    rnd = random.Random(seed * 13 + 1); W, D = size; H = wall; barn = style == "barn"; T = .16; P = {}; out = ("siding:" + (color if not barn or color != "#8f8f8c" else "#8b1a1a")); tr = "siding:" + trim; dw, dh = door or ((3.0, 2.7) if barn else (1.0, 2.1)); inn = ("wood:#7a5230" if barn else "wallpaper") if inside else None; I = Matrix.Identity(4)
    front = [(W / 2 - dw / 2, 0, dw, dh)]; ww, wh = (.95, 1.15); side = [(D * (i + .5) / windows - ww / 2, .95, ww, wh) for i in range(windows)]; gab = (W / 2 - .38, H + roof * .22, .76, .8)
    if W > dw + 3.4: front.extend([(W / 2 - dw / 2 - (W / 2 - dw / 2) / 2 - ww / 2, .95, ww, wh), (W / 2 + dw / 2 + (W / 2 - dw / 2) / 2 - ww / 2, .95, ww, wh)])
    back = [(W * .5 - ww / 2, .95, ww, wh)]
    walls = ((Matrix.Translation((-W / 2, -D / 2, 0)), W, front + [gab], roof, front[1:] + [gab]), (Matrix.Translation((W / 2, D / 2, 0)) @ Matrix.Rotation(math.pi, 4, "Z"), W, back + [gab], roof, back + [gab]), (Matrix.Translation((W / 2, -D / 2, 0)) @ Matrix.Rotation(math.pi / 2, 4, "Z"), D, side, 0, side), (Matrix.Translation((-W / 2, D / 2, 0)) @ Matrix.Rotation(-math.pi / 2, 4, "Z"), D, side, 0, side))
    for m, L, ops, g, wins in walls:
        _wall(P, m, L, H, ops, out, inn, rnd, g, barn, T, not barn)
        for x, z, w, h in wins: _window(P, m, x, z, w, h, tr, rnd, (2, 3) if not barn else (3, 3), T)
        for x in (-.03, L - .11): _brick(P, tr, (x, -.045, 0), (x + .14, .02, H), m, .006, rnd)
        _brick(P, "stone:#6f6d6a", (-.05, -.06, -.35), (L + .05, T + .02, .0), m)
    m = walls[0][0]; x = W / 2 - dw / 2  # Türrahmen
    for a, b in ((-.055, .02), (T - .01, T + .04)): _brick(P, tr, (x - .13, a, 0), (x, b, dh + .02), m, .006, rnd); _brick(P, tr, (x + dw, a, 0), (x + dw + .13, b, dh + .02), m, .006, rnd); _brick(P, tr, (x - .18, a - .02, dh), (x + dw + .18, b + .02, dh + .17), m, .008, rnd)
    _brick(P, "stone:#8b8781", (x - .3, -.9, -.2), (x + dw + .3, -.0, -.03), m, .02, rnd)
    n = int((W - 2 * T) / .15)  # Dielen, Decke, Balken
    for i in range(n):
        a = -W / 2 + T + (W - 2 * T) * i / n; b = a + (W - 2 * T) / n; y = -D / 2 + .02
        while y < D / 2 - .03: e = min(D / 2 - .02, y + rnd.uniform(1.3, 2.8)); _brick(P, "wood:#7a4520", (a + .0012, y + .001, -.03), (b - .0012, e - .001, 0), None, .0025, rnd); y = e
    if inside and not barn:
        for i in range(int((W - .3) / .2)): a = -W / 2 + .15 + i * .2; _brick(P, "wood:#8a5228", (a, -D / 2 + .1, H), (a + .197, D / 2 - .1, H + .03), None, 0, rnd)
        k = int(D / 1.5)
        for i in range(k): y = -D / 2 + D * (i + .5) / k; _brick(P, "dark_wood", (-W / 2 + .1, y - .08, H - .2), (W / 2 - .1, y + .08, H), None, .012, rnd)
    if inside and barn:
        k = max(2, int(D / 2.4)); sl = math.atan2(roof, W / 2)
        for i in range(k + 1):
            y = -D / 2 + .3 + (D - .6) * i / k; _brick(P, "dark_wood", (-W / 2 + .12, y - .09, H - .12), (W / 2 - .12, y + .09, H + .1), None, .012, rnd); _brick(P, "dark_wood", (-.09, y - .08, H), (.09, y + .08, H + roof - .15), None, .012, rnd)
            for s in (-1, 1): _brick(P, "dark_wood", (s * (W / 2 - .2) - .1, y - .1, 0), (s * (W / 2 - .2) + .1, y + .1, H), None, .012, rnd); q = Matrix.Translation((s * W / 2, y, H - .05)) @ Matrix.Rotation(-sl if s < 0 else math.pi + sl, 4, "Y"); _brick(P, "dark_wood", (.1, -.07, -.22 if s < 0 else 0), (math.hypot(W / 2, roof) - .1, .07, 0 if s < 0 else .22), q, .01, rnd)
    ov = .45; sl = math.atan2(roof, W / 2); S = math.hypot(W / 2, roof) + ov / math.cos(sl) * .9; dd = D + 2 * ov  # Dach mit einzelnen Schindeln
    for s in (-1, 1):
        q = Matrix.Translation((0, 0, H + roof + .06)) @ (Matrix.Identity(4) if s > 0 else Matrix.Rotation(math.pi, 4, "Z")) @ Matrix.Rotation(sl, 4, "Y")
        for i in range(int(S / .2)): _brick(P, "wood:#6b4a30", (i * .2, -dd / 2, -.05), (i * .2 + .197, dd / 2, -.02), q, 0, rnd)
        rows = int(S / .2)
        for i in range(rows):
            a = S * i / rows; y = -dd / 2 - rnd.uniform(0, .2)
            while y < dd / 2: w = rnd.uniform(.17, .3); y2 = min(dd / 2, y + w); k = q @ Matrix.Translation((a, 0, .0)) @ Matrix.Rotation(-math.radians(3.5), 4, "Y"); _brick(P, "stone:#4a4038", (-.03, max(-dd / 2, y) + .002, .0), (S / rows + .035 + rnd.uniform(-.008, .008), y2 - .002, .016), k, 0, rnd) if y2 > -dd / 2 else None; y = y2
        for y in (-dd / 2 - .03, dd / 2 - .02): _brick(P, tr, (-.02, y, -.24), (S + .02, y + .05, .01), q, .006, rnd)
        _brick(P, tr, (S - .03, -dd / 2, -.17), (S + .02, dd / 2, .0), q, .006, rnd)
    if not barn:
        cx = W * .24; cy = D * .18; z0 = H + roof * .3; z1 = H + roof + .9; r = 0  # Schornstein aus Steinen
        for j in range(int((z1 - z0) / .16)):
            for sx, sy, a, b in ((0, -1, -.36, .36), (0, 1, -.36, .36), (-1, 0, -.36, .36), (1, 0, -.36, .36)):
                p = a
                while p < b - .02: e = min(b, p + rnd.uniform(.16, .34)); k = rnd.uniform(0, .03); z = z0 + j * .16; _brick(P, "stone:#7d7872", (cx + (p + .004 if sy else sx * .36 - .08 - k), cy + (sy * .36 - .08 - k if sy else p + .004), z + .004), (cx + (e - .004 if sy else sx * .36 + .08 + k), cy + (sy * .36 + .08 + k if sy else e - .004), z + .156), None, .014, rnd); p = e
        _brick(P, "concrete", (cx - .5, cy - .5, z1 - .04), (cx + .5, cy + .5, z1 + .06), None, .02, rnd)
    objs = [_parts("Bau", P)]
    if barn:
        for s in (-1, 1): d = mk_barn_door((dw / 2 + .02, dh), trim); d.location = (s * (dw / 2 + dw / 4 + .16), -D / 2 - .09, dh / 2 + .03); objs.append(d)
    else: d = mk_panel("Haustür", (dw - .03, dh - .02), stuff="paint:#5a1f1c", thick=.045, frame=.12); d.location = (-dw / 2 + math.cos(math.radians(72)) * dw / 2, -D / 2 + T + math.sin(math.radians(72)) * dw / 2, dh / 2 + .01); d.rotation_euler = (0, 0, math.radians(72)); objs.append(d)  # offen, damit man hineinsehen kann
    if snow: objs.extend(_roofsnow(W, D, H, roof, S, sl, ov, rnd, None if barn else (W * .24, D * .18, H + roof + .96)))
    o = mk_join(name, objs, at, rot); o["mk_haus"] = [float(W), float(D)]
    for g in list(bpy.context.scene.objects):
        if "mk_land" in g: _sink(g, o)
    return o

def mk_barn_door(size=(1.5, 2.6), trim="#d9d4c8", color="#1f4030", at=(0, 0, 0), name="Torflügel"):
    """Bretter-Torflügel mit Rahmen und Kreuzstreben, zeigt nach -y, at = Mitte."""
    w, h = size; P = {}; rnd = random.Random(3); n = int(w / .16); t = "siding:" + trim
    for i in range(n): _brick(P, "siding:" + color, (-w / 2 + w * i / n + .002, -.015, -h / 2), (-w / 2 + w * (i + 1) / n - .002, .02, h / 2), None, .004, rnd)
    for a, b, c, d in ((-w / 2, -h / 2, -w / 2 + .12, h / 2), (w / 2 - .12, -h / 2, w / 2, h / 2), (-w / 2, -h / 2, w / 2, -h / 2 + .14), (-w / 2, h / 2 - .14, w / 2, h / 2), (-w / 2, -.07, w / 2, .07)): _brick(P, t, (a, -.045, b), (c, -.012, d), None, .005, rnd)
    for z in (-h / 4, h / 4): L = math.hypot(w - .2, h / 2 - .2); m = Matrix.Translation((0, 0, z)) @ Matrix.Rotation(-math.atan2(h / 2 - .2, w - .2) * (1 if z > 0 else -1), 4, "Y"); _brick(P, t, (-L / 2, -.04, -.055), (L / 2, -.013, .055), m, .005, rnd)
    for z in (-h * .36, h * .36): _brick(P, "metal:#2a2a2c", (-w / 2, -.055, z - .025), (-w / 2 + w * .35, -.043, z + .025), None, .003)
    return _parts(name, P, at)

def _roofsnow(W, D, H, roof, S, sl, ov, rnd, chim):
    """Geschlossene Schneedecke mit welliger Kante, Eiszapfen an der Traufe."""
    a = 90; b = 110; v = []; f = []; dd = D + 2 * ov; sd = rnd.uniform(0, 50); g = _curve([Vector((0, 0, 0)), Vector((1, 0, 0))], 2)
    for j in range(b + 1):
        y0 = (j / b - .5); lim = [S * (.93 - .16 * max(0, noise.fractal(Vector((y0 * dd * .55 + sd, k * 9, 0)), 1, 2, 4) + .25)) for k in (-1, 1)]
        for i in range(a + 1):
            u = i / a * 2 - 1; s = u * (lim[0] if u < 0 else lim[1]); y = y0 * (dd + .06); e = min(1, (1 - abs(u)) * 9, (.5 - abs(y0)) * 26); th = .20 * math.sqrt(max(0, 1 - (1 - e) ** 2)) * (1 + .35 * noise.fractal(Vector((s * .6 + sd, y * .6, 3)), 1, 2, 3)); d = abs(s); ridge = .10 * math.exp(-d * 4); x = math.copysign(d * math.cos(sl) + math.sin(sl) * th * min(1, d * 3), s); v.append((x, y, H + roof + .09 - d * math.sin(sl) + math.cos(sl) * th - ridge + (0 if e > 0 else -.03)))
    for j in range(b):
        for i in range(a): k = j * (a + 1) + i; f.append((k, k + 1, k + a + 2, k + a + 1))
    o = [mk_mesh("Schnee", v, f, "snow", smooth=80)]; iv = []; ic = []
    for s in (-1, 1):
        y = -dd / 2 + .1
        while y < dd / 2 - .1: L = rnd.uniform(.05, .34) * (1 if rnd.random() < .7 else 1.5); x = s * (S * math.cos(sl)); z = H + roof + .0 - S * math.sin(sl) - .06; _tube(iv, ic, [Vector((x, y, z)), Vector((x, y, z - L * .4)), Vector((x + .004, y, z - L))], [.02 + L * .03, .012 + L * .012, .001], 6, False); y += rnd.uniform(.05, .32)
    o.append(mk_mesh("Eiszapfen", iv, ic, "ice", smooth=80))
    if chim: o.append(mk_ball("Schornsteinschnee", .52, (chim[0], chim[1], chim[2] + .02), "snow", (1, 1, .28), .12, 5))
    return o

# ---------- Export für Spiele ----------
def mk_export(path, objs, size=1024, name=None, collision=True):
    """Spielfertig speichern: ein Netz, UVs, eingebackene Texturen (Farbe, Rauheit, Metall, Normalen), GLB und FBX. path ohne Endung, z. B. "C:/Spiel/Modelle/Bett".
    Unreal und Unity kennen Blender-Materialien nicht – nur mit diesem Schritt sehen die Modelle dort genauso aus."""
    s = bpy.context.scene; keep = []; nm = name or path.replace("\\", "/").split("/")[-1]
    for o in ([objs] if not isinstance(objs, (list, tuple)) else objs): c = o.copy(); c.data = o.data.copy() if o.data else None; s.collection.objects.link(c); keep.append(c); [keep.append(q) for q in [mk_copy(k) for k in o.children if k.type == "MESH"]]
    bpy.context.view_layer.update(); o = mk_join("SM_" + nm, keep); me = o.data; lo, hi = _bounds([o]); me.transform(Matrix.Translation(-Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z)))); bake = me.uv_layers.new(name="Bake"); me.uv_layers.active = bake
    for q in list(bpy.context.selected_objects): q.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.0015); bpy.ops.object.mode_set(mode="OBJECT")
    mats = [m.copy() for m in me.materials]; old = (s.render.engine, s.cycles.samples if hasattr(s, "cycles") else 0); s.render.engine = "CYCLES"; s.cycles.samples = 4; s.render.bake.margin = 8; imgs = {}
    for i in range(len(mats)): me.materials[i] = mats[i]
    for ch, sock, rgb in (("Farbe", "Base Color", True), ("Rauheit", "Roughness", False), ("Metall", "Metallic", False), ("Normal", "", False)):
        im = bpy.data.images.new(nm + "_" + ch, size, size); im.colorspace_settings.name = "sRGB" if rgb else "Non-Color"; imgs[ch] = im
        for m in mats:
            t = m.node_tree; n = t.nodes.get("mk_bild") or _new(t, "ShaderNodeTexImage"); n.name = "mk_bild"; n.image = im; t.nodes.active = n
            for q in t.nodes: q.select = q == n
            out = [q for q in t.nodes if q.type == "OUTPUT_MATERIAL"][0]; p = [q for q in t.nodes if q.type == "BSDF_PRINCIPLED"][0]
            if sock:
                em = t.nodes.get("mk_glut") or _new(t, "ShaderNodeEmission"); em.name = "mk_glut"; i = p.inputs[sock]
                for l in list(em.inputs[0].links): t.links.remove(l)
                if i.links: t.links.new(i.links[0].from_socket, em.inputs[0])
                else: x = i.default_value; em.inputs[0].default_value = (x, x, x, 1) if isinstance(x, float) else tuple(x)
                t.links.new(em.outputs[0], out.inputs[0])
            else: t.links.new(p.outputs[0], out.inputs[0])
        bpy.ops.object.bake(type="EMIT" if sock else "NORMAL"); im.filepath_raw = path + "_" + ch + ".png"; im.file_format = "PNG"; im.save()
    fin = bpy.data.materials.new("M_" + nm); fin.use_nodes = True; t = fin.node_tree; t.nodes.clear(); out = _new(t, "ShaderNodeOutputMaterial", 600); p = _new(t, "ShaderNodeBsdfPrincipled", 300); t.links.new(p.outputs[0], out.inputs[0])
    for ch, sock in (("Farbe", "Base Color"), ("Rauheit", "Roughness"), ("Metall", "Metallic"), ("Normal", "Normal")):
        n = _new(t, "ShaderNodeTexImage", -300); n.image = imgs[ch]
        if ch == "Normal": k = _new(t, "ShaderNodeNormalMap"); t.links.new(n.outputs[0], k.inputs["Color"]); t.links.new(k.outputs[0], p.inputs["Normal"])
        else: t.links.new(n.outputs[0], p.inputs[sock])
    me.materials.clear(); me.materials.append(fin); me.polygons.foreach_set("material_index", [0] * len(me.polygons)); first = me.uv_layers.get("UVMap")
    if first: me.uv_layers.remove(first)
    for a in ("mk_pos", "leaf"):
        if me.attributes.get(a): me.attributes.remove(me.attributes[a])
    bpy.ops.export_scene.gltf(filepath=path + ".glb", use_selection=True); hull = None
    if collision:  # Unreal erkennt UCX_ von selbst als Kollision
        b = bmesh.new(); b.from_mesh(me); r = bmesh.ops.convex_hull(b, input=b.verts); bad = [g for g in b.verts if not g.link_faces or g in r["geom_interior"]]; bmesh.ops.delete(b, geom=list(set(bad)), context="VERTS"); cm = bpy.data.meshes.new("UCX"); b.to_mesh(cm); b.free(); hull = bpy.data.objects.new("UCX_" + o.name + "_00", cm); s.collection.objects.link(hull); d = hull.modifiers.new("Einfach", "DECIMATE"); d.ratio = min(1, 60 / max(1, len(cm.polygons))); hull.select_set(True)
    try: bpy.ops.export_scene.fbx(filepath=path + ".fbx", use_selection=True, use_mesh_modifiers=True, mesh_smooth_type="FACE", add_leaf_bones=False)
    except AttributeError: print("FBX-Export ist in diesem Blender ausgeschaltet, GLB ist da.")
    n = len(me.polygons)
    if hull: bpy.data.objects.remove(hull)
    bpy.data.objects.remove(o); s.render.engine = old[0]; s.cycles.samples = old[1]; print("Exportiert:", path + ".glb / .fbx,", n, "Flächen, 4 Texturen", size, "px")

# ---------- Natur ----------
def _axis(start, d, length, n, wander, pull, rnd):
    """Gewachsene Achse: leicht wandernd, pull > 0 zum Licht, < 0 hängend."""
    p = [start.copy()]; d = d.normalized(); step = length / n
    for i in range(n):
        d = (d + Vector((rnd.gauss(0, wander), rnd.gauss(0, wander), rnd.gauss(0, wander) + pull * (i + 1) / n))).normalized(); p.append(p[-1] + d * step)
    return p

def _along(p, t):
    x = max(0, min(.9999, t)) * (len(p) - 1); i = int(x); return p[i].lerp(p[i + 1], x - i), (p[i + 1] - p[i]).normalized()

def _out(d, a, angle, rnd):
    """Richtung, die unter angle von d abzweigt, a = Drehung rundherum."""
    s = d.orthogonal().normalized(); s = Quaternion(d, a) @ s; return (d * math.cos(angle) + s * math.sin(angle)).normalized()

def mk_tree(kind="oak", height=7.0, at=(0, 0, 0), season="summer", seed=1, detail=1.0, snow=False, name=None):
    """Echter Baum: Stamm, Äste, Zweige und jedes Blatt sitzt an einem Zweig.
    kind: oak maple birch cherry willow poplar olive apple fir pine palm dead. season: spring summer autumn winter. detail .3 (Hintergrund) bis 2 (Nahaufnahme)."""
    K = {  # frei: Stamm ohne Äste, breite, winkel unten/oben, form, wuchs, blatt(länge,breite), rinde, stammdicke, äste
        "oak": (.24, .50, 78, 28, "round", .10, (.105, .62), "bark:#6a5644", .034, 26), "maple": (.26, .42, 62, 22, "round", .12, (.12, .95), "bark:#77685a", .027, 26),
        "birch": (.28, .27, 48, 22, "tall", -.16, (.062, .72), "birch", .017, 30), "cherry": (.22, .50, 60, 32, "vase", .06, (.05, 1.0), "bark:#54382f", .028, 24),
        "willow": (.30, .40, 55, 30, "round", -.55, (.10, .20), "bark:#6d5f49", .034, 26), "poplar": (.10, .13, 24, 14, "tall", .22, (.07, .85), "bark:#7f786a", .022, 44),
        "olive": (.24, .46, 66, 32, "round", .10, (.06, .24), "bark:#857a69", .05, 22), "apple": (.24, .52, 70, 36, "round", .05, (.075, .6), "bark:#66513f", .034, 22), "dead": (.22, .42, 66, 30, "round", .10, (.1, .5), "bark:#5d564e", .034, 24)}
    rnd = random.Random(seed * 1009 + 7); k = kind.lower(); label = name or {"oak": "Eiche", "maple": "Ahorn", "birch": "Birke", "cherry": "Kirschbaum", "willow": "Weide", "poplar": "Pappel", "olive": "Olivenbaum", "apple": "Apfelbaum", "fir": "Tanne", "pine": "Kiefer", "palm": "Palme", "dead": "Kahler Baum"}.get(k, "Baum")
    if k in ("fir", "spruce", "christmas", "pine"): return _conifer(label, height, at, rnd, detail, snow, k == "pine")
    if k == "palm": return _palm(label, height, at, rnd, detail)
    clear, spread, a0, a1, form, pull, leaf, bark, thick, n1 = K.get(k, K["oak"]); H = height; R = H * thick; v = []; f = []; Z = Vector((0, 0, 1)); G = 2.39996; twigs = []
    trunk = _axis(Vector((0, 0, -.03 * H)), Z, H * (.97 if form == "tall" else .80), 22, .035 if form == "tall" else .06, .05, rnd); rad = []
    for i in range(len(trunk)): t = i / (len(trunk) - 1); rad.append(R * ((1 - t) ** .75 * .92 + .06) * (1 + .75 * math.exp(-t * 26)))
    s0 = len(v); _tube(v, f, trunk, rad, 26, False)
    for i in range(s0, len(v)):  # Wurzelanlauf und unrunder Stamm
        q = v[i]; low = math.exp(-max(0, q.z) / (H * .035)); c, _ = _along(trunk, max(0, q.z) / H); a = math.atan2(q.y - c.y, q.x - c.x); v[i] = c + (q - c) * (1 + low * .42 * max(0, math.cos(a * 5 + seed)) + .06 * noise.noise(Vector((math.cos(a) * 2, math.sin(a) * 2, q.z * 1.5 + seed)))); v[i].z = q.z
    n1 = int(n1 * (.75 + .25 * min(detail, 1.6)))
    for i in range(n1):
        u = (i + rnd.random() * .7) / n1; t = clear / .8 + (1 - clear / .8) * u ** .92; p, d = _along(trunk, t); r0 = R * ((1 - t) ** .75 * .92 + .06)
        w = {"round": math.sin(math.pi * (.24 + .70 * u)) ** .75, "tall": (1 - u) ** .7 * .85 + .22, "vase": .62 + .38 * math.sin(math.pi * min(1, .3 + u * .7))}[form]; L = H * spread * w * rnd.uniform(.82, 1.16)
        b = _axis(p, _out(d, i * G + rnd.uniform(-.35, .35), math.radians(a0 + (a1 - a0) * u + rnd.uniform(-9, 9)), rnd), L, 11, .11, pull * .55, rnd); r1 = min(r0 * .62, L * .026 + .004 * H * .3); _tube(v, f, b, [max(.0035, r1 * (1 - .9 * q / 11)) for q in range(12)], 9, True)
        n2 = max(4, int(L / H * 24)); twigs.append((b, .75, L * .3))
        for j in range(n2):
            t2 = .20 + .78 * (j + rnd.random() * .6) / n2; p2, d2 = _along(b, t2); L2 = L * (.56 - .34 * t2) * rnd.uniform(.75, 1.2); e = _out(d2, j * G + rnd.uniform(-.5, .5), math.radians(rnd.uniform(36, 62)), rnd); e.z = e.z * .72 + (.16 if pull > -.1 else -.05)
            c2 = _axis(p2, e, L2, 7, .14, pull * .8, rnd); r2 = max(.003, r1 * (1 - .85 * t2) * .55); _tube(v, f, c2, [max(.0022, r2 * (1 - .85 * q / 7)) for q in range(8)], 5, True); n3 = max(3, int(L2 / H * 46 * min(1.3, .55 + detail * .45)))
            twigs.append((c2, .45, L2 * .4))
            for h in range(n3):
                p3, d3 = _along(c2, .16 + .84 * (h + rnd.random() * .5) / n3); L3 = H * .045 * rnd.uniform(.7, 1.45) * (2.6 if k == "willow" else 1); c3 = _axis(p3, _out(d3, h * G + rnd.random(), math.radians(rnd.uniform(28, 58)), rnd), L3, 4, .13, pull * 1.4, rnd); _tube(v, f, c3, [.0028 * H / 7 * (1 - .6 * q / 4) for q in range(5)], 3, False); twigs.append((c3, .0, L3))
    nb = len(f); cols = []; bare = k == "dead" or season == "winter"
    if not bare:
        bloom = k in ("cherry", "apple") and season == "spring"; target = int((40000 if not bloom else 26000) * detail); total = sum([x[2] for x in twigs]); size = leaf[0] * 1.3 * (H / 7) ** .55 * (1.25 if detail < .6 else 1) * (1.0 if not bloom else .92)
        pal = {"spring": ["#7d9a3c", "#93ad4b", "#6b8a34"], "summer": ["#42591f", "#556e2a", "#6b8036", "#38501d"], "autumn": ["#c8641b", "#d98a1f", "#b13d17", "#e0b02c", "#8a4a1c"]}.get(season, ["#42591f", "#556e2a"])
        if k == "olive": pal = ["#7d8a63", "#93a07a", "#66754c"]
        if k == "maple" and season == "autumn": pal = ["#c22f12", "#d9541a", "#e2821e", "#a3210f"]
        if bloom: pal = ["#f7c6d4", "#fbdde6", "#f3aac0", "#fff3f6"] if k == "cherry" else ["#fdeef2", "#fff8f8", "#f6cfda"]
        pal = [_rgb(c) for c in pal]
        for pts, t0, ln in twigs:
            m = ln / total * target; cnt = int(m) + (1 if rnd.random() < m - int(m) else 0)
            for q in range(cnt):
                p, d = _along(pts, t0 + (1 - t0) * (q + rnd.random()) / cnt); a = q * G + rnd.uniform(-.4, .4); s = size * rnd.uniform(.72, 1.2); o = _out(d, a, math.radians(rnd.uniform(40, 78)), rnd); base = _rgb((1, 1, 1)); c = pal[int(rnd.random() * len(pal))]; g = rnd.uniform(.8, 1.18); c = (c[0] * g, c[1] * g, c[2] * g, 1); i0 = len(v)
                if bloom:  # Blüte mit fünf Blütenblättern
                    ct = p + o * size * .35; x = o.orthogonal().normalized(); y = o.cross(x)
                    for z in range(5): b1 = math.tau * z / 5 + a; e1 = x * math.cos(b1) + y * math.sin(b1); e2 = o.cross(e1); r = s * .5; v.extend([ct, ct + e1 * r * .62 + e2 * r * .42 + o * r * .22, ct + e1 * r * 1.08 + o * r * .38, ct + e1 * r * .62 - e2 * r * .42 + o * r * .22]); f.append((i0 + z * 4, i0 + z * 4 + 1, i0 + z * 4 + 2, i0 + z * 4 + 3)); cols.extend([(c[0] * .82, c[1] * .55, c[2] * .62, 1), c, c, c])
                    continue
                o = (o + Vector((0, 0, -.32 if k != "willow" else -1.1))).normalized(); up = (Z * 1.0 + Vector((rnd.gauss(0, .42), rnd.gauss(0, .42), 0))); sd = o.cross(up); sd = sd.normalized() if sd.length > .01 else o.orthogonal().normalized(); nm = sd.cross(o); st = p + o * s * .16; hw = s * leaf[1] * .5; fold = hw * .32
                dr = s * rnd.uniform(.05, .22); v.extend([p, st + o * s * .28 + sd * hw * .92 + nm * fold, st + o * s * .30 - nm * dr * .12, st + o * s * .28 - sd * hw * .92 + nm * fold, st + o * s * .66 + sd * hw * .74 + nm * (fold * .8 - dr * .5), st + o * s * .68 - nm * dr * .5, st + o * s * .66 - sd * hw * .74 + nm * (fold * .8 - dr * .5), st + o * s - nm * dr])
                f.extend([(i0, i0 + 1, i0 + 2), (i0, i0 + 2, i0 + 3), (i0 + 1, i0 + 4, i0 + 5, i0 + 2), (i0 + 2, i0 + 5, i0 + 6, i0 + 3), (i0 + 4, i0 + 7, i0 + 5), (i0 + 5, i0 + 7, i0 + 6)]); cols.extend([c] * 8)
    return _grown(label, v, f, nb, cols, [bark + ("+snow" if snow or season == "winter" else ""), "leaf"], at, rnd)

def _grown(label, v, f, nb, cols, mats, at, rnd):
    me = bpy.data.meshes.new(label); me.from_pydata(v, [], f); me.update(); me.polygons.foreach_set("use_smooth", [True] * len(f)); me.polygons.foreach_set("material_index", [0] * nb + [1] * (len(f) - nb))
    for m in mats: me.materials.append(mk_mat(m))
    ps = me.attributes.new("mk_pos", "FLOAT_VECTOR", "POINT"); ps.data.foreach_set("vector", [x for q in v for x in q])
    a = me.color_attributes.new("leaf", "FLOAT_COLOR", "POINT"); flat = [.3, .25, .15, 1.0] * (len(v) - len(cols))
    for c in cols: flat.extend(c)
    a.data.foreach_set("color", flat); o = bpy.data.objects.new(label, me); bpy.context.scene.collection.objects.link(o); o.location = at; o.rotation_euler = (0, 0, rnd.random() * 6.28); return o

def _conifer(label, H, at, rnd, detail, snow, pine):
    v = []; f = []; twigs = []; G = 2.39996; Z = Vector((0, 0, 1)); trunk = _axis(Vector((0, 0, -.02 * H)), Z, H * 1.0, 20, .012 if not pine else .035, .02, rnd); R = H * (.017 if not pine else .021)
    _tube(v, f, trunk, [R * ((1 - i / 20) * .95 + .04) * (1 + .5 * math.exp(-i * 1.4)) for i in range(21)], 18, False); whorls = int((30 if not pine else 15) * (.8 + .2 * min(1.5, detail))); low = .07 if not pine else .42
    for i in range(whorls):
        u = (i + .3) / whorls; t = low + (.985 - low) * u; p, d = _along(trunk, t); n = rnd.randint(6, 8) if not pine else rnd.randint(4, 6); a = rnd.random() * 6.28
        for j in range(n):
            L = H * ((.255 * (1 - u) ** .82 + .014) if not pine else .20 * (math.sin(math.pi * (.25 + u * .65)))) * rnd.uniform(.78, 1.14); ang = math.radians((98 - 52 * u) if not pine else (84 - 45 * u)) + rnd.uniform(-.1, .1); pp, _ = _along(trunk, t + rnd.uniform(-.012, .012)); b = _axis(pp, _out(Z, a + math.tau * j / n + rnd.uniform(-.2, .2), ang, rnd), L, 8, .045, .16 if not pine else .24, rnd)
            _tube(v, f, b, [max(.0025, min(R * (1 - t) * .6 + .002, L * .017) * (1 - .85 * q / 8)) for q in range(9)], 5, True); m = max(3, int(L / H * (62 if not pine else 46) * min(1.25, .6 + .4 * detail))); twigs.append((b, .35, L * .65))
            for h in range(m):
                q = .12 + .86 * (h + rnd.random() * .4) / m; p2, d2 = _along(b, q); sd = d2.cross(Z).normalized() * (1 if h % 2 else -1); L2 = L * (.42 * (1 - q) ** .8 + .07) * rnd.uniform(.8, 1.15); e = (d2 * .62 + sd * .85 + Z * rnd.uniform(-.12, .12)).normalized(); c = _axis(p2, e, L2, 4, .05, -.05 if not pine else .3, rnd); _tube(v, f, c, [.0035 * H / 7 * (1 - .6 * z / 4) for z in range(5)], 3, False); twigs.append((c, 0, L2))
    nb = len(f); cols = []; total = sum([x[2] for x in twigs]); target = int(135000 * detail); nl = (.050 if not pine else .066) * (H / 6) ** .6; nw = nl * (.15 if not pine else .055); pal = [_rgb(c) for c in (["#1f3d22", "#294b28", "#335a2e", "#1a3420"] if not pine else ["#3a5a33", "#486b3a", "#2f4d2c"])]; white = _rgb("#f3f7fc")
    for pts, t0, ln in twigs:
        cnt = max(2, int(ln / total * target))
        for q in range(cnt):
            tt = t0 + (1 - t0) * (q + rnd.random()) / cnt; p, d = _along(pts, tt); a = q * G + rnd.random() * .5; o = _out(d, a, math.radians(rnd.uniform(38, 62) if not pine else rnd.uniform(18, 48)), rnd); s = nl * rnd.uniform(.8, 1.2); sd = o.cross(Z); sd = sd.normalized() * nw if sd.length > .01 else Vector((nw, 0, 0)); i0 = len(v); v.extend([p - sd * .5, p + sd * .5, p + o * s]); f.append((i0, i0 + 1, i0 + 2)); c = pal[int(rnd.random() * len(pal))]; g = rnd.uniform(.8, 1.2) * (1.0 if tt < .8 else 1.3)
            if snow and o.z > -.15 and noise.noise(p * 3.1) + rnd.uniform(-.2, .2) + o.z * .35 > .36: c = white; g = 1
            cols.extend([(c[0] * g, c[1] * g, c[2] * g, 1)] * 3)
    o = _grown(label, v, f, nb, cols, ["bark:#5b4636" if not pine else "bark:#8a5a3c", "leaf"], at, rnd)
    if snow: _snowcaps(o, twigs, H, rnd)
    return o

def _snowcaps(tree, twigs, H, rnd):
    """Liegender Schnee: weiche Polster oben auf den Ästen."""
    v = []; f = []
    for pts, t0, ln in twigs:
        if ln < H * .035 or rnd.random() < .68: continue
        a = [_along(pts, t0 * .6 + (1 - t0 * .6) * i / 5)[0] + Vector((0, 0, H * .0022)) for i in range(6)]; w = min(H * .0085, ln * .10) * rnd.uniform(.7, 1.2); _tube(v, f, a, [w * math.sin(math.pi * (.12 + .8 * i / 5)) for i in range(6)], 7, True, .55)
    if f: o = mk_mesh(tree.name + " Schnee", v, f, "snow", smooth=80); o.parent = tree

def _palm(label, H, at, rnd, detail):
    v = []; f = []; Z = Vector((0, 0, 1)); lean = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), 0)).normalized(); pts = [lean * H * .22 * (i / 40) ** 1.8 + Z * H * .86 * i / 40 for i in range(41)]; pts[0].z = -.2; _tube(v, f, pts, [H * .021 * (1 + .9 * math.exp(-i * .45)) * (1 + (.11 if i % 2 else 0)) * (1 - .25 * i / 40) for i in range(41)], 16, True); nb0 = len(f); top = pts[-1]; cols = []; twigs = []; lv = []
    n = 24
    for i in range(n):
        el = math.radians(78 - 92 * (i / n) ** .9); a = i * 2.39996; d = Vector((math.cos(a) * math.cos(el), math.sin(a) * math.cos(el), math.sin(el))); b = _axis(top, d, H * .36 * rnd.uniform(.88, 1.1), 14, .018, -.62, rnd); _tube(v, f, b, [H * .0036 * (1 - .8 * q / 14) for q in range(15)], 5, True); lv.append((b, i / n))
    nb = len(f)
    for b, age in lv:
        c0 = _rgb("#5f8f2f" if age < .8 else "#8f8a3a"); m = int(54 * max(.6, min(1.5, detail)))
        for j in range(m):
            t = .12 + .87 * j / m; p, d = _along(b, t); s0 = d.cross(Z); s0 = s0.normalized() if s0.length > .02 else Vector((1, 0, 0)); L = H * .088 * math.sin(math.pi * (.16 + .78 * t)) * rnd.uniform(.9, 1.1)
            for side in (-1, 1):
                e = (s0 * side + d * .55 + Z * .16).normalized(); w = d * H * .0032; g = rnd.uniform(.75, 1.2); c = (c0[0] * g, c0[1] * g, c0[2] * g, 1); i0 = len(v); mid = p + e * L * .55 - Z * L * .06; tip = p + e * L - Z * L * .38; v.extend([p - w * .5, p + w * .5, mid + w * .8, mid - w * .8, tip]); f.extend([(i0, i0 + 1, i0 + 2, i0 + 3), (i0 + 3, i0 + 2, i0 + 4)]); cols.extend([c] * 5)
    return _grown(label, v, f, nb, cols, ["bark:#8b7355", "leaf"], at, rnd)

def _land(x, y, s):
    """Höhe des Geländes; in der Mitte bleibt es eben, damit das Motiv sauber steht."""
    size, hills, seed, flat = s; r = math.hypot(x, y); k = max(0, min(1, (r - flat) / (size * .22 + .01))); k = k * k * (3 - 2 * k); q = Vector((x / size * 3.2 + seed * 11.7, y / size * 3.2 - seed * 5.3, seed)); return (noise.fractal(q, 1.0, 2.0, 5) * hills * max(0, 1 - r / size) + noise.noise(Vector((x, y, 0)) * (1.1 / size) + Vector((seed, 3, 7))) * hills * min(7, r / size * 1.6) + min(8, max(0, r / size - .3)) * hills) * k + noise.noise(Vector((x * 1.7, y * 1.7, seed))) * .025 * min(1, r / max(.5, flat))

def mk_ground(size=40, hills=1.2, stuff="grass", flat=3.0, seed=1, name="Boden"):
    """Gelände um den Ursprung, in der Mitte (Radius flat) eben auf z = 0. stuff: grass snow sand dirt stone planks concrete … hills=0 für einen flachen Boden."""
    n = 240; s = (float(size), float(hills), float(seed), float(flat)); v = []; f = []
    for i in range(n + 1):
        for j in range(n + 1): a = (i / n * 2 - 1); b = (j / n * 2 - 1); x = math.copysign(abs(a) ** 1.5 * size * .5 + abs(a) ** 14 * size * 12, a); y = math.copysign(abs(b) ** 1.5 * size * .5 + abs(b) ** 14 * size * 12, b); v.append((x, y, _land(x, y, s) if hills else 0))
    for i in range(n):
        for j in range(n): k = i * (n + 1) + j; f.append((k, k + n + 1, k + n + 2, k + 1))
    o = mk_mesh(name, v, f, stuff + "+far" if hills else stuff, smooth=80); o["mk_land"] = list(s) if hills else [float(size), 0.0, 0.0, 1.0]
    if o.data.polygons[0].normal.z < 0: o.data.flip_normals()
    for h in list(bpy.context.scene.objects):
        if "mk_haus" in h: _sink(o, h)
    return o

def _sink(ground, house):
    """Boden unter einem Haus absenken, damit kein Gras und kein Schnee durch die Dielen kommt."""
    w, d = house["mk_haus"]; bpy.context.view_layer.update(); m = house.matrix_world.inverted(); g = ground.matrix_world; back = g.inverted(); z0 = house.matrix_world.translation.z - .14
    for v in ground.data.vertices:
        p = g @ v.co; q = m @ p
        if abs(q.x) < w / 2 - .02 and abs(q.y) < d / 2 - .02 and p.z > z0: p.z = z0; v.co = back @ p

def mk_height(ground, x, y):
    """Bodenhöhe an der Stelle – damit nichts schwebt oder versinkt."""
    s = tuple(ground["mk_land"]); return _land(x, y, s) if s[1] else 0.0

def _tuft(kind, rnd, seed):
    v = []; f = []; cols = []; Z = Vector((0, 0, 1))
    if kind == "rocks": o = mk_ball("Stein", .5, stuff="stone", scale=(rnd.uniform(.8, 1.3), rnd.uniform(.7, 1.1), rnd.uniform(.45, .75)), rough=.42, seed=seed); return o
    pal = [_rgb(c) for c in {"grass": ["#4f6128", "#647434", "#41531f", "#8a8a4a"], "dry_grass": ["#a8925a", "#c0a96c", "#8c7a48"], "flowers": ["#4f6128", "#647434"], "leaves": ["#c8641b", "#d98a1f", "#b13d17", "#8a4a1c"]}[kind]]
    if kind == "leaves":
        for i in range(70):
            a = rnd.random() * 6.28; r = .8 * rnd.random() ** .5; p = Vector((math.cos(a) * r, math.sin(a) * r, .012 + rnd.random() * .02)); o = Vector((math.cos(a * 7), math.sin(a * 7), rnd.uniform(-.1, .25))).normalized(); s = o.cross(Z).normalized(); L = rnd.uniform(.06, .1); i0 = len(v); v.extend([p, p + o * L * .5 + s * L * .34 + Z * L * .16, p + o * L, p + o * L * .5 - s * L * .34 + Z * L * .16]); f.append((i0, i0 + 1, i0 + 2, i0 + 3)); cols.extend([pal[int(rnd.random() * 4)]] * 4)
        return _grown("Laub", v, f, 0, cols, ["leaf", "leaf"], (0, 0, 0), rnd)
    for i in range(330 if kind != "flowers" else 60):
        a = rnd.random() * 6.28; r = .62 * rnd.random() ** .5; p = Vector((math.cos(a) * r, math.sin(a) * r, -.01)); b = rnd.random() * 6.28; o = Vector((math.cos(b), math.sin(b), 0)); s = Vector((-o.y, o.x, 0)); L = rnd.uniform(.07, .21) * (1.4 if kind == "flowers" else 1); w = rnd.uniform(.0028, .0055); be = rnd.uniform(.15, .75); c = pal[int(rnd.random() * len(pal))]; dk = (c[0] * .45, c[1] * .45, c[2] * .45, 1); i0 = len(v)
        v.extend([p - s * w, p + s * w, p + Z * L * .5 + o * L * be * .22 + s * w * .8, p + Z * L * .5 + o * L * be * .22 - s * w * .8, p + Z * L * (1 - be * .3) + o * L * be * .8]); f.extend([(i0, i0 + 1, i0 + 2, i0 + 3), (i0 + 3, i0 + 2, i0 + 4)]); cols.extend([dk, dk, c, c, c])
        if kind == "flowers" and i % 4 == 0:
            tip = v[-1]; hue = _rgb(["#ffffff", "#ffd23f", "#e2574c", "#8f6be0"][(seed + i // 4) % 4 if seed % 2 else seed % 4])
            for z in range(7): q = math.tau * z / 7; e = Vector((math.cos(q), math.sin(q), .25)); e2 = Vector((-e.y, e.x, 0)); i1 = len(v); v.extend([tip, tip + e * .012 + e2 * .006, tip + e * .026, tip + e * .012 - e2 * .006]); f.append((i1, i1 + 1, i1 + 2, i1 + 3)); cols.extend([_rgb("#e8b52a"), hue, hue, hue])
    return _grown("Büschel", v, f, 0, cols, ["leaf", "leaf"], (0, 0, 0), rnd)

def mk_scatter(ground, what="grass", count=None, radius=14.0, size=1.0, avoid=(), center=(0, 0), seed=1):
    """Verteilt grass, dry_grass, flowers, rocks, leaves oder ein eigenes Objekt auf dem Gelände, genau auf Bodenhöhe. avoid = [(x, y, radius), …] bleibt frei."""
    rnd = random.Random(seed * 31 + 5); own = not isinstance(what, str); kinds = [what] if own else [_tuft(what, rnd, i + 1) for i in range(4)]; area = math.pi * radius * radius
    if count is None: count = {"grass": int(min(2600, area * 2.6)), "dry_grass": int(min(1500, area * 2.2)), "flowers": int(min(400, area * .35)), "rocks": int(max(6, area * .07)), "leaves": int(min(700, area * 1.2))}.get(what if not own else "", 20)
    col = bpy.data.collections.new("Verteilt " + (what.name if own else what)); bpy.context.scene.collection.children.link(col); made = 0; tries = 0; near = []
    while made < count and tries < count * 12:
        tries += 1; a = rnd.random() * 6.2832; r = radius * rnd.random() ** (.5 if own or what != "grass" else .72); x = center[0] + math.cos(a) * r; y = center[1] + math.sin(a) * r
        if any([math.hypot(x - q[0], y - q[1]) < q[2] for q in avoid]) or max(abs(x), abs(y)) > ground["mk_land"][0] * .49: continue
        src = kinds[made % len(kinds)]; o = src.copy(); z = mk_height(ground, x, y); s = size * rnd.uniform(.75, 1.25)
        if what == "rocks": s = size * (.12 + .5 * rnd.random() ** 4); z += s * .08
        e = .3; nx = Vector((mk_height(ground, x - e, y) - mk_height(ground, x + e, y), mk_height(ground, x, y - e) - mk_height(ground, x, y + e), 2 * e)).normalized(); up = nx if not own else Vector((0, 0, 1)); o.matrix_basis = Matrix.Translation((x, y, z)) @ up.to_track_quat("Z", "Y").to_matrix().to_4x4() @ Matrix.Rotation(rnd.random() * 6.28, 4, "Z") @ Matrix.Scale(s, 4); col.objects.link(o); made += 1
        for ch in (src.children if own else []): q = ch.copy(); col.objects.link(q); q.parent = o
    if not own:
        for s in kinds: bpy.data.objects.remove(s)
    return col

# ---------- Szene, Licht, Kamera, Prüfung, Bild ----------
def mk_start(clear=True):
    """Neue Szene: entfernt nur Standard-Würfel/Kamera/Licht und alles, was ein früherer Lauf der Bausteine gebaut hat."""
    s = bpy.context.scene; gone = 0
    for o in list(bpy.data.objects):
        mine = any([m and m.name.startswith("mk ") for m in (o.data.materials if o.data and hasattr(o.data, "materials") else [])]) or o.name.startswith("mk ")
        plain = o.type in ("CAMERA", "LIGHT") and o.name in ("Camera", "Light", "Kamera", "Licht") or o.type == "MESH" and o.name in ("Cube", "Würfel") and len(o.data.vertices) == 8
        if clear and (mine or plain): bpy.data.objects.remove(o); gone += 1
    for c in list(bpy.data.collections):
        if clear and c.name.startswith("Verteilt ") and not c.objects: bpy.data.collections.remove(c)
    for me in list(bpy.data.meshes):
        if me.users == 0: bpy.data.meshes.remove(me)
    s.unit_settings.system = "METRIC"; mk_quality("preview"); print("Szene bereit,", gone, "alte Objekte entfernt, es bleiben:", [o.name for o in s.objects][:12])

def mk_quality(level="good"):
    """preview, good oder best: Cycles mit Entrauschen, Grafikkarte wenn möglich, natürliche Farben."""
    s = bpy.context.scene; level = {"draft": "preview", "low": "preview", "fast": "preview", "high": "best", "ultra": "best", "final": "best"}.get(str(level).lower(), str(level).lower())
    try: s.render.engine = "CYCLES"
    except TypeError: return
    c = s.cycles; c.samples = {"preview": 48, "good": 160, "best": 512}.get(level, 160); c.use_denoising = True; c.use_adaptive_sampling = True; c.adaptive_threshold = {"preview": .06, "good": .02}.get(level, .008); c.max_bounces = 10; c.transparent_max_bounces = 12; c.caustics_reflective = False; c.caustics_refractive = False; c.sample_clamp_indirect = 8
    pr = bpy.context.preferences.addons.get("cycles")
    if pr and pr.preferences.compute_device_type != "NONE": c.device = "GPU"
    v = s.view_settings
    for look in ("AgX", "Filmic"):
        try: v.view_transform = look; break
        except TypeError: pass
    for look in ("AgX - Medium High Contrast", "Medium High Contrast"):
        try: v.look = look; break
        except TypeError: pass

def mk_light(mood="day", angle=None, strength=1.0):
    """Himmel und Sonne passend zusammen. mood: day golden sunset overcast night moonlight winter studio dark_studio. angle = Himmelsrichtung der Sonne in Grad (0 = +x, 90 = +y)."""
    mood = {"dusk": "sunset", "evening": "sunset", "morning": "golden", "dawn": "golden", "dark": "night", "cloudy": "overcast", "snow": "winter", "sunny": "day", "abend": "sunset", "nacht": "night", "tag": "day"}.get(str(mood).lower(), str(mood).lower())
    for o in list(bpy.data.objects):
        if o.name.startswith("mk Licht") and not o.name.startswith(("mk Licht Lampe", "mk Licht Raum")): bpy.data.objects.remove(o)
    s = bpy.context.scene; w = bpy.data.worlds.get("mk Welt") or bpy.data.worlds.new("mk Welt"); s.world = w; w.use_nodes = True; t = w.node_tree; t.nodes.clear(); out = _new(t, "ShaderNodeOutputWorld", 400); bg = _new(t, "ShaderNodeBackground", 200); t.links.new(bg.outputs[0], out.inputs[0]); s.view_settings.exposure = 0
    if "studio" in mood:
        dark = mood == "dark_studio"; bg.inputs[0].default_value = _rgb("#0b0c0f" if dark else "#e4e6ea"); bg.inputs[1].default_value = .25 if dark else .55; lo, hi = _bounds([o for o in s.objects if o.type == "MESH" and not o.name.startswith("mk ") and "mk_land" not in o]); c = (lo + hi) / 2; r = max(.05, (hi - lo).length / 2); a = math.radians(angle if angle is not None else -50)
        for nm, da, el, size, power, colr in (("Haupt", 0, 45, 1.6, 95, "#fff4e6"), ("Füll", 95, 20, 2.4, 26 if not dark else 8, "#dfeaff"), ("Kante", 190, 40, 1.1, 130, "#ffffff")):
            l = bpy.data.lights.new("mk Licht " + nm, "AREA"); l.energy = power * r * r * strength * 2.2; l.size = size * r; l.color = _rgb(colr)[:3]; o = bpy.data.objects.new("mk Licht " + nm, l); s.collection.objects.link(o); b = a + math.radians(da); e = math.radians(el); o.location = c + Vector((math.cos(b) * math.cos(e), math.sin(b) * math.cos(e), math.sin(e))) * r * 3.4; o.rotation_euler = (c - o.location).to_track_quat("-Z", "Y").to_euler()
        return
    el, colr, power, soft, sky, tint = {"day": (48, "#fff3df", 4.2, .6, 1.0, None), "golden": (13, "#ffb56b", 4.4, .9, 1.0, None), "sunset": (5, "#ff8a4a", 3.2, 1.2, 1.1, None), "overcast": (60, "#eef3fa", .9, 25, 1.0, "#c9d3de"), "night": (35, "#9db8ff", .28, .8, 1.0, "#0a1226"), "moonlight": (32, "#a9c1ff", .9, .8, 1.0, "#101c3a"), "winter": (16, "#ffd9b0", 3.4, 1.0, 1.0, None)}.get(mood, (48, "#fff3df", 4.2, .6, 1.0, None)); a = math.radians(angle if angle is not None else -58)
    if tint: bg.inputs[0].default_value = _rgb(tint); bg.inputs[1].default_value = (1.0 if mood == "overcast" else .55) * strength
    else:
        k = _new(t, "ShaderNodeTexSky", -100)
        for typ in ("MULTIPLE_SCATTERING", "NISHITA", "HOSEK_WILKIE"):
            try: k.sky_type = typ; break
            except TypeError: pass
        if hasattr(k, "sun_disc"): k.sun_disc = False
        if hasattr(k, "sun_elevation"): k.sun_elevation = math.radians(el); k.sun_rotation = math.pi / 2 - a
        if hasattr(k, "aerosol_density"): k.aerosol_density = 1.4
        hs = _new(t, "ShaderNodeHueSaturation"); hs.inputs[1].default_value = .62; t.links.new(k.outputs[0], hs.inputs[4]); t.links.new(hs.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = {"day": .22, "golden": .34, "sunset": .5, "winter": .34}.get(mood, .22) * strength
    l = bpy.data.lights.new("mk Licht Sonne", "SUN"); l.energy = power * strength; l.color = _rgb(colr)[:3]; l.angle = math.radians(soft); o = bpy.data.objects.new("mk Licht Sonne", l); s.collection.objects.link(o); e = math.radians(el); d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))); o.location = d * 20; o.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()

def mk_lamp(at, power=60, color="#ffb066", size=.05):
    """Einzelne Lampe, Kerze, Laterne."""
    l = bpy.data.lights.new("mk Licht Lampe", "POINT"); l.energy = power; l.color = _rgb(color)[:3]; l.shadow_soft_size = size; o = bpy.data.objects.new("mk Licht Lampe", l); bpy.context.scene.collection.objects.link(o); o.location = at; return o

def _objs(target):
    """Objekt, Name oder Liste davon -> Liste von Objekten (Unbekanntes fällt weg)."""
    l = list(target) if isinstance(target, (list, tuple)) else [target]
    return [o for o in [bpy.data.objects.get(x) if isinstance(x, str) else x for x in l] if o]

def _bounds(objs):
    objs = _objs(objs)
    bpy.context.view_layer.update(); p = [o.matrix_world @ Vector(c) for x in objs for o in [x] + list(x.children_recursive) if o.type in ("MESH", "CURVE", "FONT") for c in o.bound_box]
    if not p: return Vector((-1, -1, 0)), Vector((1, 1, 2))
    return Vector([min([q[i] for q in p]) for i in range(3)]), Vector([max([q[i] for q in p]) for i in range(3)])

def mk_inside(room, corner=1, height=1.6, lens=20, light=1.0, size=(1920, 1080)):
    """Blick in ein begehbares Haus: Kamera in Ecke 1 bis 4, dazu weiches Fülllicht, damit der Raum nicht absäuft. room = Haus aus mk_house. Eigene Lampen mit mk_lamp kommen dazu."""
    s = bpy.context.scene; lo, hi = _bounds([room]); c = (lo + hi) / 2; sx, sy = ((1, -1), (-1, -1), (-1, 1), (1, 1))[(int(corner) - 1) % 4]; w = (hi.x - lo.x) / 2 * .72; d = (hi.y - lo.y) / 2 * .72
    k = mk_camera(room, lens=lens, blur=False, size=size); k.location = (c.x + sx * w, c.y + sy * d, lo.z + height); k.rotation_euler = (Vector((c.x - sx * w * .35, c.y - sy * d * .35, lo.z + height * .72)) - k.location).to_track_quat("-Z", "Y").to_euler()
    for o in list(bpy.data.objects):
        if o.name.startswith("mk Licht Raum"): bpy.data.objects.remove(o)
    l = bpy.data.lights.new("mk Licht Raum", "AREA"); l.shape = "RECTANGLE"; l.size = w * 1.5; l.size_y = d * 1.5; l.color = _rgb("#ffe2bd")[:3]; l.energy = 16 * w * d * light; o = bpy.data.objects.new("mk Licht Raum", l); s.collection.objects.link(o); o.location = (c.x, c.y, lo.z + 2.45); o.visible_camera = False; return k

def mk_camera(target=None, angle=-50, height=14, lens=50, room=1.12, blur=True, size=(1920, 1080), aim=None):
    """Kamera, die das Motiv genau füllt. target = Objekt oder Liste, angle = Blick aus welcher Himmelsrichtung (Grad, -90 = von vorn), height = Grad über dem Horizont, room > 1 lässt mehr Umgebung."""
    s = bpy.context.scene; objs = (_objs(target) if target else []) or [o for o in s.objects if o.type == "MESH" and "mk_land" not in o]; lo, hi = _bounds(objs); c = (lo + hi) / 2; s.render.resolution_x, s.render.resolution_y = size; s.render.resolution_percentage = 100
    d = bpy.data.objects.get("mk Kamera") or bpy.data.objects.new("mk Kamera", bpy.data.cameras.new("mk Kamera"))
    if d.name not in s.collection.objects: s.collection.objects.link(d)
    cam = d.data; cam.lens = lens; cam.clip_end = 2000; cam.clip_start = .01; s.camera = d; a = math.radians(angle); e = math.radians(height); back = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))); q = (-back).to_track_quat("-Z", "Y"); right = q @ Vector((1, 0, 0)); up = q @ Vector((0, 1, 0)); tx = 18 / lens; ty = tx * size[1] / size[0]
    if size[1] > size[0]: ty = 18 / lens; tx = ty * size[0] / size[1]
    pts = []
    for x in objs:
        for o in [x] + list(x.children_recursive):
            if o.type == "MESH": n = len(o.data.vertices); pts.extend([o.matrix_world @ o.data.vertices[i].co - c for i in range(0, n, max(1, n // 1500))])
            elif o.type in ("CURVE", "FONT"): pts.extend([o.matrix_world @ Vector(b) - c for b in o.bound_box])
    dist = max([max(abs(p.dot(right)) / tx, abs(p.dot(up)) / ty) + p.dot(back) for p in pts]) * room; d.location = c + back * dist; land = [o for o in s.objects if "mk_land" in o]
    if land: d.location.z = max(d.location.z, mk_height(land[0], d.location.x, d.location.y) + .25)
    if aim is not None and not (isinstance(aim, (tuple, Vector)) and len(aim) == 3 and not hasattr(aim[0], "name")):
        z = _bounds(list(aim) if isinstance(aim, (list, tuple)) else [aim]); aim = (z[0] + z[1]) / 2
    look = Vector(aim) if aim is not None else c; d.rotation_mode = "XYZ"; d.rotation_euler = (look - d.location).to_track_quat("-Z", "Y").to_euler(); cam.dof.use_dof = bool(blur); cam.dof.focus_distance = max(.05, (c - d.location).length - (hi - lo).length * .18); cam.dof.aperture_fstop = 2.8 if (hi - lo).length < 3 else 4.0
    print("Kamera", round(dist, 2), "m vom Motiv, Motiv ist", [round(x, 2) for x in hi - lo], "m groß"); return d

def mk_check():
    """Selbstprüfung: findet Schwebendes, Versunkenes, fehlende Materialien, doppelte Teile, falsche Größen, leeres Bild. Gibt die Fehler als Text aus."""
    bpy.context.view_layer.update(); s = bpy.context.scene; bad = []; land = [o for o in s.objects if "mk_land" in o]; hidden = [c.name for c in bpy.data.collections if c.name.startswith("Verteilt ")]; objs = [o for o in s.objects if o.type in ("MESH", "FONT", "CURVE") and "mk_land" not in o and not any([c.name in hidden for c in o.users_collection])]; box = {}
    for o in objs: box[o.name] = _bounds([o])
    def touch(a, b, g): return all([a[0][i] <= b[1][i] + g and b[0][i] <= a[1][i] + g for i in range(3)])
    size = max([(b[1] - b[0]).length for b in box.values()] or [1])
    ground = set()
    for o in objs:
        lo, hi = box[o.name]; z = mk_height(land[0], (lo.x + hi.x) / 2, (lo.y + hi.y) / 2) if land else 0
        if lo.z - z < max(.02, size * .01): ground.add(o.name)
        if land and hi.z < z - .01: bad.append(o.name + " liegt ganz unter dem Boden (Oberkante " + str(round(hi.z, 2)) + " m, Boden " + str(round(z, 2)) + " m)")
        if o.type == "MESH" and (not o.data.materials or not o.data.materials[0]): bad.append(o.name + " hat kein Material")
        if (hi - lo).length < .002: bad.append(o.name + " ist fast unsichtbar klein")
    todo = list(ground)
    while todo:
        a = todo.pop()
        for o in objs:
            if o.name not in ground and touch(box[a], box[o.name], max(.004, size * .002)): ground.add(o.name); todo.append(o.name)
    bad.extend([o.name + " schwebt frei in der Luft (Unterkante " + str(round(box[o.name][0].z, 2)) + " m) und berührt kein anderes Teil" for o in objs if o.name not in ground and not o.parent])
    for i in range(len(objs)):
        for j in range(i): a = box[objs[i].name]; b = box[objs[j].name]; same = (a[0] - b[0]).length + (a[1] - b[1]).length; bad.extend([objs[i].name + " und " + objs[j].name + " liegen genau aufeinander"] if same < 1e-4 and (a[1] - a[0]).length > .002 else [])
    if not s.camera: bad.append("keine Kamera: mk_camera(motiv) aufrufen")
    if not s.world or not any([o.type == "LIGHT" for o in s.objects]): bad.append("kein Licht: mk_light(…) aufrufen")
    print("PRÜFUNG:", "alles in Ordnung" if not bad else str(len(bad)) + " Fehler"); print("\n".join(["- " + b for b in bad[:14]])); print(len(objs), "Teile, Szene", [round(max([b[1][i] for b in box.values()] or [0]) - min([b[0][i] for b in box.values()] or [0]), 2) for i in range(3)], "m"); return bad

def mk_render(path, level="good", size=None):
    """Fertiges Bild als PNG speichern (voller Pfad)."""
    s = bpy.context.scene; mk_quality(level)
    if size: s.render.resolution_x, s.render.resolution_y = size
    s.render.resolution_percentage = 100; s.render.image_settings.file_format = "PNG"; s.render.filepath = path; bpy.ops.render.render(write_still=True); print("Bild gespeichert:", path)
