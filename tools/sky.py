import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
# sky panorama as 8-bit sqrt(c/8); a small .hdr copy feeds the reflections
im = bpy.data.images.load(os.path.join(ROOT, "../union-college-blender/assets/bambanani_sunset/bambanani_sunset_8k.hdr")); w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); a = np.minimum(a.reshape(h, w, 4), 12.); top = a[h // 2 - 256:]      # from 5.6 deg below the horizon to the zenith
def save(x, name, hdr=False): H, W = x.shape[:2]; o = bpy.data.images.new(name, W, H, float_buffer=hdr); o.colorspace_settings.name = "Linear Rec.709" if hdr else "Non-Color"; y = np.ones((H, W, 4), np.float32); y[..., :3] = x[..., :3]; o.pixels.foreach_set(y.ravel()); o.filepath_raw = os.path.join(ROOT, "bake", name); o.file_format = "HDR" if hdr else "PNG"; o.save()
save(np.sqrt(np.clip(top / 8, 0, 1)), "sky.png"); s = a.reshape(h // 16, 16, w // 16, 16, 4).mean((1, 3)); save(s, "env.hdr", True); print("SKY", top.shape, "horizon rgb", a[h // 2 + 20:h // 2 + 60].mean((0, 1)), "p99", np.percentile(top, 99))
