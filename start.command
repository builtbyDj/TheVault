#!/bin/bash
cd "$(dirname "$0")"
(sleep 3; open http://127.0.0.1:8080) &
node scripts/start-local.js
