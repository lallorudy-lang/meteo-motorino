#!/bin/sh
# Uso: ./versione.sh 2026-12-07a
# Cambia in un colpo solo la versione che l'app aggiunge ai nomi dei file (?v=…), così il telefono
# non può riusare script vecchi. Va lanciato prima di ogni pubblicazione che cambia il codice.
set -e
[ -n "$1" ] || { echo "Uso: $0 AAAA-MM-GGx"; exit 1; }
cd "$(dirname "$0")/app"
sed -i -E "s#(\.js)\?v=[0-9a-z-]+\"#\1?v=$1\"#g" principale.js index.html viste/*.js fonti/*.js test/*.mjs
sed -i -E "s#(src=\"principale\.js)\?v=[0-9a-z-]+\"#\1?v=$1\"#; s#Versione [0-9a-z-]+ · Trail#Versione $1 · Trail#" index.html
sed -i -E "s#VERSIONE_APP = \"[0-9a-z-]+\"#VERSIONE_APP = \"$1\"#" principale.js
echo "Versione impostata a $1"
