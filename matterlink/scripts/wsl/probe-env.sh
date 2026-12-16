echo "user=$(whoami)"
for c in docker node npm podman; do printf '%s: ' "$c"; command -v "$c" || echo no; done
ip -4 -o addr show | awk '{print $2, $4}'
