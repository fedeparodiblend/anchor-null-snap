# Anchor Snap & Null Snap

Two small panels for Adobe After Effects, built around the same 3×3 grid.

- **Anchor Snap** moves the anchor point of the selected layers to a corner, side or the center of their bounds. The layers stay where they are, even with keyframed Position.
- **Null Snap** creates a null at that point of the selection and parents the layers to it. Its anchor point, size and visibility stay editable in Effect Controls.

<p>
  <img src="images/anchor-snap.png" width="226" alt="Anchor Snap panel: a 3×3 grid of corner, side and center icons">
  <img src="images/null-snap.png" width="226" alt="Null Snap panel: a 3×3 grid with a square on each anchor point">
</p>

## How to use them

| Click a point of the grid with | Bounds used |
|---|---|
| Nothing else | The layer or selection bounds |
| Cmd (Mac) / Ctrl (Windows) | True Alpha: the visible pixels, taking masks and transparency into account |
| Shift | The composition |

Option / Alt + click, or the gear button, opens the preferences.

## Install

1. Download the .zip from the [latest release](https://github.com/fedeparodiblend/anchor-null-snap/releases/latest) and unzip it.
2. In After Effects, choose **File › Scripts › Install ScriptUI Panel…** and pick `Anchor Snap.jsx`. Do the same with `Null Snap.jsx`. You can install just one of them.
3. Restart After Effects and open the panels from the **Window** menu.

Turn on **Allow Scripts to Write Files and Access Network** in After Effects' Scripting & Expressions settings. The update check needs it, and Null Snap uses it to group its controls in a single effect.

## Updates

Open the preferences, click **⋯** and then **check for updates**. If there is a new version, the panel can download and install it for you.

Anchor Snap and Null Snap never connect to the internet unless you check for updates.

## Known limitations

- True Alpha doesn't take track mattes into account.
- If Position or Anchor Point has an expression, a layer may move when Anchor Snap changes its anchor point.
- If Rotation or Scale is animated, the layer is only guaranteed to stay in place at the current frame.

## Help

If something doesn't work, please [open an issue](https://github.com/fedeparodiblend/anchor-null-snap/issues).

## License

Copyright (C) 2026 Fede Parodi. Released under the [GNU General Public License](LICENSE), version 3 or later.

It's free and provided as is, without warranty of any kind.
