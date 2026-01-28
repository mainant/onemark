#!/bin/sh
rm -f onemark-dev.vsix
vsce package --out onemark-dev.vsix --allow-missing-repository --skip-license
code --install-extension onemark-dev.vsix
