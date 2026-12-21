import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
which = sys.argv[-1]; gpu(48); hide(("Grass", "Fallen", "Pebble"))
ALB = dict(Nott_Bluestone=(.13, .13, .13), Bluestone=(.11, .11, .12), Stucco=(.5, .43, .33), StuccoTrim=(.6, .56, .5), CarvedSandstone=(.38, .29, .19), RedSandstone=(.25, .09, .05), Sandstone=(.42, .32, .2), Slate=(.12, .12, .12), DomeSlate=(.12, .12, .12))
src = [o for o in bpy.data.objects if o.name.startswith("Nott_" if which == "nott" else "College_") or which == "nott" and o.name.startswith("DomeRib")]
for o in src:
    for m in o.modifiers:
        if m.type == "BEVEL": m.segments = 1; m.show_viewport = m.show_render = which == "nott"
    if o.type == "CURVE": o.data.bevel_resolution = 1
dg = bpy.context.evaluated_depsgraph_get(); parts = []
for o in src:
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); n = bpy.data.objects.new("P", me); scene.collection.objects.link(n)
    for nm in ("UVMap", "Win"):
        if nm not in me.uv_layers: me.uv_layers.new(name=nm)
    for l in list(me.uv_layers):
        if l.name not in ("UVMap", "Win"): me.uv_layers.remove(l)
    parts.append(n)
for o in src: o.hide_render = True; o.hide_set(True)
for o in bpy.context.view_layer.objects: o.select_set(False)
for o in parts: o.select_set(True)
ob = parts[0]; bpy.context.view_layer.objects.active = ob; bpy.ops.object.join(); me = ob.data
# cut long pieces so that baked light varies along them
bm = bmesh.new(); bm.from_mesh(me)
def cut(co, no): bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, dist=1e-4)
if which == "nott":
    for z in np.arange(2.0, 17.0, 1.5): cut((0, 0, z), (0, 0, 1))
    for i in range(16): a = math.pi / 16 + math.tau * (i // 2 + .5) / 16 + (.13 if i % 2 else -.13); cut((0, 0, 0), (-math.sin(a), math.cos(a), 0))
else:
    for z in np.arange(1.0, 15.0, 2.0): cut((0, 0, z), (0, 0, 1))
    for x in np.arange(-50, 74, 4.0): cut((x, 0, 0), (1, 0, 0))
    for y in (-55, -52, -49, 49, 52, 55): cut((0, y, 0), (0, 1, 0))
bmesh.ops.triangulate(bm, faces=bm.faces[:])
for _ in range(4):                                       # corners are often buried in the next stone: big faces need samples in their middle too
    e = [x for x in bm.edges if x.calc_length() > (.8 if which == "nott" else 1.7)]; print("LONG", len(e), flush=True)
    if not e: break
    bmesh.ops.subdivide_edges(bm, edges=e, cuts=1); bmesh.ops.triangulate(bm, faces=[f_ for f_ in bm.faces if len(f_.verts) > 3])
bm.to_mesh(me); bm.free()
names = [m.name for m in me.materials]
for k, n in enumerate(names): me.materials[k] = simple("B_" + n, next((c for p, c in ALB.items() if n.startswith(p)), (.12, .11, .1)))
at = me.color_attributes.new("L", "FLOAT_COLOR", "CORNER"); me.color_attributes.active_color = at; print("BAKE", which, len(me.polygons), "tris")
def read():
    a = np.empty(len(me.loops) * 4, np.float32); me.color_attributes["L"].data.foreach_get("color", a); return a.reshape(-1, 4)[:, :3].copy()
# Sample a little inside every triangle, a few millimetres off the wall, so corners that touch other masonry do not come out black.
# The sampling mesh is invisible to light; the real building does the shadowing. Both sides are sampled; a face is turned round only when its front sees no light at all.
nt_ = len(me.polygons); tv = np.empty(nt_ * 3, np.int32); me.loops.foreach_get("vertex_index", tv); vc = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get("co", vc); T = vc.reshape(-1, 3)[tv].reshape(-1, 3, 3).astype(np.float64)
cen = T.mean(1, keepdims=True); d_ = cen - T; ln = np.linalg.norm(d_, axis=2, keepdims=True); S_ = T + d_ * np.minimum(.35, .07 / np.maximum(ln, 1e-6)); fn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-9); mat = ob.matrix_world.copy()
def side(sgn):
    q = S_ + fn[:, None] * .004 * sgn; q = q if sgn > 0 else q[:, [0, 2, 1]]; m = bpy.data.meshes.new("S"); m.vertices.add(nt_ * 3); m.vertices.foreach_set("co", q.reshape(-1).astype(np.float32)); m.loops.add(nt_ * 3); m.loops.foreach_set("vertex_index", np.arange(nt_ * 3, dtype=np.int32)); m.polygons.add(nt_); m.polygons.foreach_set("loop_start", np.arange(0, nt_ * 3, 3, dtype=np.int32)); m.update(calc_edges=True)
    o = bpy.data.objects.new("S", m); scene.collection.objects.link(o); o.matrix_world = mat; m.materials.append(simple("S", (.3, .3, .3))); c = m.color_attributes.new("L", "FLOAT_COLOR", "CORNER"); m.color_attributes.active_color = c
    for k in ("visible_camera", "visible_diffuse", "visible_glossy", "visible_transmission", "visible_volume_scatter", "visible_shadow"): setattr(o, k, False)
    def rd(): x = np.empty(nt_ * 12, np.float32); m.color_attributes["L"].data.foreach_get("color", x); return x.reshape(-1, 3, 4)[:, :, :3].copy()
    r = bake(o, "VERTEX_COLORS", rd); bpy.data.objects.remove(o); return r if sgn > 0 else r[:, [0, 2, 1]]
start = np.empty(nt_, np.int32); me.polygons.foreach_get("loop_start", start); lp = start[:, None] + np.arange(3)
A0 = side(1); A1 = side(-1); back = (A0.mean((1, 2)) < .008) & (A1.mean((1, 2)) > .04); print("FLIPPED", back.sum(), "of", len(back)); L = np.where(back[:, None, None], A1, A0)
bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); lay = bm.loops.layers.float_color["L"]
for i_, f_ in enumerate(bm.faces):
    for j_, l_ in enumerate(f_.loops): l_[lay] = (*L[i_, j_], 1)
bmesh.ops.reverse_faces(bm, faces=[bm.faces[i_] for i_ in np.where(back)[0]]); bm.to_mesh(me); bm.free(); me.update(); L = read()
tl, mi, vi, co, no = corners(me); U, W = ({n: np.empty(len(me.loops) * 2, np.float32) for n in ("UVMap", "Win")}).values()
me.uv_layers["UVMap"].data.foreach_get("uv", U); me.uv_layers["Win"].data.foreach_get("uv", W); U, W = U.reshape(-1, 2), W.reshape(-1, 2)
# average noise over corners sharing position+normal, then flood light into vertices buried in the masonry
f, inv = weld([(co[vi], 500), (no, 8)]); n = len(f); acc = np.zeros((n, 3)); np.add.at(acc, inv, L); acc /= np.bincount(inv, minlength=n)[:, None]
lum = acc.mean(1); bad = lum < .003; tri = inv[tl].reshape(-1, 3); print("BURIED", bad.sum(), "of", n, "median", np.median(lum), "p95", np.percentile(lum, 95))
fv, vinv = weld([(co[vi], 500)])
for _ in range(12):
    if not bad.any(): break
    s, c = np.zeros((n, 3)), np.zeros(n)
    for a, b in ((0, 1), (1, 2), (2, 0), (1, 0), (2, 1), (0, 2)): ok = ~bad[tri[:, b]]; np.add.at(s, tri[ok, a], acc[tri[ok, b]]); np.add.at(c, tri[ok, a], 1)
    fix = bad & (c > 0); acc[fix] = s[fix] / c[fix][:, None] * .8; bad &= ~fix
L = acc[inv].astype(np.float32)
o_, idx = np.argsort(mi, kind="stable"), None; tl = tl.reshape(-1, 3)[o_].ravel(); groups = []; ms = mi[o_]
for k in np.unique(ms): w = np.where(ms == k)[0]; groups.append([names[k], int(w[0] * 3), int(len(w) * 3)])
P, N_, UU, WW, C_ = co[vi][tl], no[tl], U[tl], W[tl], np.clip(np.sqrt(np.clip(L[tl], 0, None) / K), 0, 1)
f, inv = weld([(P, 1000), (N_, 60), (UU, 2000), (WW, 1000)]); c = np.concatenate((C_[f], np.ones((len(f), 1))), 1)
write(os.path.join(PUB, which + ".bin"), dict(position=yup(P[f]).astype(np.float32), normal=np.concatenate((np.round(yup(N_[f]) * 127), np.zeros((len(f), 1))), 1).astype(np.int8), uv=UU[f].astype(np.float32), win=WW[f].astype(np.float32), light=np.round(c * 255).astype(np.uint8), index=inv.astype(np.uint32)), groups=groups)
