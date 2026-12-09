# OpenCode Extension: Quick Instructions

Create buttons for instructions you use often. A button can send its text to the open chat or insert a draft for review. Use **+** to add a button and the settings gear to edit, reorder, or remove entries. Hover over a button to read the full text. The optional **Goal** button uses OpenCode's built-in goal mode.

![Quick Instructions toolbar with three example buttons above the OpenCode chat input](https://github.com/ChrizzElabs/opencode-shortcuts/releases/download/v1.0.0/quick-instructions-toolbar.png)

## Install on Windows

Tested with OpenCode Desktop 2.5.0 on Windows x64. Extract the release ZIP and add the extracted folder to `plugins` in your global `opencode.json(c)`. Keep your existing entries. For example:

```jsonc
{ "plugins": ["C:/Tools/opencode-shortcuts"] }
```

Alternatively, run `./Install-Standalone.ps1 -Activate` in PowerShell. Without `-Activate` it validates the files only. It refuses to overwrite an existing installation. Use one installation method. Reopen Desktop, check the plugin status in Settings and try a harmless instruction in a test chat. Remove the configuration entry or disable the extension to uninstall.

## Behavior and development

Insert-only mode does not send anything. Send mode uses the active chat; an unresolved send shows a notice after five seconds and attempts to abort after ten. Check the original chat before retrying an uncertain send. Logs record timing and status rather than instruction text. Using a send or goal button may start a model turn.

With Node.js 24: `node build.mjs`, then `node --test test/*.test.cjs`. The desktop host supplies GUI dependencies. No `npm install` is needed.

## License

[MIT](LICENSE). External dependencies retain their own licenses.
