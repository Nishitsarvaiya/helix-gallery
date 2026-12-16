#!/bin/sh
# The visible skies (--sky in main.css). Needs ffmpeg with libsvtav1.
#
#   sh scripts/optimise-backdrop.sh <light theme.jpg> <dark theme.jpg>
#
# The photos, both CC0, show everything all the way around, so each is cropped (w:h:x:y):
#   light: syferfontein_0d_clear_puresky from Poly Haven, the 8192 x 4096 tonemapped JPG
#   dark:  NightSkyHDRI016A from ambientCG, the tonemapped JPG in the 4K download
set -e
out="$(dirname "$0")/../public/sky"

encode() { # file crop filters quality(lower = better) name [pixel format]
  ffmpeg -nostdin -v error -y -i "$1" \
    -vf "crop=$2,scale=1920:1080:flags=lanczos:out_color_matrix=bt709:out_range=pc,$3,format=${6:-yuv420p}" \
    -c:v libsvtav1 -crf "$4" -preset 2 -svtav1-params tune=0:avif=1 \
    -color_range pc -colorspace bt709 -color_primaries bt709 -color_trc iec61966-2-1 \
    -frames:v 1 "$out/$5.avif" 2>/dev/null
}

# From the sun to the right of it, down to the warm band on the horizon, so the light comes
# from the left, like LightRays.SUN. Blurred (sigma, in pixels), so it stays behind the
# clouds in the scene, and a little lighter, so dark text reads well.
encode "$1" 2352:1323:4650:680 "gblur=sigma=22,eq=gamma=1.18:saturation=0.95" 4 backdrop-light

# From just above the horizon up, with a few thin clouds and a hint of the Milky Way. Blurred
# like the light one, but less (sigma). 1.68 darkens it, so light text reads well; the numbers
# after that are the exposure of red, green and blue.
# Worked out in 16 bits and stored in 10, or such dark, smooth areas turn blotchy.
encode "$2" 1280:720:1434:256 "format=gbrp16le,gblur=sigma=8,lutrgb=r=pow(val/maxval\\,1.68)*0.75*maxval:g=pow(val/maxval\\,1.68)*0.79*maxval:b=pow(val/maxval\\,1.68)*0.81*maxval,scale=out_color_matrix=bt709:out_range=pc" 12 backdrop-dark yuv420p10le
