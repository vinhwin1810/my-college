import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
gpu(64); hide(("Grass", "Fallen", "Pebble", "Ground", "street", "painted")); X0, X1, Y0, Y1, W, H = -130, 110, -90, 90, 1600, 1200
g = bpy.data.objects["Ground"].data; nx, ny = 241, 181; xs, ys = np.linspace(X0, X1, nx), np.linspace(Y0, Y1, ny); X, Y = np.meshgrid(xs, ys); i = np.arange(nx * ny).reshape(ny, nx)
me = bpy.data.meshes.new("LM"); me.from_pydata(np.stack((X, Y, X * 0 + .02), -1).reshape(-1, 3).tolist(), [], np.stack((i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]), -1).reshape(-1, 4).tolist())
vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get("vertex_index", vi); uv = np.stack(((X - X0) / (X1 - X0), (Y - Y0) / (Y1 - Y0)), -1).reshape(-1, 2)[vi]; me.uv_layers.new(name="UVMap").data.foreach_set("uv", uv.astype(np.float32).ravel())
ob = bpy.data.objects.new("LM", me); scene.collection.objects.link(ob); m = simple("LM", (.09, .10, .035)); me.materials.append(m); im = bpy.data.images.new("lm", W, H, float_buffer=True); nd = m.node_tree.nodes.new("ShaderNodeTexImage"); nd.image = im; m.node_tree.nodes.active = nd
def read(): a = np.empty(W * H * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(H, W, 4)[..., :3].copy()
L = bake(ob, "IMAGE_TEXTURES", read); k = np.exp(-np.arange(-6, 7) ** 2 / (2 * 2.2 ** 2)); k /= k.sum()
for ax in (0, 1): L = np.apply_along_axis(lambda v: np.convolve(np.pad(v, 6, "edge"), k, "valid"), ax, L)
print("GROUND median", np.median(L.reshape(-1, 3), 0), "p95", np.percentile(L, 95)); out = np.ones((H, W, 4), np.float32); out[..., :3] = np.clip(np.sqrt(L / K), 0, 1)
o = bpy.data.images.new("o", W, H); o.colorspace_settings.name = "Non-Color"; o.pixels.foreach_set(out.ravel()); o.filepath_raw = os.path.join(PUB, "ground_light.png"); o.file_format = "PNG"; o.save(); print("WROTE ground_light")
json.dump([dict(kind=o.name.split("_")[1], tone=o.name.split("_")[2].split(".")[0], color=list(o.color)[:3], m=[round(v, 5) for r in o.matrix_world for v in r]) for o in bpy.data.objects if o.name.startswith("Tree_")], open(os.path.join(PUB, "trees.json"), "w"), separators=(",", ":"))
props = dict(lamp=[], bench=[])
for o in bpy.data.objects:
    for p, n in (("street_lamp_01", "lamp"), ("painted_wooden_bench", "bench")):
        if o.name.startswith(p) and o.users_scene and o.name in bpy.data.collections["Props"].objects: props[n].append([round(v, 4) for v in (*o.location, o.rotation_euler.z, o.scale.x)])
json.dump(props, open(os.path.join(PUB, "props.json"), "w"), separators=(",", ":")); print("PROPS", len(props["lamp"]), len(props["bench"]))
