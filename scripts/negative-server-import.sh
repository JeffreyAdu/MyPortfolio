#!/usr/bin/env bash
# A deliberate client import of a server module must fail the production build
# (`server-only`). Adds a "use client" probe that imports src/server/security/secrets.ts,
# builds, expects the failure, then restores the files. Overwrites build output:
# run `yarn build` again before previewing.
set -u
cd "$(dirname "$0")/.."
probe=src/features/studio/components/LeakProbe.tsx
backup=$(mktemp)
cp src/app/page.tsx "$backup"
restore() { rm -f "$probe"; cp "$backup" src/app/page.tsx; rm -f "$backup"; }
trap restore EXIT
cat > "$probe" <<'TSX'
"use client";
import { bindingPresence } from "@/server/security/secrets.ts";
export function LeakProbe() { return <p>{JSON.stringify(bindingPresence())}</p>; }
TSX
sed -i 's#^import Link from "next/link";#import Link from "next/link";\nimport { LeakProbe } from "@/features/studio/components/LeakProbe.tsx";#; s#<Studio />#<Studio /><LeakProbe />#' src/app/page.tsx
grep -q LeakProbe src/app/page.tsx || { echo "FAIL  probe not inserted"; exit 1; }
out=$(yarn vite build 2>&1); code=$?
echo "$out" | grep -i -m2 "server-only" || true
if [ $code -ne 0 ] && echo "$out" | grep -qi "'server-only' cannot be imported"; then echo "PASS  client import of a server module fails the build (exit $code)"; exit 0; fi
echo "FAIL  build exit $code"; exit 1
