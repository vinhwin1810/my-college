import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from mathutils import Vector
gpu(24); scene.cycles.use_denoising = True; scene.render.use_persistent_data = True; scene.render.film_transparent = True; scene.compositing_node_group = None; S = 448; COLS, TONES = 8, ("green", "russet", "orange", "lime", "gold", "red")
C = {"orange": (.40, .11, .014), "red": (.27, .026, .012), "gold": (.44, .23, .022), "russet": (.20, .07, .022), "lime": (.20, .20, .03), "green": (.075, .11, .022)}
me = next(o.data for o in bpy.data.objects if o.name.startswith("Tree_jac"))
for o in bpy.data.objects:
    if o.type not in ("LIGHT", "CAMERA"): o.hide_render = True
t = bpy.data.objects.new("T", me); scene.collection.objects.link(t); cd = bpy.data.cameras.new("I"); cd.type = "ORTHO"; cd.ortho_scale = 26; cam = bpy.data.objects.new("I", cd); scene.collection.objects.link(cam); scene.camera = cam
r = scene.render; r.resolution_x = r.resolution_y = S; r.resolution_percentage = 100; r.use_border = False; r.image_settings.file_format = "OPEN_EXR"; r.image_settings.color_mode = "RGBA"; r.image_settings.color_depth = "16"; r.filepath = os.path.join(ROOT, "bake", "imp.exr"); atlas = np.zeros((S * 6, S * COLS, 4), np.float32)
for j, tone in enumerate(TONES):
    t.color = (*C[tone], 1); t.rotation_euler.z = j * 1.05
    for k in range(COLS):                                 # cell k: camera sits at azimuth k*45deg from the tree, looking at it
        a = math.tau * k / COLS; d = Vector((math.cos(a), math.sin(a), .05)); cam.location = Vector((0, 0, 12)) + d * 60; cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler(); bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(r.filepath); p = np.empty(S * S * 4, np.float32); im.pixels.foreach_get(p); bpy.data.images.remove(im); atlas[(5 - j) * S:(6 - j) * S, k * S:(k + 1) * S] = p.reshape(S, S, 4)
al = atlas[..., 3:]; rgb = atlas[..., :3] / np.maximum(al, .02)
for j in range(6): s = slice((5 - j) * S, (6 - j) * S); w = al[s]; m = (atlas[s][..., :3] * 1.).sum((0, 1)) / w.sum(); rgb[s] = np.where(w < .02, m, rgb[s])
out = np.concatenate((np.sqrt(np.clip(rgb / 2, 0, 1)), np.clip(al, 0, 1)), -1); o = bpy.data.images.new("o", S * COLS, S * 6, alpha=True); o.colorspace_settings.name = "Non-Color"; o.alpha_mode = "CHANNEL_PACKED"; o.pixels.foreach_set(out.astype(np.float32).ravel()); o.filepath_raw = os.path.join(ROOT, "bake", "impostors.png"); o.file_format = "PNG"; o.save(); print("WROTE impostors", rgb[al[..., 0] > .5].mean(0))
