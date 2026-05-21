# File Sorter

Obsidian plugin that moves files into target folders based on **filename** or **content** matching rules.

## Model

```
Settings
└── Ruleset[]          named, toggleable group
    └── Rule[]         evaluated top-to-bottom, first match wins
        ├── matchTarget   filename | content | both
        ├── matchType     literal | regex
        ├── pattern       word / phrase / regex
        ├── caseSensitive
        ├── extensions    e.g. md (default)
        └── targetFolder  vault-relative path
```

Rulesets are evaluated in order, rules within a ruleset in order. The **first matching rule** decides the destination; a file is moved once.

## Triggers

| Trigger | When | Notes |
|---------|------|-------|
| On create | a new file appears | filename rules only (new files are empty); guarded against the boot-time event burst |
| On blur | you navigate away from a file | content + filename rules; naturally debounced |
| Command | `File Sorter: Sort active file` / `Sort entire vault` | manual, always available |

Each trigger is toggleable in settings.

## Safety

- Moves use `fileManager.renameFile()` so `[[wikilinks]]` are rewritten.
- Never overwrites: a name collision at the destination is skipped.
- A file already in its target folder is left alone.
- Invalid regex is caught at edit time and never applied.

## Develop

```bash
npm install
npm run dev                 # watch mode
npm run setup -- dgv3       # build + symlink into the dgv3 vault
```
