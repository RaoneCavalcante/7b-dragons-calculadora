# Recorta o ícone do print (stdin) e devolve webp quadrado em stdout. Uso: python3 -I thumb.py x y w h lado qualidade
# Saída 3 = recorte inválido (fora da imagem). Determinístico para a mesma entrada e a mesma versão do Pillow.
import io, sys
from PIL import Image

x, y, w, h, lado, q = (int(float(v)) for v in sys.argv[1:7])
im = Image.open(io.BytesIO(sys.stdin.buffer.read())).convert("RGB")
x, y = max(0, x), max(0, y)
w, h = min(w, im.width - x), min(h, im.height - y)
if w < 4 or h < 4:
    sys.exit(3)
out = io.BytesIO()
im.crop((x, y, x + w, y + h)).resize((lado, lado), Image.LANCZOS).save(out, "WEBP", quality=q, method=6)
sys.stdout.buffer.write(out.getvalue())
