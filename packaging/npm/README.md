# goose-patina

Goose desktop with Patina themes, job flavours and mTLS, packaged so it installs
from an npm registry with no installer and no downloads at install time. The
whole Windows app ships inside the package.

## Publishing to an internal registry

1. Download `goose-patina.tgz` from the `installer` release of this repository.
2. Bring it across to the internal network by your approved transfer process.
3. Publish it to the internal registry (Artifactory, Nexus or Verdaccio):

   ```
   npm publish goose-patina.tgz --registry https://<internal-registry>/api/npm/<repo>/
   ```

## Installing on a workstation

```
npm install -g goose-patina --registry https://<internal-registry>/api/npm/<repo>/
goose-patina
```

With bun: `bun add -g goose-patina` with the same registry configured.

`goose-patina --foreground` keeps the terminal attached and prints the app's logs.

## Offline behaviour

The bundled Office flavour sets `GOOSE_OFFLINE=1` and `GOOSE_TELEMETRY_OFF=1`:
no update checks, no telemetry prompt, and no model catalog download from
models.dev. To use an internal copy of the catalog, set
`GOOSE_MODEL_CATALOG_URL` to its address.
