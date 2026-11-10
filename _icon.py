from PIL import Image, ImageEnhance, ImageFilter
import os
src = r"C:\Users\nonam\Desktop\Bots\pons-memory\bg.webp"
out = r"C:\Users\nonam\Desktop\Bots\pons-memory"
im = Image.open(src).convert("RGB")
side = 300
cx, cy = 208, 196
left = max(0, min(im.width - side, cx - side//2))
top  = max(0, min(im.height - side, cy - side//2))
crop = im.crop((left, top, left+side, top+side))
crop = ImageEnhance.Brightness(crop).enhance(1.18)
crop = ImageEnhance.Contrast(crop).enhance(1.22)
crop = ImageEnhance.Color(crop).enhance(1.25)
crop = crop.filter(ImageFilter.UnsharpMask(radius=2, percent=120, threshold=2))

def vignette(img):
    w,h = img.size
    mask = Image.new("L",(w,h),0)
    px = mask.load()
    cxm, cym, r = w/2, h/2, min(w,h)/2
    for y in range(h):
        for x in range(w):
            d = ((x-cxm)**2 + (y-cym)**2) ** 0.5 / r
            v = 1.0 if d < .45 else max(0.06, 1.0 - (d-.45)*1.55)
            px[x,y] = int(255*v)
    black = Image.new("RGB",(w,h),(0,0,0))
    return Image.composite(img, black, mask)

crop = vignette(crop)

def square(size, pad=0.07):
    c = Image.new("RGB",(size,size),(0,0,0))
    inner = int(size*(1-pad*2))
    c.paste(crop.resize((inner,inner), Image.LANCZOS), ((size-inner)//2,(size-inner)//2))
    return c

square(512).save(os.path.join(out,"og.png"), optimize=True)
square(180).save(os.path.join(out,"icon-180.png"), optimize=True)
square(64).save(os.path.join(out,"favicon.png"), optimize=True)
square(32).save(os.path.join(out,"favicon-32.png"), optimize=True)
square(64).save(os.path.join(out,"favicon.ico"), sizes=[(16,16),(32,32),(48,48),(64,64)])
for f in ("favicon.png","favicon-32.png","icon-180.png","favicon.ico"):
    print(f, os.path.getsize(os.path.join(out,f)))
