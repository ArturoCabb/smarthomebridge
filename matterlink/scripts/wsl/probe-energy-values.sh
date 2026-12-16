cd "$HOME/matterlink-run/data"
for v in 12345000 1234000 42500 9500 127100; do
  printf '%s -> ' "$v"; grep -rl "$v" . 2>/dev/null | head -3 | tr '\n' ' '; echo
done
echo "--- contexto del valor de energia"
grep -rho '.\{140\}12345000.\{60\}' . 2>/dev/null | head -2
