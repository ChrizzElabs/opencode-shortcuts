# OpenCode Extension: Quick Instructions

Create buttons for instructions you use often. A button can send its text to the open chat or insert a draft for review. Use **+** to add a button and the settings gear to edit, reorder, or remove entries. Hover over a button to read the full text. The optional **Goal** button uses OpenCode's built-in goal mode.

The interface follows the language selected in **OpenCode → Settings → Preferences → Language**. German and English are supported; other OpenCode languages use English in the extension. Changing the language does not translate saved button names, instructions, or goal text, including the original starter examples.

![Quick Instructions settings with the English interface and three example buttons](https://github.com/ChrizzElabs/opencode-shortcuts/releases/download/v1.1.0/quick-instructions-settings.png)

## Install on Windows

Tested with OpenCode Desktop 2.5.0 on Windows x64. Extract the release ZIP and add the extracted folder to `plugins` in your global `opencode.json(c)`. Keep your existing entries. For example:

```jsonc
{ "plugins": ["C:/Tools/opencode-shortcuts"] }
```

Alternatively, run `./Install-Standalone.ps1 -Activate` in PowerShell. Without `-Activate` it validates the files only. Installer messages follow the Windows display language (German or English); override with `-Language de` or `-Language en`. The installer refuses to overwrite an existing installation. Use one installation method. Check the plugin status in Settings and try a harmless instruction in a test chat. Remove the configuration entry or disable the extension to uninstall.

To update an installation configured by path, extract the release ZIP into a new directory and point the existing plugin entry at it. Keep the existing directory as a rollback option and keep only one active plugin entry. The extension keeps its plugin ID and storage schema so your saved buttons, order, modes, and goal settings carry over.

## Behavior and development

**Compatibility note:** Stock OpenCode Desktop 2.5.0 does not expose the cancellable, session-bound composer transfer required by **Insert only**. The plugin reports this limitation and leaves the draft unchanged; it does not send anything. This requirement is unchanged from v1.0.0. **Send immediately** works on that host.

Insert-only mode does not send anything. Send mode uses the active chat; an unresolved send shows a notice after five seconds and attempts to abort after ten. Check the original chat before retrying an uncertain send. Logs record timing and status rather than instruction text. Using a send or goal button may start a model turn.

With Node.js 24: `node build.mjs`, then `node --test test/*.test.cjs`. The desktop host supplies GUI dependencies. No `npm install` is needed.

## Support

[Support ChrizzElabs on Ko-fi](https://ko-fi.com/chrizzelabs) with a voluntary contribution. Contributions do not unlock access or perks.

## License

[MIT](LICENSE). External dependencies retain their own licenses.
