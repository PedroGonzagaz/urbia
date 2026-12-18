#!/bin/sh
# Junta CSS e JS num único index.html (dist/) para publicar e testar sem servidor
cd "$(dirname "$0")"
mkdir -p dist
awk '
/<link rel="stylesheet" href="css\/style.css">/ { print "<style>"; while ((getline l < "css/style.css") > 0) print l; print "</style>"; next }
/<script src="js\// { match($0, /js\/[a-z0-9]+\.js/); f = substr($0, RSTART, RLENGTH); print "<script>"; while ((getline l < f) > 0) print l; print "</script>"; next }
{ print }
' index.html > dist/index.html
echo "dist/index.html: $(wc -c < dist/index.html) bytes"
