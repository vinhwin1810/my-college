import sharp from 'sharp'; import { existsSync, readFileSync, rmSync, writeFileSync } from 'fs'; import { execFileSync } from 'child_process'
const raw = { raw: { width: 8192, height: 2304, channels: 3 }, limitInputPixels: false }
writeFileSync('bake/sky.raw', await sharp('bake/sky.png', { limitInputPixels: false }).removeAlpha().raw().toBuffer()); execFileSync('python3', ['tools/sky_clean.py'], { stdio: 'inherit' })
await sharp(readFileSync('bake/sky2.raw'), raw).webp({ quality: 90, smartSubsample: true }).toFile('public/tex/sky.webp'); await sharp(readFileSync('bake/sky2.raw'), raw).resize(1600, 450).png().toFile('bake/sky_s.png'); rmSync('bake/sky.raw'); rmSync('bake/sky2.raw')
if (existsSync('bake/impostors.png')) await sharp('bake/impostors.png', { limitInputPixels: false }).webp({ quality: 88, alphaQuality: 90, smartSubsample: true }).toFile('public/tex/impostors.webp')
