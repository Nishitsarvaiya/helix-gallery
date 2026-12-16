#!/bin/sh
# Turns full-size photos into the files the site uses. Needs ffmpeg with libsvtav1.
#
#   sh scripts/optimise-images.sh <folder with the photos>
#
# Every frame on the site is 1.7:1, so photos are cropped to that HERE, around their
# subject: no pixels are downloaded or uploaded to the GPU only to be cut off.
# Per photo, three AVIFs in public/projects:
#   <slug>.avif      up to 1600 wide   project page hero
#   <slug>-800.avif  800 x 470         the 3D cards AND mid-size images (one download for both)
#   <slug>-176.avif  176 x 104         the tiny round ones in the about text
set -e
src="$1"
out="$(dirname "$0")/../public/projects"
mkdir -p "$out"

encode() { # file crop width height quality(lower = better) target
  ffmpeg -nostdin -v error -y -i "$1" \
    -vf "crop=$2,scale=$3:$4:flags=lanczos:out_color_matrix=bt709:out_range=pc,format=yuv420p" \
    -c:v libsvtav1 -crf "$5" -preset 2 -svtav1-params tune=0:avif=1 \
    -color_range pc -colorspace bt709 -color_primaries bt709 -color_trc iec61966-2-1 \
    -frames:v 1 "$6" 2>/dev/null
}

while read -r file slug crop large; do
  [ -z "$file" ] && continue
  height=$((large * 10 / 17 / 2 * 2))
  encode "$src/$file" "$crop" "$large" "$height" 32 "$out/$slug.avif"
  encode "$src/$file" "$crop" 800 470 27 "$out/$slug-800.avif"
  encode "$src/$file" "$crop" 176 104 30 "$out/$slug-176.avif"
  echo "$slug"
done <<LIST
3.jpg bend 1530:900:470:255 1530
4.jpg convoy 1332:784:0:1080 1332
5.jpg ash 1124:662:0:840 1124
6.jpg dust 1120:658:0:590 1120
7.jpg idle 2000:1176:0:130 1600
8.jpg cockpit 2000:1176:0:250 1600
9.jpg blur 1600:941:400:300 1600
10.jpg roadside 1912:1124:44:0 1600
11.jpg apex 1800:1058:130:120 1600
12.jpg queue 1332:784:0:850 1332
13.jpg lean 1600:941:400:110 1600
LIST
