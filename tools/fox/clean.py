"""Clean the edge of the chosen picture of the fox: stray red and yellow pixels, and a dirty fringe.

The stray pixels are nearly transparent, so they hardly show on white; but they come out when the
picture is made smaller, sharpened or lies on a dark ground.
"""

import numpy as np
from scipy import ndimage

# Of 255. Everything fainter lies outside of the ink of the outline.
FAINTEST = 48


def clean(picture: np.ndarray) -> np.ndarray:
    """RGBA in, RGBA out: the same colours inside, the ink's own colour under the soft edge."""
    alpha = picture[..., 3].astype(float)
    # Only what belongs to the fox, no islands.
    parts, _ = ndimage.label(alpha > FAINTEST)
    largest = 1 + np.argmax(np.bincount(parts.ravel())[1:])
    alpha[parts != largest] = 0
    alpha = np.clip((alpha - FAINTEST) / (250 - FAINTEST), 0, 1)
    # A colour is trusted only where the picture is mostly opaque; elsewhere, take that of the nearest such pixel.
    opaque = picture[..., 3] >= 128
    nearest = ndimage.distance_transform_edt(~opaque, return_distances=False, return_indices=True)
    colour = picture[..., :3][nearest[0], nearest[1]]
    colour[alpha == 0] = 0
    return np.dstack([colour, np.round(alpha * 255).astype(np.uint8)])
