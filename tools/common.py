import bpy, bmesh, math, os, sys, json, numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PUB = os.path.join(ROOT, "public", "data"); K = 4.0   # ambient is stored as sqrt(E/pi / K)
scene = bpy.context.scene
def gpu(spp):
    p = bpy.context.preferences.addons["cycles"].preferences; p.compute_device_type = "METAL"; p.get_devices()
    for d in p.devices: d.use = d.type == "METAL"
    scene.render.engine = "CYCLES"; scene.cycles.device = "GPU"; scene.cycles.samples = spp; scene.cycles.use_adaptive_sampling = False; scene.cycles.use_denoising = False
def hide(prefixes):
    for o in bpy.data.objects:
        if o.name.startswith(prefixes): o.hide_render = True
def simple(name, col):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); d = nt.nodes.new("ShaderNodeBsdfDiffuse"); d.inputs[0].default_value = (*col, 1)
    nt.links.new(d.outputs[0], nt.nodes.new("ShaderNodeOutputMaterial").inputs[0]); return m
def bake(ob, target, read):
    """Ambient = sky light (direct+bounced) + bounced sun. Direct sun stays real-time in the browser."""
    for o in bpy.context.view_layer.objects: o.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob; bg = scene.world.node_tree.nodes["Background"].inputs["Strength"]; sun = bpy.data.lights["Sun"]; s0, e0 = bg.default_value, sun.energy; r = 0
    for s, e, f in ((s0, 0, {"DIRECT", "INDIRECT"}), (0, e0, {"INDIRECT"})):
        bg.default_value, sun.energy = s, e; bpy.ops.object.bake(type="DIFFUSE", pass_filter=f, target=target, margin=4); r = r + read()
    bg.default_value, sun.energy = s0, e0; return r
def write(path, arrays, **meta):
    """name.bin: uint32 header length, json header, then raw little-endian arrays (4-byte aligned)."""
    h, off, blobs = {"arrays": {}, **meta}, 0, []
    for k, a in arrays.items():
        b = a.tobytes(); b += b"\0" * (-len(b) % 4); h["arrays"][k] = [a.dtype.name, a.shape[1] if a.ndim > 1 else 1, a.shape[0], off]; blobs.append(b); off += len(b)
    j = json.dumps(h, separators=(",", ":")).encode(); j += b" " * (-(len(j) + 4) % 4)
    with open(path, "wb") as f: f.write(len(j).to_bytes(4, "little") + j + b"".join(blobs))
    print("WROTE", os.path.basename(path), round(os.path.getsize(path) / 1e6, 2), "MB", {k: v[2] for k, v in h["arrays"].items()})
def yup(a): return np.stack((a[:, 0], a[:, 2], -a[:, 1]), 1)
def corners(me):
    """Triangulated per-corner arrays."""
    me.calc_loop_triangles(); nl, nt = len(me.loops), len(me.loop_triangles); vi = np.empty(nl, np.int32); me.loops.foreach_get("vertex_index", vi); tl = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get("loops", tl)
    mi = np.empty(nt, np.int32); me.loop_triangles.foreach_get("material_index", mi); co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get("co", co); no = np.empty(nl * 3, np.float32); me.corner_normals.foreach_get("vector", no)
    return tl, mi, vi, co.reshape(-1, 3), no.reshape(-1, 3)
def weld(cols):
    """Unique rows over quantised per-corner columns -> (first index, inverse)."""
    q = np.ascontiguousarray(np.concatenate([np.round(c * s).astype(np.int32) for c, s in cols], 1)); v = q.view([("", q.dtype)] * q.shape[1]).ravel(); _, f, inv = np.unique(v, return_index=True, return_inverse=True); return f, inv.ravel()
