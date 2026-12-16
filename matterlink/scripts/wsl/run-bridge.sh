D="$HOME/matterlink-run"
cd "$D/app"
export MQTT_URL="mqtt://localhost:1883"
export MATTER_STORAGE_PATH="$D/data"
exec "$D/node" dist/index.js > "$D/bridge.log" 2>&1
