set -e
D="$HOME/matterlink-run"
pkill -f "$D/node" || true
sleep 2
# Solo se reemplazan node y app; $D/data (emparejamiento) NO se toca.
rm -rf "$D/app" "$D/node"
docker rm -f mlx >/dev/null 2>&1 || true
docker create --name mlx matterlink-bridge >/dev/null
docker cp mlx:/usr/local/bin/node "$D/node"
docker cp mlx:/app "$D/app"
docker rm mlx >/dev/null
chmod +x "$D/node"
echo "node: $("$D/node" --version)"
ls "$D/app/dist/devices"
echo "data intacta:"; ls "$D/data"
