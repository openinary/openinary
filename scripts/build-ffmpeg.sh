#!/bin/sh
# Builds the ffmpeg every Docker image ships, into /opt/ffmpeg. Run in a build
# stage on the same pinned Debian image as the runtime stage, which
# then copies /opt/ffmpeg and installs the runtime libraries listed below.
#
# Debian's ffmpeg package drags in ~400 MB (LLVM and Mesa through libavdevice
# and libplacebo, a speech synthesizer, ICU...). Openinary only feeds ffmpeg
# local files and only needs: libx264, libvpx (VP9) and libopus encoders,
# dav1d for AV1 input, the native decoders, muxers and filters, and zlib for
# PNG. Everything else is off (--disable-autodetect).
#
# Same 5.1 series as Debian bookworm's package, so transforms behave as before.
# The tarball is pinned by SHA-256; its signature was checked against the
# FFmpeg release key FCF986EA15E6E293A5644F10B4322F04D67658D8. To upgrade:
# download ffmpeg-X.tar.xz and .asc from https://ffmpeg.org/releases/, verify
# with that key, and update VERSION and SHA256.
#
# Runtime libraries the binaries link against:
#   Debian trixie (self-hosted images): libx264-164 libvpx9 libopus0 libdav1d7
#   Debian bookworm (Cloud container):  libx264-164 libvpx7 libopus0 libdav1d6
set -eu

VERSION=5.1.11
SHA256=e64f1d22416723f672da97db6f962d04e778f1826e46992d7ae10314d09ec999

apt-get update
apt-get install -y --no-install-recommends \
  ca-certificates curl xz-utils build-essential nasm pkg-config \
  libx264-dev libvpx-dev libopus-dev libdav1d-dev zlib1g-dev

curl -fsSL "https://ffmpeg.org/releases/ffmpeg-${VERSION}.tar.xz" -o /tmp/ffmpeg.tar.xz
echo "${SHA256}  /tmp/ffmpeg.tar.xz" | sha256sum -c -
tar -xJf /tmp/ffmpeg.tar.xz -C /tmp
cd "/tmp/ffmpeg-${VERSION}"

./configure \
  --prefix=/opt/ffmpeg \
  --enable-rpath \
  --enable-shared --disable-static \
  --disable-debug --disable-doc --disable-ffplay \
  --disable-autodetect --enable-pthreads --enable-zlib \
  --disable-indevs --disable-outdevs \
  --enable-gpl --enable-libx264 --enable-libvpx --enable-libopus --enable-libdav1d
make -j"$(nproc)"
make install

rm -rf /opt/ffmpeg/include /opt/ffmpeg/share /opt/ffmpeg/lib/pkgconfig
strip --strip-unneeded /opt/ffmpeg/bin/* /opt/ffmpeg/lib/*.so.*
/opt/ffmpeg/bin/ffmpeg -hide_banner -version | head -1
