"""Precompute the small-scale slopes and whitecap field for the sea shader."""
from pathlib import Path
import numpy as np
rng = np.random.default_rng(51)
n = 512
x = np.fft.fftfreq(n) * n
X,Z = np.meshgrid(x,x)
r = np.hypot(X,Z) + .001
# Phillips spectrum with directional wind, large-wave rolloff and capillary damping.
wind = (.46 * X + .888 * Z) / r
power = (.16 + wind**2) * np.exp(-(4.8 / r)**2) * np.exp(-(r / 143)**2) / r**4
sea = np.fft.fft2(rng.standard_normal((n,n))) * np.sqrt(power)
def field(s):
    h = np.fft.ifft2(s).real
    return h / h.std()
sx,sz = field(1j*X*sea), field(1j*Z*sea)
curl = field((X*X+Z*Z)*sea)
foam = field(np.fft.fft2(rng.standard_normal((n,n))) * np.exp(-(r/172)**2) / np.maximum(4,r)**1.25)
data = np.array([sx,sz,curl,foam]).transpose(1,2,0)
np.clip(127.5 + data*41,0,255).astype(np.uint8).tofile(Path('src/landscape/swell.bin'))
