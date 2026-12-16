# Flavours

A flavour is a Goose setup for one kind of job. Each folder here is one flavour:

```
<id>/
  flavor.json     name, version, theme, env vars, extension defaults
  system.md       optional system prompt (minijinja template, see crates/goose/src/prompts/system.md)
  skills/<name>/  SKILL.md folders shipped with the flavour
```

The desktop app picks the flavour from `GOOSE_FLAVOR`, else from the `active` file in this folder. To ship
an installer for a different job type, change `active` (or set `GOOSE_FLAVOR` in the launcher) and build.

On every launch the app:

- gives the flavour its own Goose data folder (`<userData>/flavors/<id>`, via `GOOSE_PATH_ROOT`), so
  settings, sessions and skills never mix between flavours;
- syncs the shipped skills and system prompt into it (skills or prompts the user wrote are never touched);
- writes `config.yaml` with the extension defaults on first run only;
- sets each `env` value unless the environment already sets it (use this for the LLM gateway, e.g.
  `GOOSE_PROVIDER`, `GOOSE_MODEL` and the provider's host variable);
- uses `theme` as the default theme until the user picks another.

Add a flavour: copy `office/`, change `id` (must match the folder name, lowercase letters, digits and dashes),
then edit the rest.
