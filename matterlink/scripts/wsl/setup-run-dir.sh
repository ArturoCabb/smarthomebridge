set -e
D="$HOME/matterlink-run"
rm -rf "$D"; mkdir -p "$D"
docker rm -f mlx >/dev/null 2>&1 || true
docker create --name mlx matterlink-bridge >/dev/null
docker cp mlx:/usr/local/bin/node "$D/node"
docker cp mlx:/app "$D/app"
docker rm mlx >/dev/null
chmod +x "$D/node"
echo "node: $("$D/node" --version)"
ls "$D/app"
