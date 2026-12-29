"""Clean the edge of the chosen picture of the fox: stray red and yellow pixels, and a dirty fringe.

The stray pixels are nearly transparent, so they hardly show on white; but they come out when the
picture is made smaller, sharpened or lies on a dark ground.
"""

import numpy as np
from scipy import ndimage

# Of 255. Everything fainter lies outside of the ink of the outline.
FAINTEST = 48


# In pixels: smaller islands are dirt, larger ones are painted, e.g., the little lines beside a moving paw.
DIRT = 60


def clean(picture: np.ndarray, islands: bool = False) -> np.ndarray:
    """RGBA in, RGBA out: the same colours inside, the ink's own colour under the soft edge. With `islands`, what is
    painted beside the main thing stays, too."""
    alpha = picture[..., 3].astype(float)
    parts, _ = ndimage.label(alpha > FAINTEST)
    if islands:
        # NOTE: Counted where it is opaque, as dirt may be wide, but is faint.
        opaque_pixels = np.bincount(parts.ravel(), weights=(alpha > 200).ravel())
        kept = opaque_pixels >= DIRT
        kept[0] = False
        alpha[~kept[parts]] = 0
    else:
        alpha[parts != 1 + np.argmax(np.bincount(parts.ravel())[1:])] = 0
    alpha = np.clip((alpha - FAINTEST) / (250 - FAINTEST), 0, 1)
    # A colour is trusted only where the picture is mostly opaque; elsewhere, take that of the nearest such pixel.
    opaque = picture[..., 3] >= 128
    nearest = ndimage.distance_transform_edt(~opaque, return_distances=False, return_indices=True)
    colour = picture[..., :3][nearest[0], nearest[1]]
    colour[alpha == 0] = 0
    return np.dstack([colour, np.round(alpha * 255).astype(np.uint8)])
