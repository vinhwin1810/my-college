import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
kind = sys.argv[-1]; rng = np.random.default_rng(7); o = next(x for x in bpy.data.objects if x.type == "MESH" and x.name.endswith("_LOD1") and not any(k in x.name for k in ("leaves", "trunk", "branches"))); me = o.data
CFG = dict(jac=dict(d=(.28, .07), b0=.10, b1=.0015, t=.35, l1=.34), isl=dict(b0=.18, b1=.0, t=.55, l1=.40), sml=dict(b0=.35, b1=.08, t=.4, l1=.36))[kind]
me.calc_loop_triangles(); nt = len(me.loop_triangles); tv = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get("vertices", tv); tv = tv.reshape(-1, 3); tl = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get("loops", tl); tl = tl.reshape(-1, 3)
mi = np.empty(nt, np.int32); me.loop_triangles.foreach_get("material_index", mi); co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3); uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers.active.data.foreach_get("uv", uv); uv = uv.reshape(-1, 2)
no = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get("vector", no); no = no.reshape(-1, 3)
p = np.arange(len(co)); E = np.concatenate((tv[:, :2], tv[:, 1:]))
while True:                                             # connected components by label propagation
    m = np.minimum(p[E[:, 0]], p[E[:, 1]]); q = p.copy()
    for a in (E[:, 0], E[:, 1], p[E[:, 0]], p[E[:, 1]]): np.minimum.at(q, a, m)
    q = q[q]; q = q[q]
    if (q == p).all(): break
    p = q
names = [m.name for m in me.materials]; leafk = [i for i, n in enumerate(names) if "leaves" in n][0]
def scale_of(n):
    for nd in bpy.data.materials[n].node_tree.nodes:
        if nd.type == "MAPPING": return np.array(nd.inputs["Scale"].default_value[:2])
    return np.ones(2)
print("MAPPING", {n: scale_of(n).round(3).tolist() for n in names})
# ---- leaves: one flat card per leaf, from the least-squares uv -> position map
T = tv[mi == leafk]; TL = tl[mi == leafk]; lab = p[T[:, 0]]; u, inv = np.unique(lab, return_inverse=True); n = len(u); ci = np.repeat(inv, 3); P, Q = co[T.ravel()].astype(np.float64), uv[TL.ravel()].astype(np.float64); cnt = np.bincount(ci, minlength=n).astype(float)
mean = lambda a: np.stack([np.bincount(ci, a[:, k], n) for k in range(a.shape[1])], 1) / cnt[:, None]
Pm, Qm = mean(P), mean(Q); dp, dq = P - Pm[ci], Q - Qm[ci]; A = np.zeros((n, 2, 2)); B = np.zeros((n, 3, 2))
for i in range(2):
    for j in range(2): A[:, i, j] = np.bincount(ci, dq[:, i] * dq[:, j], n)
    for j in range(3): B[:, j, i] = np.bincount(ci, dp[:, j] * dq[:, i], n)
ok = np.abs(np.linalg.det(A)) > 1e-14; J = np.zeros((n, 3, 2)); J[ok] = B[ok] @ np.linalg.inv(A[ok]); lo, hi = np.full((n, 2), 9.), np.full((n, 2), -9.); np.minimum.at(lo, ci, Q); np.maximum.at(hi, ci, Q)
size = np.linalg.norm(J @ (hi - lo)[:, :, None], axis=1)[:, 0]; ok &= (size < np.percentile(size[ok], 99.5) * 1.5) & (size > np.percentile(size[ok], 3)); lo, hi, J, Pm, Qm = lo[ok], hi[ok], J[ok], Pm[ok], Qm[ok]; n = len(lo)
cor = np.stack((lo, np.stack((hi[:, 0], lo[:, 1]), 1), hi, np.stack((lo[:, 0], hi[:, 1]), 1)), 1); qp = Pm[:, None] + np.einsum("nij,nkj->nki", J, cor - Qm[:, None]); nn = np.cross(J[:, :, 0], J[:, :, 1]); nn /= np.linalg.norm(nn, axis=1)[:, None] + 1e-9
# crown occlusion from a voxel grid of leaf counts, marched towards the sky and the horizon
s = (co[:, 2].max()) / 34; g0 = Pm.min(0) - s; vx = ((Pm - g0) / s).astype(int); D = np.zeros(vx.max(0) + 2); np.add.at(D, tuple(vx.T), 1); D /= np.percentile(D[D > 0], 90); occ = 0
for ax, rev, w, k in ((2, True, .4, .55), (0, True, .15, .55), (0, False, .15, .55), (1, True, .15, .55), (1, False, .15, .55)): d = np.flip(D, ax) if rev else D; c = np.cumsum(d, ax) - d * .5; occ = occ + w * np.exp(-k * (np.flip(c, ax) if rev else c))
ao = np.clip(occ[tuple(vx.T)] / np.percentile(occ[tuple(vx.T)], 95), .12, 1); ctr = np.array([*np.median(Pm[:, :2], 0), np.percentile(Pm[:, 2], 25)]); out = Pm - ctr; out /= np.linalg.norm(out, axis=1)[:, None]; nn *= np.sign((nn * out).sum(1))[:, None] + 1e-6; N = out * .55 + nn * .6; N /= np.linalg.norm(N, axis=1)[:, None]; rnd = rng.random(n); H = co[:, 2].max()
def leaves(keep, sc):
    i = np.where(keep)[0]; v = (Pm[i, None] + (qp[i] - Pm[i, None]) * sc).reshape(-1, 3); k = np.arange(len(i))[:, None] * 4 + np.array([0, 1, 2, 0, 2, 3])
    c = np.repeat(np.stack((rnd[i], ao[i], np.clip(Pm[i, 2] / H, 0, 1) ** 1.5, np.ones(len(i))), 1), 4, 0); return v, np.repeat(N[i], 4, 0), cor[i].reshape(-1, 2), c, k.ravel()
# ---- wood: keep the biggest twigs, collapse-decimate
def wood(k, frac, ratio):
    t = mi == k; T = tv[t]; TL = tl[t]; lab = p[T[:, 0]]; u, inv = np.unique(lab, return_inverse=True); sz = np.bincount(inv, np.linalg.norm(np.cross(co[T[:, 1]] - co[T[:, 0]], co[T[:, 2]] - co[T[:, 0]]), axis=1)); keep = sz >= np.quantile(sz, 1 - frac) if len(u) > 5 else sz > 0; f = keep[inv]; T, TL = T[f], TL[f]
    w, vi = np.unique(T.ravel(), return_inverse=True); m = bpy.data.meshes.new("w"); m.from_pydata(co[w].tolist(), [], vi.reshape(-1, 3).tolist()); m.uv_layers.new(name="UVMap").data.foreach_set("uv", uv[TL.ravel()].ravel()); 
    if ratio < .1: bm = bmesh.new(); bm.from_mesh(m); bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=.012); bm.to_mesh(m); bm.free(); print("WELDED", len(m.polygons))
    ob = bpy.data.objects.new("w", m); scene.collection.objects.link(ob); d = ob.modifiers.new("d", "DECIMATE"); d.ratio = ratio
    e = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); e.polygons.foreach_set("use_smooth", np.ones(len(e.polygons), bool)); L_, _, V, C, NN = corners(e); U = np.empty(len(e.loops) * 2, np.float32); e.uv_layers[0].data.foreach_get("uv", U); U = U.reshape(-1, 2) * scale_of(names[k]); P_ = C[V][L_]; fi, iv = weld([(P_, 2000), (NN[L_], 30), (U[L_], 4000)])
    vz = np.clip(((P_[fi] - g0) / s).astype(int), 0, np.array(D.shape) - 1); a = np.clip(occ[tuple(vz.T)] / np.percentile(occ, 95), .2, 1); c = np.stack((fi * 0. + .5, a, np.clip(P_[fi][:, 2] / H, 0, 1) ** 1.5 * .6, fi * 0. + 1), 1); return P_[fi], NN[L_][fi], U[L_][fi], c, iv
for lod in (0, 1):
    parts, groups = [], []; ni = nv = 0
    for k, nm in enumerate(names):
        if k == leafk: r = leaves(rng.random(n) < (1 if lod == 0 else CFG["l1"]), 1 if lod == 0 else 1.6)
        elif "branch" in nm:
            f = CFG["b1" if lod else "b0"]
            if not f: continue
            r = wood(k, f, CFG.get("d", (.55, .3))[lod])
        else: r = wood(k, 1, CFG["t"] * (.35 if lod else 1))
        parts.append((*r[:4], r[4] + nv)); groups.append(["leaves" if k == leafk else "branches" if "branch" in nm else "trunk", ni, len(r[4])]); ni += len(r[4]); nv += len(r[0])
    P_, N_, U_, C_, I_ = (np.concatenate([x[i] for x in parts]) for i in range(5)); print("TREE", kind, "lod", lod, [(g[0], g[2] // 3) for g in groups], "height", round(float(H), 2))
    write(os.path.join(PUB, f"{kind}{lod}.bin"), dict(position=yup(P_).astype(np.float32), normal=np.concatenate((np.round(yup(N_) * 127), np.zeros((len(N_), 1))), 1).astype(np.int8), uv=U_.astype(np.float32), color=np.round(C_ * 255).astype(np.uint8), index=I_.astype(np.uint32)), groups=groups)
