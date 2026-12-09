#!/usr/bin/env bash
# Chép file WASM của MediaPipe và tải mô hình nhận diện về thư mục public/
set -e
cd "$(dirname "$0")/.."
mkdir -p public/models public/mediapipe
rm -rf public/mediapipe/wasm
cp -r node_modules/@mediapipe/tasks-vision/wasm public/mediapipe/wasm
MODEL=public/models/selfie_multiclass_256x256.tflite
if [ ! -f "$MODEL" ]; then
  curl -fL -o "$MODEL" "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite"
fi
echo "Xong. Mô hình: $(ls -lh "$MODEL" | awk '{print $5}')"
